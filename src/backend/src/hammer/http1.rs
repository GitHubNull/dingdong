//! HTTP/1.1 响应解析（管道批量模式下按序从共享连接读响应）。
//! 对标 TurboHammer `http.ReadResponse` + `buildRawResponse` 的行为子集：
//! 1xx 中间响应跳过、Content-Length / chunked / 读到 EOF 三种正文定界。

use tokio::io::{AsyncBufReadExt, AsyncReadExt};

const MAX_STATUS_LINE: usize = 64 * 1024;
const MAX_HEADER_LINE: usize = 64 * 1024;
pub const MAX_BODY_BYTES: usize = 32 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct RawResponse {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
    pub raw: String,
    /// 正文读到 EOF 或对端声明 Connection: close 时连接不可复用。
    pub close_required: bool,
}

pub async fn read_response<R: AsyncBufReadExt + Unpin>(
    reader: &mut R,
    request_method: &str,
) -> Result<RawResponse, String> {
    loop {
        let status_line = read_limited_line(reader, MAX_STATUS_LINE).await?;
        let (status, _reason) = parse_status_line(&status_line)?;
        let headers = read_headers(reader).await?;
        // 1xx（101 除外，WS 升级不会出现在该引擎）中间响应：跳过继续读最终响应。
        if (100..200).contains(&status) && status != 101 {
            continue;
        }
        let body = read_body(reader, request_method, status, &headers).await?;
        let close_required = header_contains_token(&headers, "connection", "close")
            || body_delimited_by_eof(request_method, status, &headers);
        let raw = build_raw(&status_line, &headers, &body);
        return Ok(RawResponse {
            status,
            headers,
            body,
            raw,
            close_required,
        });
    }
}

async fn read_limited_line<R: AsyncBufReadExt + Unpin>(
    reader: &mut R,
    limit: usize,
) -> Result<String, String> {
    let mut buf = Vec::new();
    let read = reader
        .take(limit as u64 + 1)
        .read_until(b'\n', &mut buf)
        .await
        .map_err(|error| format!("read line failed: {error}"))?;
    if read == 0 {
        return Err("connection closed while reading response".to_string());
    }
    if buf.len() > limit {
        return Err("response line exceeded the size limit".to_string());
    }
    Ok(String::from_utf8_lossy(&buf).trim_end().to_string())
}

fn parse_status_line(line: &str) -> Result<(u16, String), String> {
    let mut parts = line.splitn(3, ' ');
    let version = parts.next().unwrap_or("");
    if !version.starts_with("HTTP/") {
        return Err(format!("malformed status line: {line}"));
    }
    let status: u16 = parts
        .next()
        .and_then(|value| value.parse().ok())
        .ok_or_else(|| format!("malformed status code in line: {line}"))?;
    Ok((status, parts.next().unwrap_or("").to_string()))
}

async fn read_headers<R: AsyncBufReadExt + Unpin>(
    reader: &mut R,
) -> Result<Vec<(String, String)>, String> {
    let mut headers = Vec::new();
    loop {
        let line = read_limited_line(reader, MAX_HEADER_LINE).await?;
        if line.is_empty() {
            return Ok(headers);
        }
        match line.split_once(':') {
            Some((key, value)) => headers.push((key.trim().to_string(), value.trim().to_string())),
            None => return Err(format!("malformed header line: {line}")),
        }
    }
}

fn header_value<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(name))
        .map(|(_, v)| v.as_str())
}

fn header_contains_token(headers: &[(String, String)], name: &str, token: &str) -> bool {
    header_value(headers, name)
        .map(|value| {
            value
                .split(',')
                .any(|part| part.trim().eq_ignore_ascii_case(token))
        })
        .unwrap_or(false)
}

fn has_chunked_encoding(headers: &[(String, String)]) -> bool {
    header_value(headers, "transfer-encoding")
        .map(|value| {
            value
                .split(',')
                .any(|part| part.trim().eq_ignore_ascii_case("chunked"))
        })
        .unwrap_or(false)
}

fn body_delimited_by_eof(method: &str, status: u16, headers: &[(String, String)]) -> bool {
    if matches!(method, "HEAD") || matches!(status, 204 | 304) {
        return false;
    }
    header_value(headers, "content-length").is_none() && !has_chunked_encoding(headers)
}

async fn read_body<R: AsyncBufReadExt + Unpin>(
    reader: &mut R,
    method: &str,
    status: u16,
    headers: &[(String, String)],
) -> Result<Vec<u8>, String> {
    if matches!(method, "HEAD") || matches!(status, 204 | 304) || (100..200).contains(&status) {
        return Ok(Vec::new());
    }
    if has_chunked_encoding(headers) {
        return read_chunked(reader).await;
    }
    match header_value(headers, "content-length") {
        Some(value) => {
            let length: usize = value
                .trim()
                .parse()
                .map_err(|_| format!("invalid Content-Length: {value}"))?;
            if length > MAX_BODY_BYTES {
                return Err(format!("response body exceeded {MAX_BODY_BYTES} bytes"));
            }
            let mut body = vec![0u8; length];
            tokio::io::AsyncReadExt::read_exact(reader, &mut body)
                .await
                .map_err(|error| format!("read body failed: {error}"))?;
            Ok(body)
        }
        None => {
            let mut body = Vec::new();
            reader
                .take(MAX_BODY_BYTES as u64 + 1)
                .read_to_end(&mut body)
                .await
                .map_err(|error| format!("read body failed: {error}"))?;
            if body.len() > MAX_BODY_BYTES {
                return Err(format!("response body exceeded {MAX_BODY_BYTES} bytes"));
            }
            Ok(body)
        }
    }
}

async fn read_chunked<R: AsyncBufReadExt + Unpin>(reader: &mut R) -> Result<Vec<u8>, String> {
    let mut body = Vec::new();
    loop {
        let size_line = read_limited_line(reader, MAX_HEADER_LINE).await?;
        let size_text = size_line.split(';').next().unwrap_or("").trim();
        let size = usize::from_str_radix(size_text, 16)
            .map_err(|_| format!("invalid chunk size: {size_line}"))?;
        if size == 0 {
            // 读尾部 trailer 头块直到空行。
            loop {
                let line = read_limited_line(reader, MAX_HEADER_LINE).await?;
                if line.is_empty() {
                    break;
                }
            }
            return Ok(body);
        }
        if body.len() + size > MAX_BODY_BYTES {
            return Err(format!("response body exceeded {MAX_BODY_BYTES} bytes"));
        }
        let start = body.len();
        body.resize(start + size, 0);
        tokio::io::AsyncReadExt::read_exact(reader, &mut body[start..])
            .await
            .map_err(|error| format!("read chunk failed: {error}"))?;
        let mut crlf = [0u8; 2];
        tokio::io::AsyncReadExt::read_exact(reader, &mut crlf)
            .await
            .map_err(|error| format!("read chunk terminator failed: {error}"))?;
    }
}

fn build_raw(status_line: &str, headers: &[(String, String)], body: &[u8]) -> String {
    let mut out = String::new();
    out.push_str(status_line);
    out.push_str("\r\n");
    for (k, v) in headers {
        out.push_str(k);
        out.push_str(": ");
        out.push_str(v);
        out.push_str("\r\n");
    }
    out.push_str("\r\n");
    out.push_str(&String::from_utf8_lossy(body));
    out
}
