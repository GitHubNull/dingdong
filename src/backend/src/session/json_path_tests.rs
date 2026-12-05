use serde_json::{json, Value};

use super::{get_value, set_value};

fn set(json: Value, path: &str, value: &str) -> Value {
    let updated = set_value(&json.to_string(), path, value).expect("path should apply");
    serde_json::from_str(&updated).unwrap()
}

#[test]
fn creates_nested_objects() {
    assert_eq!(
        set(json!({"x": 1}), "a.b.c", "v"),
        json!({"x": 1, "a": {"b": {"c": "v"}}})
    );
}

#[test]
fn creates_and_fills_arrays_with_objects() {
    assert_eq!(
        set(json!({}), "users[1].token", "t"),
        json!({"users": [{}, {"token": "t"}]})
    );
}

#[test]
fn final_index_fills_with_null() {
    assert_eq!(
        set(json!({}), "tokens[2]", "t"),
        json!({"tokens": [null, null, "t"]})
    );
}

#[test]
fn replaces_scalar_intermediate_with_object() {
    assert_eq!(set(json!({"a": 1}), "a.b", "v"), json!({"a": {"b": "v"}}));
}

#[test]
fn replaces_empty_value() {
    assert_eq!(set(json!({"a": "old"}), "a", ""), json!({"a": ""}));
}

#[test]
fn trailing_dot_is_ignored() {
    assert_eq!(set(json!({}), "a.", "v"), json!({"a": "v"}));
}

#[test]
fn array_root_left_unchanged() {
    let updated = set_value("[1,2]", "a", "v").unwrap();
    let parsed: Value = serde_json::from_str(&updated).unwrap();
    assert_eq!(parsed, json!([1, 2]));
}

#[test]
fn invalid_json_returns_none() {
    assert!(set_value("{oops", "a", "v").is_none());
}

#[test]
fn invalid_index_returns_none() {
    assert!(set_value("{}", "a[x]", "v").is_none());
    assert!(set_value("{}", "a[0", "v").is_none());
}

#[test]
fn existing_non_array_index_aborts() {
    assert!(set_value(r#"{"a": {}}"#, "a[0].x", "v").is_none());
    assert!(set_value(r#"{"a": "text"}"#, "a[0]", "v").is_none());
}

#[test]
fn get_reads_string_number_bool_and_containers() {
    let text = r#"{"token":"abc","count":3,"ok":true,"obj":{"k":"v"},"list":[1,2],"nothing":null}"#;
    assert_eq!(get_value(text, "token"), Some("abc".to_string()));
    assert_eq!(get_value(text, "count"), Some("3".to_string()));
    assert_eq!(get_value(text, "ok"), Some("true".to_string()));
    assert_eq!(get_value(text, "obj"), Some(r#"{"k":"v"}"#.to_string()));
    assert_eq!(get_value(text, "list"), Some("[1,2]".to_string()));
    assert_eq!(get_value(text, "nothing"), None);
}

#[test]
fn get_reads_nested_and_index_paths() {
    let text = r#"{"data":{"items":[{"id":"a"},{"id":"b"}]}}"#;
    assert_eq!(get_value(text, "data.items[1].id"), Some("b".to_string()));
    assert_eq!(get_value(text, "data.items[0].id"), Some("a".to_string()));
    assert_eq!(get_value(text, "data.items[5].id"), None);
    assert_eq!(get_value(text, "data.missing"), None);
}

#[test]
fn get_handles_empty_or_invalid_json() {
    assert_eq!(get_value("", "token"), None);
    assert_eq!(get_value("{oops", "token"), None);
    assert_eq!(get_value("[1,2]", "token"), None);
}
