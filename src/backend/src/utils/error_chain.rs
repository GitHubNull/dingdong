//! 错误链格式化：沿 `source()` 逐层拼接 Display 文本，
//! 让 502 错误页与日志能给出 `client error (Connect): tcp connect error: os error ...`
//! 这类可诊断的底层原因。

use std::error::Error;

const MAX_DEPTH: usize = 8;

pub fn format_error_chain(err: &(dyn Error + 'static)) -> String {
    let mut parts: Vec<String> = Vec::new();
    let mut current: Option<&(dyn Error + 'static)> = Some(err);
    while let Some(error) = current {
        if parts.len() >= MAX_DEPTH {
            break;
        }
        let message = error.to_string();
        if !message.is_empty() && parts.last() != Some(&message) {
            parts.push(message);
        }
        current = error.source();
    }
    parts.join(": ")
}

#[cfg(test)]
mod tests {
    use std::fmt;

    use super::*;

    #[derive(Debug)]
    struct Layer {
        message: &'static str,
        source: Option<Box<Layer>>,
    }

    impl Layer {
        fn leaf(message: &'static str) -> Self {
            Self {
                message,
                source: None,
            }
        }

        fn wrap(message: &'static str, source: Layer) -> Self {
            Self {
                message,
                source: Some(Box::new(source)),
            }
        }
    }

    impl fmt::Display for Layer {
        fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            f.write_str(self.message)
        }
    }

    impl Error for Layer {
        fn source(&self) -> Option<&(dyn Error + 'static)> {
            self.source
                .as_deref()
                .map(|source| source as &(dyn Error + 'static))
        }
    }

    #[test]
    fn joins_full_chain() {
        let err = Layer::wrap(
            "client error (Connect)",
            Layer::wrap("tcp connect error", Layer::leaf("os error 10061")),
        );
        assert_eq!(
            format_error_chain(&err),
            "client error (Connect): tcp connect error: os error 10061"
        );
    }

    #[test]
    fn skips_consecutive_duplicates() {
        let err = Layer::wrap("connect error", Layer::leaf("connect error"));
        assert_eq!(format_error_chain(&err), "connect error");
    }

    #[test]
    fn single_error_returns_display() {
        assert_eq!(format_error_chain(&Layer::leaf("boom")), "boom");
    }
}
