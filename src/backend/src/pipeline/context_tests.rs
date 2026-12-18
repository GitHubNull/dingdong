use super::*;

#[test]
fn expand_replaces_known_and_keeps_unknown_literal() {
    let mut ctx = ExecContext::new();
    ctx.set("key", "abc123");
    assert_eq!(ctx.expand("k={{key}}"), "k=abc123");
    assert_eq!(ctx.expand("k={{missing}}"), "k={{missing}}");
    assert_eq!(ctx.expand("{{key}}-{{key}}"), "abc123-abc123");
    assert_eq!(ctx.expand("no markers"), "no markers");
    assert_eq!(ctx.expand("{{ broken"), "{{ broken");
}

#[test]
fn set_ignores_blank_name() {
    let mut ctx = ExecContext::new();
    ctx.set("  ", "v");
    assert!(ctx.vars().is_empty());
}

#[test]
fn whitespace_in_marker_is_trimmed() {
    let mut ctx = ExecContext::new();
    ctx.set("token", "t");
    assert_eq!(ctx.expand("{{ token }}"), "t");
}
