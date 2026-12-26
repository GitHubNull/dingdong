//! Input loading helpers for `--args`, `--config`, `@file` and stdin (`-`).

use std::fs;
use std::io::Read;

use serde_json::Value;

use crate::error::CliError;

/// Read a CLI value spec: `-` reads stdin, `@path` reads a file, anything else is inline text.
pub fn read_spec_text<R: Read + ?Sized>(
    spec: &str,
    stdin: &mut R,
    label: &str,
) -> Result<String, CliError> {
    if spec == "-" {
        let mut text = String::new();
        stdin.read_to_string(&mut text).map_err(|error| {
            CliError::usage(format!("failed to read {label} from stdin: {error}"))
        })?;
        return Ok(text);
    }
    if let Some(path) = spec.strip_prefix('@') {
        if path.is_empty() {
            return Err(CliError::usage(format!(
                "{label}: missing file path after '@'"
            )));
        }
        return fs::read_to_string(path).map_err(|error| {
            CliError::usage(format!("failed to read {label} file '{path}': {error}"))
        });
    }
    Ok(spec.to_string())
}

/// Parse JSON text with a user-facing error message.
pub fn parse_json_text(text: &str, label: &str) -> Result<Value, CliError> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err(CliError::usage(format!("{label} is empty; expected JSON")));
    }
    serde_json::from_str(trimmed)
        .map_err(|error| CliError::usage(format!("invalid JSON in {label}: {error}")))
}

/// Load a JSON value from inline text, `@file`, or `-` (stdin).
pub fn load_json<R: Read + ?Sized>(
    spec: &str,
    stdin: &mut R,
    label: &str,
) -> Result<Value, CliError> {
    let text = read_spec_text(spec, stdin, label)?;
    parse_json_text(&text, label)
}

/// Require a JSON value to be an object.
pub fn require_object(value: Value, label: &str) -> Result<Value, CliError> {
    if value.is_object() {
        Ok(value)
    } else {
        Err(CliError::usage(format!("{label} must be a JSON object")))
    }
}

/// Load a required JSON object from inline text, `@file`, or `-` (stdin).
pub fn load_json_object_required<R: Read + ?Sized>(
    spec: &str,
    stdin: &mut R,
    label: &str,
) -> Result<Value, CliError> {
    let value = load_json(spec, stdin, label)?;
    require_object(value, label)
}

/// Load an optional JSON object; `None` yields `{}`.
pub fn load_json_object<R: Read + ?Sized>(
    spec: Option<&str>,
    stdin: &mut R,
    label: &str,
) -> Result<Value, CliError> {
    match spec {
        None => Ok(serde_json::json!({})),
        Some(spec) => load_json_object_required(spec, stdin, label),
    }
}

/// Parse a comma-separated integer id list such as `1,2,3`.
pub fn parse_id_list(text: &str, label: &str) -> Result<Vec<i64>, CliError> {
    let mut ids = Vec::new();
    for part in text.split(',') {
        let part = part.trim();
        if part.is_empty() {
            continue;
        }
        let id = part.parse::<i64>().map_err(|_| {
            CliError::usage(format!("invalid {label} id '{part}': expected an integer"))
        })?;
        ids.push(id);
    }
    if ids.is_empty() {
        return Err(CliError::usage(format!(
            "{label} must contain at least one id"
        )));
    }
    Ok(ids)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::Cursor;

    #[test]
    fn parses_inline_json_and_rejects_garbage() {
        assert_eq!(
            parse_json_text(" {\"a\":1} ", "test").unwrap(),
            json!({"a": 1})
        );
        let error = parse_json_text("{bad", "test").unwrap_err();
        assert_eq!(error.exit_code(), 2);
        assert!(error.message.contains("invalid JSON in test"));
        let empty = parse_json_text("   ", "test").unwrap_err();
        assert!(empty.message.contains("empty"));
    }

    #[test]
    fn reads_from_stdin_file_and_inline() {
        let mut stdin = Cursor::new(b"{\"stdin\":true}".to_vec());
        let value = load_json("-", &mut stdin, "--args").unwrap();
        assert_eq!(value, json!({"stdin": true}));

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("args.json");
        fs::write(&path, "{\"file\":true}").unwrap();
        let spec = format!("@{}", path.display());
        let value = load_json(&spec, &mut Cursor::new(Vec::new()), "--args").unwrap();
        assert_eq!(value, json!({"file": true}));

        let missing = load_json(
            "@/does/not/exist.json",
            &mut Cursor::new(Vec::new()),
            "--args",
        )
        .unwrap_err();
        assert_eq!(missing.exit_code(), 2);
        assert!(missing.message.contains("failed to read --args file"));
    }

    #[test]
    fn object_helpers_enforce_objects() {
        let mut stdin = Cursor::new(Vec::new());
        assert_eq!(
            load_json_object(None, &mut stdin, "--args").unwrap(),
            json!({})
        );
        assert_eq!(
            load_json_object(Some("{\"x\":1}"), &mut stdin, "--args").unwrap(),
            json!({"x": 1})
        );
        let error = load_json_object(Some("[1,2]"), &mut stdin, "--args").unwrap_err();
        assert_eq!(error.exit_code(), 2);
        assert!(error.message.contains("must be a JSON object"));
        let error = load_json_object_required("null", &mut stdin, "--config").unwrap_err();
        assert!(error.message.contains("--config"));
    }

    #[test]
    fn parses_id_lists() {
        assert_eq!(parse_id_list("1, 2,3", "--ids").unwrap(), vec![1, 2, 3]);
        assert_eq!(parse_id_list(" 42 ", "--ids").unwrap(), vec![42]);
        let empty = parse_id_list(" , ", "--ids").unwrap_err();
        assert_eq!(empty.exit_code(), 2);
        assert!(empty.message.contains("at least one id"));
        let invalid = parse_id_list("1,abc", "--ids").unwrap_err();
        assert_eq!(invalid.exit_code(), 2);
        assert!(invalid.message.contains("invalid --ids id 'abc'"));
    }
}
