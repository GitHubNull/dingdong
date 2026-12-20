//! 内置编解码与摘要节点实现。

use std::io::Read;

use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use base64::Engine;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CodecKind {
    Base64,
    Base64Url,
    Hex,
    Url,
    Html,
    Unicode,
    Gzip,
    Zlib,
    Deflate,
    Brotli,
    Zstd,
}

impl CodecKind {
    pub fn parse(name: &str) -> Result<Self, String> {
        match name {
            "base64" => Ok(Self::Base64),
            "base64url" => Ok(Self::Base64Url),
            "hex" => Ok(Self::Hex),
            "url" => Ok(Self::Url),
            "html" => Ok(Self::Html),
            "unicode" => Ok(Self::Unicode),
            "gzip" => Ok(Self::Gzip),
            "zlib" => Ok(Self::Zlib),
            "deflate" => Ok(Self::Deflate),
            "brotli" => Ok(Self::Brotli),
            "zstd" => Ok(Self::Zstd),
            other => Err(format!("未知编解码算法: {other}")),
        }
    }
}

pub fn encode(kind: CodecKind, input: &[u8]) -> Result<Vec<u8>, String> {
    match kind {
        CodecKind::Base64 => Ok(STANDARD.encode(input).into_bytes()),
        CodecKind::Base64Url => Ok(URL_SAFE_NO_PAD.encode(input).into_bytes()),
        CodecKind::Hex => Ok(hex_encode(input).into_bytes()),
        CodecKind::Url => Ok(percent_encode_all(input).into_bytes()),
        CodecKind::Html => Ok(html_escape(input).into_bytes()),
        CodecKind::Unicode => Ok(unicode_escape(input).into_bytes()),
        CodecKind::Gzip => {
            use flate2::write::GzEncoder;
            use flate2::Compression;
            use std::io::Write;
            let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
            encoder
                .write_all(input)
                .map_err(|error| format!("gzip 编码失败: {error}"))?;
            encoder
                .finish()
                .map_err(|error| format!("gzip 编码失败: {error}"))
        }
        CodecKind::Zlib => {
            use flate2::write::ZlibEncoder;
            use flate2::Compression;
            use std::io::Write;
            let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
            encoder
                .write_all(input)
                .map_err(|error| format!("zlib 编码失败: {error}"))?;
            encoder
                .finish()
                .map_err(|error| format!("zlib 编码失败: {error}"))
        }
        CodecKind::Deflate => {
            use flate2::write::DeflateEncoder;
            use flate2::Compression;
            use std::io::Write;
            let mut encoder = DeflateEncoder::new(Vec::new(), Compression::default());
            encoder
                .write_all(input)
                .map_err(|error| format!("deflate 编码失败: {error}"))?;
            encoder
                .finish()
                .map_err(|error| format!("deflate 编码失败: {error}"))
        }
        CodecKind::Brotli => {
            use std::io::Write;
            let mut output = Vec::new();
            let params = brotli::enc::BrotliEncoderParams::default();
            let mut writer = brotli::CompressorWriter::with_params(&mut output, 4096, &params);
            writer
                .write_all(input)
                .map_err(|error| format!("brotli 编码失败: {error}"))?;
            drop(writer);
            Ok(output)
        }
        CodecKind::Zstd => {
            zstd::stream::encode_all(input, 3).map_err(|error| format!("zstd 编码失败: {error}"))
        }
    }
}

pub fn decode(kind: CodecKind, input: &[u8]) -> Result<Vec<u8>, String> {
    match kind {
        CodecKind::Base64 => STANDARD
            .decode(trim_ascii(input))
            .map_err(|error| format!("base64 解码失败: {error}")),
        CodecKind::Base64Url => {
            let mut cleaned = trim_ascii(input).to_vec();
            while cleaned.last() == Some(&b'=') {
                cleaned.pop();
            }
            URL_SAFE_NO_PAD
                .decode(&cleaned)
                .map_err(|error| format!("base64url 解码失败: {error}"))
        }
        CodecKind::Hex => hex_decode(trim_ascii(input)),
        CodecKind::Url => Ok(percent_decode_all(input)),
        CodecKind::Html => Ok(html_unescape(input).into_bytes()),
        CodecKind::Unicode => unicode_unescape(input),
        CodecKind::Gzip => {
            let mut decoder = flate2::read::GzDecoder::new(input);
            let mut output = Vec::new();
            decoder
                .read_to_end(&mut output)
                .map_err(|error| format!("gzip 解码失败: {error}"))?;
            Ok(output)
        }
        CodecKind::Zlib => {
            let mut decoder = flate2::read::ZlibDecoder::new(input);
            let mut output = Vec::new();
            decoder
                .read_to_end(&mut output)
                .map_err(|error| format!("zlib 解码失败: {error}"))?;
            Ok(output)
        }
        CodecKind::Deflate => {
            let mut decoder = flate2::read::DeflateDecoder::new(input);
            let mut output = Vec::new();
            decoder
                .read_to_end(&mut output)
                .map_err(|error| format!("deflate 解码失败: {error}"))?;
            Ok(output)
        }
        CodecKind::Brotli => {
            let mut decoder = brotli::Decompressor::new(input, 4096);
            let mut output = Vec::new();
            decoder
                .read_to_end(&mut output)
                .map_err(|error| format!("brotli 解码失败: {error}"))?;
            Ok(output)
        }
        CodecKind::Zstd => {
            zstd::stream::decode_all(input).map_err(|error| format!("zstd 解码失败: {error}"))
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HashKind {
    Md5,
    Sha1,
    Sha256,
    Sm3,
}

impl HashKind {
    pub fn parse(name: &str) -> Result<Self, String> {
        match name {
            "md5" => Ok(Self::Md5),
            "sha1" => Ok(Self::Sha1),
            "sha256" => Ok(Self::Sha256),
            "sm3" => Ok(Self::Sm3),
            other => Err(format!("未知摘要算法: {other}")),
        }
    }
}

pub fn hash(kind: HashKind, input: &[u8]) -> Vec<u8> {
    use sha1::Sha1;
    use sha2::{Digest, Sha256};
    match kind {
        HashKind::Md5 => {
            use md5::Md5;
            Md5::digest(input).to_vec()
        }
        HashKind::Sha1 => Sha1::digest(input).to_vec(),
        HashKind::Sha256 => Sha256::digest(input).to_vec(),
        HashKind::Sm3 => sm3::Sm3::digest(input).to_vec(),
    }
}

pub fn hex_encode(input: &[u8]) -> String {
    let mut output = String::with_capacity(input.len() * 2);
    for byte in input {
        output.push_str(&format!("{byte:02x}"));
    }
    output
}

pub fn hex_decode(input: &[u8]) -> Result<Vec<u8>, String> {
    let text = std::str::from_utf8(input).map_err(|_| "hex 输入不是 ASCII".to_string())?;
    let text = text.trim();
    if text.len() % 2 != 0 {
        return Err("hex 输入长度必须为偶数".to_string());
    }
    let mut output = Vec::with_capacity(text.len() / 2);
    for pair in text.as_bytes().chunks(2) {
        let high = hex_value(pair[0])?;
        let low = hex_value(pair[1])?;
        output.push(high << 4 | low);
    }
    Ok(output)
}

fn hex_value(byte: u8) -> Result<u8, String> {
    match byte {
        b'0'..=b'9' => Ok(byte - b'0'),
        b'a'..=b'f' => Ok(byte - b'a' + 10),
        b'A'..=b'F' => Ok(byte - b'A' + 10),
        _ => Err(format!("非法 hex 字符: {}", byte as char)),
    }
}

fn trim_ascii(input: &[u8]) -> &[u8] {
    let mut slice = input;
    while let Some((&last, rest)) = slice.split_last() {
        if last.is_ascii_whitespace() {
            slice = rest;
        } else {
            break;
        }
    }
    slice
}

fn percent_encode_all(input: &[u8]) -> String {
    let mut output = String::with_capacity(input.len() * 3);
    for byte in input {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                output.push(*byte as char)
            }
            _ => output.push_str(&format!("%{byte:02X}")),
        }
    }
    output
}

fn percent_decode_all(input: &[u8]) -> Vec<u8> {
    let mut output = Vec::with_capacity(input.len());
    let mut index = 0;
    while index < input.len() {
        if input[index] == b'%' && index + 3 <= input.len() {
            if let (Ok(high), Ok(low)) = (hex_value(input[index + 1]), hex_value(input[index + 2]))
            {
                output.push(high << 4 | low);
                index += 3;
                continue;
            }
        }
        output.push(input[index]);
        index += 1;
    }
    output
}

fn html_escape(input: &[u8]) -> String {
    let text = String::from_utf8_lossy(input);
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#x27;")
}

fn html_unescape(input: &[u8]) -> String {
    let text = String::from_utf8_lossy(input);
    let mut output = String::with_capacity(text.len());
    let mut rest = text.as_ref();
    while let Some(pos) = rest.find('&') {
        output.push_str(&rest[..pos]);
        let entity = &rest[pos..];
        let Some(end) = entity.find(';') else {
            output.push_str(entity);
            return output;
        };
        let decoded = match &entity[1..end] {
            "quot" => Some('"'),
            "gt" => Some('>'),
            "lt" => Some('<'),
            "amp" => Some('&'),
            _ => decode_numeric_entity(&entity[1..end]),
        };
        match decoded {
            Some(ch) => {
                output.push(ch);
                rest = &entity[end + 1..];
            }
            None => {
                output.push('&');
                rest = &entity[1..];
            }
        }
    }
    output.push_str(rest);
    output
}

fn decode_numeric_entity(body: &str) -> Option<char> {
    let (radix, digits) =
        if let Some(hex) = body.strip_prefix("#x").or_else(|| body.strip_prefix("#X")) {
            (16, hex)
        } else {
            (10, body.strip_prefix('#')?)
        };
    if digits.is_empty() || !digits.chars().all(|c| c.is_digit(radix)) {
        return None;
    }
    let code = u32::from_str_radix(digits, radix).ok()?;
    char::from_u32(code).filter(|ch| !ch.is_control() || matches!(ch, '\t' | '\n' | '\r'))
}

fn unicode_escape(input: &[u8]) -> String {
    let text = String::from_utf8_lossy(input);
    let mut output = String::with_capacity(text.len());
    let mut buf = [0u16; 2];
    for ch in text.chars() {
        if ch.is_ascii() {
            output.push(ch);
        } else {
            for unit in ch.encode_utf16(&mut buf) {
                output.push_str(&format!("\\u{unit:04x}"));
            }
        }
    }
    output
}

fn unicode_unescape(input: &[u8]) -> Result<Vec<u8>, String> {
    let text = std::str::from_utf8(input).map_err(|_| "unicode 输入不是合法 UTF-8".to_string())?;
    let mut output = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '\\' && chars.peek() == Some(&'u') {
            chars.next();
            let digits: String = chars.by_ref().take(4).collect();
            if digits.len() == 4 {
                if let Ok(code) = u32::from_str_radix(&digits, 16) {
                    if (0xD800..0xDC00).contains(&code) {
                        if let Some(decoded) = merge_surrogate_pair(code, &mut chars) {
                            output.push(decoded);
                        } else {
                            output.push('\\');
                            output.push('u');
                            output.push_str(&digits);
                        }
                        continue;
                    }
                    if let Some(decoded) = char::from_u32(code) {
                        output.push(decoded);
                        continue;
                    }
                }
            }
            output.push('\\');
            output.push('u');
            output.push_str(&digits);
        } else {
            output.push(ch);
        }
    }
    Ok(output.into_bytes())
}

/// 高代理码点后紧跟 \uDC00-\uDFFF 低代理时合并为非 BMP 字符并消耗低代理段。
fn merge_surrogate_pair(
    high: u32,
    chars: &mut std::iter::Peekable<std::str::Chars>,
) -> Option<char> {
    let mut lookahead = chars.clone();
    if lookahead.next() != Some('\\') || lookahead.next() != Some('u') {
        return None;
    }
    let low_digits: String = lookahead.by_ref().take(4).collect();
    let low = u32::from_str_radix(&low_digits, 16).ok()?;
    if !(0xDC00..0xE000).contains(&low) {
        return None;
    }
    let merged = 0x10000 + ((high - 0xD800) << 10) + (low - 0xDC00);
    let decoded = char::from_u32(merged)?;
    *chars = lookahead;
    Some(decoded)
}

#[cfg(test)]
#[path = "builtin_tests.rs"]
mod tests;
