use http::header::{CONTENT_ENCODING, CONTENT_TYPE, SET_COOKIE};
use lol_html::{element, HtmlRewriter, Settings};
use tracing::warn;

use super::config::ResponseMods;
use crate::utils::http_decode::decode_body;

/// HTML 响应修改引擎参与处理的最大字节数。
pub const MAX_HTML_MOD_BYTES: usize = 16 * 1024 * 1024;

const HIGHLIGHT_STYLE: &str = "border: 2px solid #ff6600;";

pub fn apply_response_mods(
    mods: &ResponseMods,
    parts: &mut http::response::Parts,
    body: &mut Vec<u8>,
) -> bool {
    let mut changed = false;
    if mods.remove_secure_cookie_flag {
        changed |= strip_secure_cookie_flags(&mut parts.headers);
    }
    if html_mods_enabled(mods) {
        changed |= apply_html_mods(mods, &parts.headers, body);
    }
    changed
}

fn html_mods_enabled(mods: &ResponseMods) -> bool {
    mods.unhide_hidden_form_fields
        || mods.highlight_unhidden_fields
        || mods.enable_disabled_form_fields
        || mods.remove_input_length_limits
        || mods.remove_js_form_validation
        || mods.remove_all_javascript
        || mods.remove_object_tags
        || mods.convert_https_links_to_http
}

fn strip_secure_cookie_flags(headers: &mut http::HeaderMap) -> bool {
    let Ok(regex) = regex::Regex::new(r"(?i);\s*secure\b") else {
        return false;
    };
    let values: Vec<String> = headers
        .get_all(SET_COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok().map(str::to_string))
        .collect();
    if values.is_empty() {
        return false;
    }
    let mut changed = false;
    let rewritten: Vec<String> = values
        .iter()
        .map(|value| {
            let next = regex.replace_all(value, "").into_owned();
            if next != *value {
                changed = true;
            }
            next
        })
        .collect();
    if !changed {
        return false;
    }
    headers.remove(SET_COOKIE);
    for value in rewritten {
        if let Ok(value) = http::header::HeaderValue::from_str(&value) {
            headers.append(SET_COOKIE, value);
        }
    }
    true
}

fn apply_html_mods(mods: &ResponseMods, headers: &http::HeaderMap, body: &mut Vec<u8>) -> bool {
    let content_type = headers
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default();
    if !content_type.to_ascii_lowercase().contains("text/html") {
        return false;
    }
    if body.is_empty() || body.len() > MAX_HTML_MOD_BYTES {
        return false;
    }
    let encoding = headers
        .get(CONTENT_ENCODING)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .to_string();
    let decoded = decode_body(body, &encoding);
    let Ok(html) = std::str::from_utf8(&decoded) else {
        return false;
    };
    let Some(rewritten) = rewrite_html(mods, html) else {
        return false;
    };
    match encode_body(rewritten.as_bytes(), &encoding) {
        Some(encoded) => {
            if encoded == *body {
                return false;
            }
            *body = encoded;
            true
        }
        None => {
            warn!("响应修改后的 HTML 无法按原 Content-Encoding 重编码，跳过改写");
            false
        }
    }
}

fn rewrite_html(mods: &ResponseMods, html: &str) -> Option<String> {
    let mut handlers = Vec::new();
    if mods.unhide_hidden_form_fields || mods.highlight_unhidden_fields {
        let highlight = mods.highlight_unhidden_fields;
        let unhide = mods.unhide_hidden_form_fields;
        handlers.push(element!("input[type=\"hidden\"]", move |el| {
            if unhide {
                let _ = el.set_attribute("type", "text");
            }
            if highlight {
                let style = el
                    .get_attribute("style")
                    .map(|existing| format!("{existing}; {HIGHLIGHT_STYLE}"))
                    .unwrap_or_else(|| HIGHLIGHT_STYLE.to_string());
                let _ = el.set_attribute("style", &style);
            }
            Ok(())
        }));
    }
    if mods.enable_disabled_form_fields {
        handlers.push(element!(
            "input[disabled], select[disabled], textarea[disabled], button[disabled]",
            |el| {
                el.remove_attribute("disabled");
                Ok(())
            }
        ));
    }
    if mods.remove_input_length_limits {
        handlers.push(element!("[maxlength]", |el| {
            el.remove_attribute("maxlength");
            Ok(())
        }));
    }
    if mods.remove_js_form_validation {
        handlers.push(element!("form, input, select, textarea, button", |el| {
            let event_attrs: Vec<String> = el
                .attributes()
                .iter()
                .filter(|attr| attr.name().starts_with("on"))
                .map(|attr| attr.name().to_string())
                .collect();
            for name in event_attrs {
                el.remove_attribute(&name);
            }
            if el.tag_name() == "form" {
                let _ = el.set_attribute("novalidate", "novalidate");
            }
            Ok(())
        }));
    }
    if mods.remove_all_javascript {
        handlers.push(element!("script", |el| {
            el.remove();
            Ok(())
        }));
    }
    if mods.remove_object_tags {
        handlers.push(element!("object", |el| {
            el.remove();
            Ok(())
        }));
    }
    if mods.convert_https_links_to_http {
        let Ok(regex) = regex::Regex::new(r"(?i)https://") else {
            return None;
        };
        handlers.push(element!("[href], [src], [action]", move |el| {
            for attr_name in ["href", "src", "action"] {
                if let Some(value) = el.get_attribute(attr_name) {
                    if value.to_ascii_lowercase().contains("https://") {
                        let next = regex.replace_all(&value, "http://").into_owned();
                        let _ = el.set_attribute(attr_name, &next);
                    }
                }
            }
            Ok(())
        }));
    }
    if handlers.is_empty() {
        return None;
    }
    let settings = Settings {
        element_content_handlers: handlers,
        ..Settings::default()
    };
    let mut output = Vec::with_capacity(html.len());
    let mut rewriter = HtmlRewriter::new(settings, |chunk: &[u8]| {
        output.extend_from_slice(chunk);
    });
    if rewriter.write(html.as_bytes()).is_err() || rewriter.end().is_err() {
        return None;
    }
    String::from_utf8(output).ok()
}

/// 按原 Content-Encoding 链重编码（与 decode_body 的逆序解码对应，正向应用）。
fn encode_body(data: &[u8], content_encoding: &str) -> Option<Vec<u8>> {
    if content_encoding.trim().is_empty() {
        return Some(data.to_vec());
    }
    let encodings: Vec<String> = content_encoding
        .split(',')
        .map(|value| value.trim().to_ascii_lowercase())
        .filter(|value| !value.is_empty())
        .collect();
    let mut encoded = data.to_vec();
    for encoding in &encodings {
        encoded = match encoding.as_str() {
            "gzip" | "x-gzip" => gzip_encode(&encoded)?,
            "deflate" => zlib_encode(&encoded)?,
            "br" => brotli_encode(&encoded)?,
            "zstd" => zstd::stream::encode_all(encoded.as_slice(), 3).ok()?,
            "identity" => encoded,
            _ => return None,
        };
    }
    Some(encoded)
}

fn gzip_encode(data: &[u8]) -> Option<Vec<u8>> {
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use std::io::Write;

    let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
    encoder.write_all(data).ok()?;
    encoder.finish().ok()
}

fn zlib_encode(data: &[u8]) -> Option<Vec<u8>> {
    use flate2::write::ZlibEncoder;
    use flate2::Compression;
    use std::io::Write;

    let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
    encoder.write_all(data).ok()?;
    encoder.finish().ok()
}

fn brotli_encode(data: &[u8]) -> Option<Vec<u8>> {
    use std::io::Write;

    let mut output = Vec::new();
    {
        let mut writer = brotli::CompressorWriter::new(&mut output, 4096, 5, 22);
        writer.write_all(data).ok()?;
    }
    Some(output)
}

#[cfg(test)]
#[path = "response_mods_tests.rs"]
mod tests;
