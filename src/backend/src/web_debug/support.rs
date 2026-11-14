use serde::{de::DeserializeOwned, Serialize};
use serde_json::Value;

pub fn parse<T: DeserializeOwned>(args: &Value, key: &str) -> Result<T, String> {
    let value = args
        .get(key)
        .ok_or_else(|| format!("missing argument: {key}"))?;
    serde_json::from_value(value.clone())
        .map_err(|error| format!("invalid argument {key}: {error}"))
}

pub fn optional<T: DeserializeOwned>(args: &Value, key: &str) -> Result<Option<T>, String> {
    serde_json::from_value(args.get(key).cloned().unwrap_or(Value::Null))
        .map_err(|error| format!("invalid argument {key}: {error}"))
}

pub fn serialize<T: Serialize>(value: T) -> Result<Value, String> {
    serde_json::to_value(value).map_err(|error| error.to_string())
}
