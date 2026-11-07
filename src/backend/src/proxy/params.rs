pub(crate) fn has_body_params(content_type: &str, body: &[u8]) -> bool {
    if body.is_empty() {
        return false;
    }

    match media_type(content_type).as_str() {
        "application/x-www-form-urlencoded" => {
            url::form_urlencoded::parse(body).any(|(name, _)| !name.is_empty())
        }
        "application/json" => match serde_json::from_slice::<serde_json::Value>(body) {
            Ok(serde_json::Value::Object(value)) => !value.is_empty(),
            Ok(serde_json::Value::Array(value)) => !value.is_empty(),
            _ => false,
        },
        "multipart/form-data" => parameter(content_type, "boundary")
            .is_some_and(|boundary| multipart_has_named_part(body, &boundary)),
        _ => false,
    }
}

fn media_type(value: &str) -> String {
    semicolon_parts(value)
        .first()
        .map(|part| part.trim().to_ascii_lowercase())
        .unwrap_or_default()
}

fn parameter(value: &str, name: &str) -> Option<String> {
    semicolon_parts(value)
        .into_iter()
        .skip(1)
        .filter_map(|part| part.split_once('='))
        .find(|(key, _)| key.trim().eq_ignore_ascii_case(name))
        .map(|(_, value)| unquote(value.trim()))
}

fn semicolon_parts(value: &str) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut start = 0;
    let mut quoted = false;
    let mut escaped = false;

    for (index, character) in value.char_indices() {
        if escaped {
            escaped = false;
            continue;
        }
        match character {
            '\\' if quoted => escaped = true,
            '"' => quoted = !quoted,
            ';' if !quoted => {
                parts.push(&value[start..index]);
                start = index + 1;
            }
            _ => {}
        }
    }
    parts.push(&value[start..]);
    parts
}

fn unquote(value: &str) -> String {
    if value.len() < 2 || !value.starts_with('"') || !value.ends_with('"') {
        return value.to_string();
    }

    let mut result = String::new();
    let mut escaped = false;
    for character in value[1..value.len() - 1].chars() {
        if escaped {
            result.push(character);
            escaped = false;
        } else if character == '\\' {
            escaped = true;
        } else {
            result.push(character);
        }
    }
    if escaped {
        result.push('\\');
    }
    result
}

fn multipart_has_named_part(body: &[u8], boundary: &str) -> bool {
    if boundary.is_empty() {
        return false;
    }
    let marker = format!("--{boundary}").into_bytes();
    let mut offset = 0;

    while let Some(relative) = find_marker(&body[offset..], &marker) {
        let marker_start = offset + relative;
        let after_marker = marker_start + marker.len();
        if body[after_marker..].starts_with(b"--") {
            return false;
        }
        let Some(part_start) = after_line_ending(body, after_marker) else {
            offset = after_marker;
            continue;
        };
        let next_marker =
            find_marker(&body[part_start..], &marker).map(|relative| part_start + relative);
        let part_end = next_marker.unwrap_or(body.len());
        if part_has_named_disposition(&body[part_start..part_end]) {
            return true;
        }
        let Some(next_marker) = next_marker else {
            return false;
        };
        offset = next_marker;
    }
    false
}

fn find_marker(body: &[u8], marker: &[u8]) -> Option<usize> {
    body.windows(marker.len())
        .enumerate()
        .find(|(index, window)| {
            *window == marker && (*index == 0 || body.get(index.wrapping_sub(1)) == Some(&b'\n'))
        })
        .map(|(index, _)| index)
}

fn after_line_ending(body: &[u8], offset: usize) -> Option<usize> {
    if body[offset..].starts_with(b"\r\n") {
        Some(offset + 2)
    } else if body[offset..].starts_with(b"\n") {
        Some(offset + 1)
    } else {
        None
    }
}

fn part_has_named_disposition(part: &[u8]) -> bool {
    let header_end = find_bytes(part, b"\r\n\r\n").or_else(|| find_bytes(part, b"\n\n"));
    let Some(header_end) = header_end else {
        return false;
    };

    String::from_utf8_lossy(&part[..header_end])
        .lines()
        .filter_map(|line| line.trim_end_matches('\r').split_once(':'))
        .filter(|(name, _)| name.trim().eq_ignore_ascii_case("content-disposition"))
        .any(|(_, value)| parameter(value, "name").is_some())
}

fn find_bytes(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

#[cfg(test)]
mod tests {
    use super::has_body_params;

    #[test]
    fn detects_urlencoded_non_empty_names() {
        assert!(has_body_params(
            "Application/X-WWW-Form-Urlencoded; charset=UTF-8",
            b"&=ignored&hello=world"
        ));
        assert!(has_body_params("application/x-www-form-urlencoded", b"a"));
        assert!(!has_body_params(
            "application/x-www-form-urlencoded",
            b"=value&=other"
        ));
        assert!(!has_body_params("application/x-www-form-urlencoded", b""));
    }

    #[test]
    fn detects_only_non_empty_json_containers() {
        assert!(has_body_params(
            "Application/JSON; Charset=utf-8",
            br#"{"a":1}"#
        ));
        assert!(has_body_params("application/json", br#"[null]"#));
        for body in [
            &b"{}"[..],
            &b"[]"[..],
            &b"null"[..],
            &b"1"[..],
            &br#"{"broken""#[..],
        ] {
            assert!(!has_body_params("application/json", body));
        }
    }

    #[test]
    fn detects_multipart_named_parts() {
        let body = b"preamble\r\n--AaB03x\r\nContent-Type: text/plain\r\n\r\nignored\r\n--AaB03x\r\nContent-Disposition: form-data; filename=\"a.txt\"; NAME=\"field\"\r\n\r\nvalue\r\n--AaB03x--\r\n";
        assert!(has_body_params(
            "Multipart/Form-Data; charset=utf-8; boundary=\"AaB03x\"",
            body
        ));
    }

    #[test]
    fn rejects_multipart_without_named_parts() {
        let without_name = b"--abc\r\nContent-Disposition: form-data; filename=\"a.txt\"\r\n\r\nvalue\r\n--abc--\r\n";
        assert!(!has_body_params(
            "multipart/form-data; boundary=abc",
            without_name
        ));
        assert!(!has_body_params("multipart/form-data", without_name));
        assert!(!has_body_params(
            "multipart/form-data; boundary=other",
            without_name
        ));
    }

    #[test]
    fn rejects_empty_unknown_and_binary_bodies() {
        assert!(!has_body_params("application/octet-stream", b"name=value"));
        assert!(!has_body_params("text/plain", br#"{"a":1}"#));
        assert!(!has_body_params("application/json", &[0, 159, 146, 150]));
        assert!(!has_body_params("application/json", b""));
    }
}
