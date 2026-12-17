//! `{{name}}` 占位符替换：URL 路径/查询、请求头、文本体、表单与 multipart。
//! 未定义或未启用的占位符保持原样；同一请求内每个变量只生成一次。

use std::collections::{BTreeMap, HashMap};

use super::service::Substitution;

pub fn skip_header(name: &str) -> bool {
    name.eq_ignore_ascii_case("host")
        || name.eq_ignore_ascii_case("content-length")
        || name.eq_ignore_ascii_case("transfer-encoding")
}

impl Substitution {
    pub async fn apply_header(&mut self, value: &mut String) -> bool {
        match self.replace_text_raw(value).await {
            Some(next) => {
                *value = next;
                true
            }
            None => false,
        }
    }

    pub async fn apply_headers_map(&mut self, headers: &mut HashMap<String, String>) -> bool {
        let mut changed = false;
        for (name, value) in headers.iter_mut() {
            if skip_header(name) {
                continue;
            }
            changed |= self.apply_header(value).await;
        }
        changed
    }

    pub async fn apply_headers_btree(&mut self, headers: &mut BTreeMap<String, String>) -> bool {
        let mut changed = false;
        for (name, value) in headers.iter_mut() {
            if skip_header(name) {
                continue;
            }
            changed |= self.apply_header(value).await;
        }
        changed
    }

    /// 仅处理 URL 的路径与查询部分（各段值做百分号编码），保持 scheme/authority/fragment 不变。
    pub async fn apply_url(&mut self, url: &mut String) -> bool {
        let candidate = url.clone();
        match self.replace_url_parts(&candidate).await {
            Some(next) => {
                *url = next;
                true
            }
            None => false,
        }
    }

    pub async fn apply_body(&mut self, content_type: Option<&str>, body: &mut Vec<u8>) -> bool {
        if body.is_empty() || !body.windows(2).any(|window| window == b"{{") {
            return false;
        }
        let content_type = content_type.unwrap_or("");
        let media_type = content_type.to_ascii_lowercase();
        let next = if media_type.starts_with("multipart/form-data") {
            match boundary_of(content_type) {
                Some(boundary) => self.replace_multipart(body, &boundary).await,
                None => None,
            }
        } else if media_type.starts_with("application/x-www-form-urlencoded") {
            match std::str::from_utf8(body) {
                Ok(text) => self.replace_form(text).await,
                Err(_) => None,
            }
        } else {
            match std::str::from_utf8(body) {
                Ok(text) => self.replace_text_raw(text).await.map(String::into_bytes),
                Err(_) => None,
            }
        };
        match next {
            Some(bytes) => {
                *body = bytes;
                true
            }
            None => false,
        }
    }
}

impl Substitution {
    async fn replace_text_raw(&mut self, text: &str) -> Option<String> {
        if !text.contains("{{") {
            return None;
        }
        let mut out = String::with_capacity(text.len());
        let mut rest_index = 0;
        let mut changed = false;
        while let Some(start_rel) = text[rest_index..].find("{{") {
            let start = rest_index + start_rel;
            out.push_str(&text[rest_index..start]);
            let inner_start = start + 2;
            let Some(close_rel) = text[inner_start..].find("}}") else {
                out.push_str(&text[start..]);
                rest_index = text.len();
                break;
            };
            let marker_end = inner_start + close_rel + 2;
            let name = text[inner_start..inner_start + close_rel].trim();
            match self.resolve(name).await {
                Some(value) => {
                    out.push_str(&value);
                    changed = true;
                }
                None => out.push_str(&text[start..marker_end]),
            }
            rest_index = marker_end;
        }
        if rest_index < text.len() {
            out.push_str(&text[rest_index..]);
        }
        changed.then_some(out)
    }

    async fn replace_url_parts(&mut self, url: &str) -> Option<String> {
        if !url.contains("{{") {
            return None;
        }
        let origin_end = match url.find("://") {
            Some(scheme_index) => {
                let after = scheme_index + 3;
                match url[after..].find(['/', '?', '#']) {
                    Some(offset) => after + offset,
                    None => return None,
                }
            }
            None => 0,
        };
        let tail_start = url[origin_end..]
            .find('#')
            .map(|index| origin_end + index)
            .unwrap_or(url.len());
        let target = &url[origin_end..tail_start];
        let mut out = String::with_capacity(url.len());
        out.push_str(&url[..origin_end]);
        let mut index = 0;
        let mut changed = false;
        while index < target.len() {
            if target[index..].starts_with("{{") {
                let inner_start = index + 2;
                let Some(close_rel) = target[inner_start..].find("}}") else {
                    out.push_str(&target[index..]);
                    break;
                };
                let marker_end = inner_start + close_rel + 2;
                let name = target[inner_start..inner_start + close_rel].trim();
                match self.resolve(name).await {
                    Some(value) => {
                        out.push_str(&encode_component(&value));
                        changed = true;
                    }
                    None => out.push_str(&target[index..marker_end]),
                }
                index = marker_end;
                continue;
            }
            let Some(ch) = target[index..].chars().next() else {
                break;
            };
            out.push(ch);
            index += ch.len_utf8();
        }
        if !changed {
            return None;
        }
        out.push_str(&url[tail_start..]);
        Some(out)
    }

    async fn replace_form(&mut self, text: &str) -> Option<Vec<u8>> {
        let mut parts = Vec::new();
        let mut changed = false;
        for pair in text.split('&') {
            let Some((raw_key, raw_value)) = pair.split_once('=') else {
                if !pair.contains("{{") {
                    parts.push(pair.to_string());
                    continue;
                }
                let decoded = form_decode(pair);
                match self.replace_text_raw(&decoded).await {
                    Some(next) => {
                        parts.push(form_encode(&next));
                        changed = true;
                    }
                    None => parts.push(pair.to_string()),
                }
                continue;
            };
            if !raw_key.contains("{{") && !raw_value.contains("{{") {
                parts.push(pair.to_string());
                continue;
            }
            let key_decoded = form_decode(raw_key);
            let value_decoded = form_decode(raw_value);
            let new_key = self.replace_text_raw(&key_decoded).await;
            let new_value = self.replace_text_raw(&value_decoded).await;
            if new_key.is_none() && new_value.is_none() {
                parts.push(pair.to_string());
                continue;
            }
            let key_final = new_key.unwrap_or(key_decoded);
            let value_final = new_value.unwrap_or(value_decoded);
            parts.push(format!(
                "{}={}",
                form_encode(&key_final),
                form_encode(&value_final)
            ));
            changed = true;
        }
        changed.then(|| parts.join("&").into_bytes())
    }

    async fn replace_multipart(&mut self, body: &[u8], boundary: &str) -> Option<Vec<u8>> {
        let delimiter = format!("--{boundary}");
        let delim = delimiter.as_bytes();
        let positions = find_all(body, delim);
        if positions.is_empty() {
            return None;
        }
        let mut out = Vec::with_capacity(body.len());
        out.extend_from_slice(&body[..positions[0]]);
        let mut changed = false;
        for (index, &start) in positions.iter().enumerate() {
            let after_delim = start + delim.len();
            if body[after_delim..].starts_with(b"--") {
                out.extend_from_slice(&body[start..]);
                return changed.then_some(out);
            }
            let &next_start = positions.get(index + 1)?;
            let segment = &body[after_delim..next_start];
            let inner = segment
                .strip_prefix(b"\r\n")
                .and_then(|rest| rest.strip_suffix(b"\r\n"))?;
            let header_end = find_bytes(inner, b"\r\n\r\n")?;
            let header_bytes = &inner[..header_end];
            let content = &inner[header_end + 4..];
            out.extend_from_slice(delim);
            out.extend_from_slice(b"\r\n");
            out.extend_from_slice(header_bytes);
            out.extend_from_slice(b"\r\n\r\n");
            let headers_lower = String::from_utf8_lossy(header_bytes).to_ascii_lowercase();
            let substitutable = headers_lower.contains("content-disposition")
                && !headers_lower.contains("filename");
            let mut replaced = None;
            if substitutable {
                if let Ok(text) = std::str::from_utf8(content) {
                    replaced = self.replace_text_raw(text).await;
                }
            }
            match replaced {
                Some(next) => {
                    out.extend_from_slice(next.as_bytes());
                    changed = true;
                }
                None => out.extend_from_slice(content),
            }
            out.extend_from_slice(b"\r\n");
        }
        None
    }
}

fn boundary_of(content_type: &str) -> Option<String> {
    content_type.split(';').skip(1).find_map(|param| {
        let (key, value) = param.split_once('=')?;
        if !key.trim().eq_ignore_ascii_case("boundary") {
            return None;
        }
        let value = value.trim();
        let value = value
            .strip_prefix('"')
            .and_then(|stripped| stripped.strip_suffix('"'))
            .unwrap_or(value);
        (!value.is_empty()).then(|| value.to_string())
    })
}

fn find_all(haystack: &[u8], needle: &[u8]) -> Vec<usize> {
    if needle.is_empty() || haystack.len() < needle.len() {
        return Vec::new();
    }
    let mut positions = Vec::new();
    let mut offset = 0;
    while offset + needle.len() <= haystack.len() {
        match find_bytes(&haystack[offset..], needle) {
            Some(relative) => {
                let absolute = offset + relative;
                positions.push(absolute);
                offset = absolute + needle.len();
            }
            None => break,
        }
    }
    positions
}

fn find_bytes(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || haystack.len() < needle.len() {
        return None;
    }
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

fn encode_component(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~') {
            out.push(char::from(byte));
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

fn form_encode(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                out.push(char::from(byte));
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
}

fn form_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        match bytes[index] {
            b'+' => {
                out.push(b' ');
                index += 1;
            }
            b'%' if index + 2 < bytes.len() => {
                match (hex_value(bytes[index + 1]), hex_value(bytes[index + 2])) {
                    (Some(high), Some(low)) => {
                        out.push(high * 16 + low);
                        index += 3;
                    }
                    _ => {
                        out.push(b'%');
                        index += 1;
                    }
                }
            }
            byte => {
                out.push(byte);
                index += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

#[cfg(test)]
#[path = "replace_tests.rs"]
mod tests;
