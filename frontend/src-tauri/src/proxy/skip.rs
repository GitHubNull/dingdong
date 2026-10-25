use hudsucker::hyper::header;
use hudsucker::hyper::Request;
use hudsucker::Body;

pub fn is_websocket_upgrade(request: &Request<Body>) -> bool {
    request
        .headers()
        .get(header::UPGRADE)
        .and_then(|value| value.to_str().ok())
        .map(|value| value.eq_ignore_ascii_case("websocket"))
        .unwrap_or(false)
}

pub fn is_dev_server(authority: &str) -> bool {
    let (host, port) = split_authority(authority);
    let is_loopback = matches!(
        host.to_ascii_lowercase().as_str(),
        "localhost" | "127.0.0.1" | "::1"
    );
    is_loopback && matches!(port, Some(1420) | Some(5173))
}

pub fn split_authority(value: &str) -> (String, Option<u16>) {
    if let Some(rest) = value.strip_prefix('[') {
        if let Some(end) = rest.find(']') {
            let host = rest[..end].to_string();
            let port = rest[end + 1..]
                .strip_prefix(':')
                .and_then(|port| port.parse().ok());
            return (host, port);
        }
    }

    if let Some((host, port)) = value.rsplit_once(':') {
        if let Ok(port) = port.parse() {
            return (host.to_string(), Some(port));
        }
    }

    (value.to_string(), None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_dev_servers_only_on_loopback() {
        assert!(is_dev_server("localhost:1420"));
        assert!(is_dev_server("127.0.0.1:5173"));
        assert!(!is_dev_server("example.com:1420"));
        assert!(!is_dev_server("127.0.0.1:80"));
    }

    #[test]
    fn splits_ipv4_and_ipv6_authorities() {
        assert_eq!(
            split_authority("example.com:443"),
            ("example.com".to_string(), Some(443))
        );
        assert_eq!(
            split_authority("[::1]:8899"),
            ("::1".to_string(), Some(8899))
        );
        assert_eq!(split_authority("goditing"), ("goditing".to_string(), None));
    }
}
