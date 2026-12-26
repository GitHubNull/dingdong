//! JSON output helpers: compact/pretty stdout output and stderr error payloads.

use std::io::{self, Write};

use serde::Serialize;

use crate::error::{CliError, ErrorKind};

/// Serialize a value as compact or pretty JSON (without trailing newline).
pub fn json_string<T: Serialize + ?Sized>(value: &T, pretty: bool) -> Result<String, CliError> {
    let result = if pretty {
        serde_json::to_string_pretty(value)
    } else {
        serde_json::to_string(value)
    };
    result.map_err(|error| {
        CliError::server(
            "serialization_error",
            format!("failed to serialize JSON: {error}"),
        )
    })
}

/// Write a JSON value followed by a newline and flush.
pub fn write_json<W: Write + ?Sized, T: Serialize + ?Sized>(
    writer: &mut W,
    value: &T,
    pretty: bool,
) -> io::Result<()> {
    let text = if pretty {
        serde_json::to_string_pretty(value)
    } else {
        serde_json::to_string(value)
    }
    .map_err(io::Error::other)?;
    writer.write_all(text.as_bytes())?;
    writer.write_all(b"\n")?;
    writer.flush()
}

/// Write a successful result to stdout; a closed stdout is treated as a clean exit.
pub fn emit_json<W: Write + ?Sized, T: Serialize + ?Sized>(
    writer: &mut W,
    value: &T,
    pretty: bool,
) -> Result<(), CliError> {
    match write_json(writer, value, pretty) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == io::ErrorKind::BrokenPipe => Ok(()),
        Err(error) => Err(CliError::new(
            ErrorKind::Server,
            "output_error",
            format!("failed to write output: {error}"),
        )),
    }
}

#[derive(Serialize)]
struct ErrorEnvelope<'a> {
    ok: bool,
    error: ErrorDetail<'a>,
}

#[derive(Serialize)]
struct ErrorDetail<'a> {
    code: &'a str,
    message: &'a str,
}

/// Render the documented failure payload: `{"ok":false,"error":{"code":...,"message":...}}`.
pub fn error_json(error: &CliError) -> String {
    let envelope = ErrorEnvelope {
        ok: false,
        error: ErrorDetail {
            code: &error.code,
            message: &error.message,
        },
    };
    serde_json::to_string(&envelope).unwrap_or_else(|_| {
        "{\"ok\":false,\"error\":{\"code\":\"internal_error\",\"message\":\"failed to serialize error\"}}"
            .to_string()
    })
}

/// Write the failure payload as a single JSON line to stderr.
pub fn write_error<W: Write>(writer: &mut W, error: &CliError) -> io::Result<()> {
    writer.write_all(error_json(error).as_bytes())?;
    writer.write_all(b"\n")?;
    writer.flush()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn compact_and_pretty_json_output() {
        let value = json!({"b": 1, "a": [true, null]});

        let mut compact = Vec::new();
        write_json(&mut compact, &value, false).unwrap();
        let compact = String::from_utf8(compact).unwrap();
        assert_eq!(compact, "{\"b\":1,\"a\":[true,null]}\n");

        let mut pretty = Vec::new();
        write_json(&mut pretty, &value, true).unwrap();
        let pretty = String::from_utf8(pretty).unwrap();
        assert!(
            pretty.contains("\n  \"b\": 1,"),
            "unexpected pretty: {pretty}"
        );
        assert!(pretty.ends_with("\n}\n"));
        assert_eq!(
            serde_json::from_str::<serde_json::Value>(&pretty).unwrap(),
            value
        );
    }

    #[test]
    fn error_payload_has_documented_shape() {
        let error = CliError::auth("unauthorized", "missing token");
        let mut buffer = Vec::new();
        write_error(&mut buffer, &error).unwrap();
        let text = String::from_utf8(buffer).unwrap();
        assert_eq!(
            text.trim_end(),
            "{\"ok\":false,\"error\":{\"code\":\"unauthorized\",\"message\":\"missing token\"}}"
        );
        let parsed: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(parsed["ok"], json!(false));
        assert_eq!(parsed["error"]["code"], json!("unauthorized"));
        assert_eq!(parsed["error"]["message"], json!("missing token"));
    }

    #[test]
    fn error_json_escapes_special_characters() {
        let error = CliError::usage("line1\nline2 \"quoted\"");
        let parsed: serde_json::Value = serde_json::from_str(&error_json(&error)).unwrap();
        assert_eq!(parsed["error"]["message"], json!("line1\nline2 \"quoted\""));
    }

    #[test]
    fn emit_json_ignores_broken_pipe() {
        struct BrokenPipe;
        impl Write for BrokenPipe {
            fn write(&mut self, _buf: &[u8]) -> io::Result<usize> {
                Err(io::Error::new(io::ErrorKind::BrokenPipe, "closed"))
            }
            fn flush(&mut self) -> io::Result<()> {
                Ok(())
            }
        }
        emit_json(&mut BrokenPipe, &json!({"ok": true}), false).unwrap();
    }
}
