//! 高并发测试的原始 HTTP 请求报文模型。
//! 对标 TurboHammer `src/engine/request.go`：脚本轮换占位符后重解析，
//! 引擎按解析后的字段序列化发送，Raw 仅用于展示。

use std::fmt::Write as _;

#[derive(Debug, Clone, Default)]
pub struct HammerRequest {
    pub method: String,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
    pub raw: String,
}

impl HammerRequest {
    /// 以下修改器与 Go 侧 hammer.Request 方法一一对应（引擎外仅测试直接驱动）。
    #[cfg(test)]
    pub fn set_header(&mut self, key: &str, value: &str) {
        let lower = key.to_ascii_lowercase();
        self.headers
            .retain(|(k, _)| k.to_ascii_lowercase() != lower);
        self.headers.push((key.to_string(), value.to_string()));
    }

    /// set 语义：同名字段被替换，其余查询参数保持原顺序（对标 Request.SetParameter）。
    #[cfg(test)]
    pub fn set_parameter(&mut self, key: &str, value: &str) {
        let (base, query) = match self.url.split_once('?') {
            Some((base, query)) => (base.to_string(), query.to_string()),
            None => (self.url.clone(), String::new()),
        };
        let mut pairs: Vec<(String, String)> = url::form_urlencoded::parse(query.as_bytes())
            .into_owned()
            .collect();
        let lower = key.to_ascii_lowercase();
        pairs.retain(|(k, _)| k.to_ascii_lowercase() != lower);
        pairs.push((key.to_string(), value.to_string()));
        // 对标 Go url.Values.Encode()：按键排序输出。
        pairs.sort_by(|a, b| a.0.cmp(&b.0));
        let encoded: Vec<String> = pairs
            .iter()
            .map(|(k, v)| format!("{}={}", k, url_encode_component(v)))
            .collect();
        self.url = format!("{base}?{}", encoded.join("&"));
    }

    /// 展示用原始报文：优先脚本轮换后的 Raw，缺失时由字段回建（对标 engine 发送路径）。
    pub fn display_raw(&self) -> String {
        if !self.raw.is_empty() {
            return self.raw.clone();
        }
        self.to_wire_text()
    }

    fn to_wire_text(&self) -> String {
        let mut out = String::new();
        let _ = writeln!(out, "{} {} HTTP/1.1", self.method, self.url);
        for (k, v) in &self.headers {
            let _ = writeln!(out, "{k}: {v}");
        }
        out.push('\n');
        out.push_str(&String::from_utf8_lossy(&self.body));
        out
    }

    /// 序列化为发往目标的 HTTP/1.1 报文字节（对标 buildHTTPRequest + http.Request.Write）。
    pub fn to_wire_bytes(&self, host_header: &str) -> Vec<u8> {
        let mut out = Vec::new();
        let origin = origin_form(&self.url);
        out.extend_from_slice(format!("{} {origin} HTTP/1.1\r\n", self.method).as_bytes());
        out.extend_from_slice(format!("Host: {host_header}\r\n").as_bytes());
        let explicit_cl = self.explicit_content_length();
        for (k, v) in &self.headers {
            let lower = k.to_ascii_lowercase();
            if lower == "host" || lower == "content-length" {
                continue;
            }
            out.extend_from_slice(format!("{k}: {v}\r\n").as_bytes());
        }
        match explicit_cl {
            Some(value) => out.extend_from_slice(format!("Content-Length: {value}\r\n").as_bytes()),
            None if !self.body.is_empty() => {
                out.extend_from_slice(format!("Content-Length: {}\r\n", self.body.len()).as_bytes())
            }
            None if matches!(self.method.as_str(), "POST" | "PUT" | "PATCH" | "DELETE") => {
                out.extend_from_slice(b"Content-Length: 0\r\n");
            }
            None => {}
        }
        out.extend_from_slice(b"\r\n");
        out.extend_from_slice(&self.body);
        out
    }

    fn explicit_content_length(&self) -> Option<u64> {
        self.headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case("content-length"))
            .and_then(|(_, v)| v.trim().parse::<u64>().ok())
    }
}

/// 绝对 URL 转 origin-form（path?query）；相对路径原样返回。
pub fn origin_form(url_text: &str) -> String {
    if let Ok(parsed) = url::Url::parse(url_text) {
        if parsed.scheme() == "http" || parsed.scheme() == "https" {
            let path = if parsed.path().is_empty() {
                "/"
            } else {
                parsed.path()
            };
            return match parsed.query() {
                Some(query) => format!("{path}?{query}"),
                None => path.to_string(),
            };
        }
    }
    url_text.to_string()
}

/// form_urlencoded 的编码对查询参数是 set 语义友好的（空格→+，与 Go url.Values 一致）。
#[cfg(test)]
fn url_encode_component(value: &str) -> String {
    url::form_urlencoded::byte_serialize(value.as_bytes()).collect()
}

/// 从原始报文解析请求（对标 Go ParseRequest，服务提取 Host 与初始化帧用）。
pub fn parse_raw_request(raw: &str) -> Result<HammerRequest, String> {
    let bytes = raw.as_bytes();
    let header_end = bytes
        .windows(4)
        .position(|window| window == b"\r\n\r\n")
        .or_else(|| bytes.windows(2).position(|window| window == b"\n\n"))
        .ok_or_else(|| "请求报文缺少空行分隔头与正文".to_string())?;
    let terminator_len =
        if bytes.len() >= header_end + 4 && &bytes[header_end..header_end + 4] == b"\r\n\r\n" {
            4
        } else {
            2
        };
    let head = String::from_utf8_lossy(&bytes[..header_end]);
    let mut lines = head.split('\n');
    let request_line = lines
        .next()
        .map(|line| line.trim_end_matches('\r'))
        .unwrap_or("")
        .to_string();
    let mut parts = request_line.splitn(3, ' ');
    let method = parts.next().unwrap_or("").trim().to_string();
    let url = parts.next().unwrap_or("").trim().to_string();
    if method.is_empty() || url.is_empty() {
        return Err(format!("无效请求行: {request_line}"));
    }
    let mut headers = Vec::new();
    for line in lines {
        let line = line.trim_end_matches('\r');
        if line.is_empty() {
            continue;
        }
        if let Some((key, value)) = line.split_once(':') {
            headers.push((key.trim().to_string(), value.trim().to_string()));
        }
    }
    Ok(HammerRequest {
        method,
        url,
        headers,
        body: bytes[header_end + terminator_len..].to_vec(),
        raw: raw.to_string(),
    })
}

/// 从 Host 头解析 host 与可选端口（对标 bridge 的 host 提取 + pool.dial 的端口回退）。
pub fn split_host_port(host_header: &str) -> (String, Option<u16>) {
    let host_header = host_header.trim();
    if let Some(rest) = host_header.strip_prefix('[') {
        if let Some(end) = rest.find(']') {
            let host = rest[..end].to_string();
            let port = rest[end + 1..]
                .strip_prefix(':')
                .and_then(|p| p.parse::<u16>().ok());
            return (host, port);
        }
    }
    match host_header.rsplit_once(':') {
        Some((host, port)) if !port.is_empty() && port.chars().all(|c| c.is_ascii_digit()) => {
            (host.to_string(), port.parse::<u16>().ok())
        }
        _ => (host_header.to_string(), None),
    }
}
