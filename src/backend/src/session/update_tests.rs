use super::{diff, DiffStatus};
use crate::session::extract::CandidateField;
use crate::session::model::{SessionField, SessionLocation, UserSession};

fn field(name: &str, value: &str, location: SessionLocation, path: &str) -> SessionField {
    SessionField {
        name: name.to_string(),
        value: value.to_string(),
        location,
        path: path.to_string(),
    }
}

fn candidate(
    name: &str,
    value: &str,
    location: SessionLocation,
    expression: &str,
) -> CandidateField {
    CandidateField::new(name, value, location, expression)
}

fn session(fields: Vec<SessionField>) -> UserSession {
    UserSession {
        id: "s1".to_string(),
        name: "alice".to_string(),
        description: String::new(),
        group: "g".to_string(),
        enabled: true,
        active: true,
        fields,
    }
}

fn base_session() -> UserSession {
    session(vec![
        field("Cookie", "a=1", SessionLocation::Header, "Cookie"),
        field("X-Token", "old", SessionLocation::Header, "X-Token"),
        field("token", "j1", SessionLocation::BodyJson, "auth.token"),
        field("sid", "s1", SessionLocation::BodyUrlencoded, "sid"),
    ])
}

#[test]
fn matches_by_expression_then_names_and_marks_statuses() {
    let diffs = diff(
        &base_session(),
        &[
            candidate("cookie", "a=1", SessionLocation::Header, "cookie"),
            candidate("X-Token", "new", SessionLocation::Header, "X-Token"),
            candidate("token", "j2", SessionLocation::BodyJson, "auth.token"),
            candidate(
                "Authorization",
                "Bearer x",
                SessionLocation::Header,
                "Authorization",
            ),
        ],
    );
    assert_eq!(diffs.len(), 5);
    assert_eq!(diffs[0].name(), "Cookie");
    assert_eq!(diffs[0].status, DiffStatus::Unchanged);
    assert!(!diffs[0].selected);
    assert_eq!(diffs[1].status, DiffStatus::Updated);
    assert!(diffs[1].selected);
    assert_eq!(diffs[1].new_value.as_deref(), Some("new"));
    assert_eq!(diffs[2].status, DiffStatus::Updated);
    assert_eq!(diffs[3].status, DiffStatus::Missing);
    assert_eq!(diffs[3].existing_index, Some(3));
    assert_eq!(diffs[3].old_value(), Some("s1"));
    assert_eq!(diffs[4].status, DiffStatus::New);
    assert!(diffs[4].selected);
    assert_eq!(diffs[4].expression(), "Authorization");
}

#[test]
fn one_existing_field_is_consumed_at_most_once() {
    let diffs = diff(
        &session(vec![field(
            "X-Token",
            "v",
            SessionLocation::Header,
            "X-Token",
        )]),
        &[
            candidate("X-Token", "a", SessionLocation::Header, "X-Token"),
            candidate("x-token", "b", SessionLocation::Header, "x-token"),
        ],
    );
    assert_eq!(diffs.len(), 2);
    assert_eq!(diffs[0].status, DiffStatus::Updated);
    assert_eq!(diffs[1].status, DiffStatus::New);
}

#[test]
fn body_names_are_case_sensitive() {
    let diffs = diff(
        &session(vec![field("Token", "v", SessionLocation::BodyJson, "a")]),
        &[candidate("token", "v", SessionLocation::BodyJson, "b")],
    );
    assert_eq!(diffs[0].status, DiffStatus::Missing);
    assert_eq!(diffs[1].status, DiffStatus::New);
}

#[test]
fn empty_candidate_expression_skips_expression_round() {
    let diffs = diff(
        &session(vec![field(
            "X-Token",
            "v",
            SessionLocation::Header,
            "X-Token",
        )]),
        &[candidate("X-Token", "v2", SessionLocation::Header, "")],
    );
    assert_eq!(diffs[0].status, DiffStatus::Updated);
    assert_eq!(diffs[0].expression(), "");
}
