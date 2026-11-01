use base64::engine::general_purpose::STANDARD;
use base64::Engine;

use crate::db::queries::FilterRecord;
use crate::filter_script::HistoryItem;
use crate::utils::http_decode::{decode_body, header_value};

pub fn to_history_item(record: &FilterRecord, in_scope: bool) -> HistoryItem {
    let encoding = header_value(&record.response_headers, "content-encoding");
    let response_body = record.has_response.then(|| {
        let decoded = decode_body(
            record.response_body.as_deref().unwrap_or_default(),
            &encoding,
        );
        STANDARD.encode(decoded)
    });
    let mime = if record.response_content_type.is_empty() {
        record.request_content_type.clone()
    } else {
        record.response_content_type.clone()
    };
    HistoryItem {
        id: record.id,
        method: record.method.clone(),
        url: record.url.clone(),
        protocol: if record.is_tls { "https" } else { "http" }.to_string(),
        host: record.host.clone(),
        target_port: valid_port(record.port).unwrap_or(if record.is_tls { 443 } else { 80 }),
        path: record.path.clone(),
        query: record.query.clone(),
        request_headers: record.request_headers.clone(),
        response_headers: record.response_headers.clone(),
        request_body: STANDARD.encode(record.request_body.as_deref().unwrap_or_default()),
        response_body,
        status_code: record.status_code,
        has_response: record.has_response,
        mime,
        file_extension: record.file_extension.clone(),
        has_url_params: record.has_url_params,
        has_body_params: record.has_body_params,
        note: record.note.clone(),
        color: record.color.clone(),
        listener_port: record.listen_port.and_then(valid_port),
        timestamp: record.timestamp.clone(),
        duration_ms: record.duration_ms,
        in_scope,
    }
}

fn valid_port(port: i64) -> Option<u16> {
    u16::try_from(port).ok().filter(|port| *port != 0)
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use flate2::write::GzEncoder;
    use flate2::Compression;

    use super::*;

    #[test]
    fn converts_metadata_decodes_response_and_preserves_nil_body() {
        let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(b"response text").unwrap();
        let compressed = encoder.finish().unwrap();
        let record = FilterRecord {
            id: 7,
            method: "POST".to_string(),
            url: "https://example.com/api?q=1".to_string(),
            host: "example.com".to_string(),
            port: 443,
            listen_port: Some(8899),
            is_tls: true,
            path: "/api".to_string(),
            query: "q=1".to_string(),
            request_body: Some(vec![0, 255]),
            request_content_type: "application/octet-stream".to_string(),
            response_body: Some(compressed),
            response_content_type: "text/plain".to_string(),
            has_response: true,
            status_code: 201,
            has_url_params: true,
            has_body_params: true,
            duration_ms: 12,
            ..FilterRecord::default()
        };
        let mut record = record;
        record
            .response_headers
            .insert("Content-Encoding".to_string(), "gzip".to_string());
        let item = to_history_item(&record, true);
        assert_eq!(item.protocol, "https");
        assert_eq!(item.listener_port, Some(8899));
        assert_eq!(STANDARD.decode(item.request_body).unwrap(), [0, 255]);
        assert_eq!(
            STANDARD.decode(item.response_body.unwrap()).unwrap(),
            b"response text"
        );
        assert_eq!(item.mime, "text/plain");
        assert!(item.in_scope);

        let without_response = FilterRecord {
            is_tls: false,
            ..FilterRecord::default()
        };
        let item = to_history_item(&without_response, false);
        assert_eq!(item.protocol, "http");
        assert_eq!(item.response_body, None);
    }
}
