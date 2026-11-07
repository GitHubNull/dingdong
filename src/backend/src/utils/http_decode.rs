use std::collections::HashMap;
use std::io::Read;

use flate2::read::{DeflateDecoder, GzDecoder, ZlibDecoder};

pub fn header_value(headers: &HashMap<String, String>, name: &str) -> String {
    headers
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value.clone())
        .unwrap_or_default()
}

pub fn decode_body(body: &[u8], content_encoding: &str) -> Vec<u8> {
    if body.is_empty() || content_encoding.trim().is_empty() {
        return body.to_vec();
    }

    let encodings: Vec<String> = content_encoding
        .split(',')
        .map(|value| value.trim().to_ascii_lowercase())
        .filter(|value| !value.is_empty())
        .collect();

    let mut decoded = body.to_vec();
    for encoding in encodings.iter().rev() {
        let next = match encoding.as_str() {
            "gzip" | "x-gzip" => gzip_decode(&decoded),
            "deflate" => deflate_decode(&decoded),
            "br" => brotli_decode(&decoded),
            "zstd" => zstd::stream::decode_all(decoded.as_slice()).ok(),
            "identity" => Some(decoded.clone()),
            _ => None,
        };
        if let Some(value) = next {
            decoded = value;
        }
    }
    decoded
}

fn gzip_decode(data: &[u8]) -> Option<Vec<u8>> {
    let mut decoder = GzDecoder::new(data);
    let mut output = Vec::new();
    decoder.read_to_end(&mut output).ok().map(|_| output)
}

fn deflate_decode(data: &[u8]) -> Option<Vec<u8>> {
    let mut zlib = ZlibDecoder::new(data);
    let mut output = Vec::new();
    if zlib.read_to_end(&mut output).is_ok() {
        return Some(output);
    }

    let mut raw = DeflateDecoder::new(data);
    let mut output = Vec::new();
    raw.read_to_end(&mut output).ok().map(|_| output)
}

fn brotli_decode(data: &[u8]) -> Option<Vec<u8>> {
    let mut decoder = brotli::Decompressor::new(data, 4096);
    let mut output = Vec::new();
    decoder.read_to_end(&mut output).ok().map(|_| output)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::{GzEncoder, ZlibEncoder};
    use flate2::Compression;
    use std::io::Write;

    fn gzip(data: &[u8]) -> Vec<u8> {
        let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(data).unwrap();
        encoder.finish().unwrap()
    }

    fn zlib(data: &[u8]) -> Vec<u8> {
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(data).unwrap();
        encoder.finish().unwrap()
    }

    fn brotli(data: &[u8]) -> Vec<u8> {
        let mut output = Vec::new();
        {
            let mut encoder = brotli::CompressorWriter::new(&mut output, 4096, 5, 22);
            encoder.write_all(data).unwrap();
        }
        output
    }

    #[test]
    fn decodes_supported_encodings() {
        let payload = b"dingdong response body";
        assert_eq!(decode_body(&gzip(payload), "gzip"), payload);
        assert_eq!(decode_body(&zlib(payload), "deflate"), payload);
        assert_eq!(decode_body(&brotli(payload), "br"), payload);
        assert_eq!(
            decode_body(
                &zstd::stream::encode_all(payload.as_slice(), 3).unwrap(),
                "zstd"
            ),
            payload
        );
    }

    #[test]
    fn decodes_multi_encoding_in_reverse_order() {
        let payload = b"multi encoded body";
        let encoded = brotli(&gzip(payload));
        assert_eq!(decode_body(&encoded, "gzip, br"), payload);
    }

    #[test]
    fn keeps_unknown_or_broken_body() {
        let payload = b"not compressed";
        assert_eq!(decode_body(payload, "identity"), payload);
        assert_eq!(decode_body(payload, "unknown"), payload);
        assert_eq!(decode_body(payload, "gzip"), payload);
    }

    #[test]
    fn finds_header_case_insensitively() {
        let mut headers = HashMap::new();
        headers.insert("Content-Encoding".to_string(), "gzip".to_string());
        assert_eq!(header_value(&headers, "content-encoding"), "gzip");
    }
}
