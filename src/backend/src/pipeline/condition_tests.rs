use std::collections::BTreeMap;

use super::super::context::ExecContext;
use super::super::ports::HookMessage;
use super::super::values::EvalEnv;
use super::*;

fn env_with(body: &str, vars: &[(&str, &str)]) -> (HookMessage, ExecContext) {
    let message = HookMessage::request(
        "POST",
        "http://a.test/",
        BTreeMap::new(),
        body.as_bytes().to_vec(),
    );
    let ctx = {
        let mut ctx = ExecContext::new();
        for (name, value) in vars {
            ctx.set(name, *value);
        }
        ctx
    };
    (message, ctx)
}

fn eval(op: &str, input: &str, value: &str, value2: &str) -> bool {
    let (message, ctx) = env_with("x", &[]);
    let env = EvalEnv::main(&message, &ctx);
    let rule = serde_json::json!({"op": op, "value": value, "value2": value2});
    Condition::from_value(&rule)
        .unwrap()
        .eval(&env, input)
        .unwrap()
}

#[test]
fn eq_neq_contains_and_affixes() {
    assert!(eval("eq", "abc", "abc", ""));
    assert!(!eval("eq", "abc", "abd", ""));
    assert!(eval("neq", "abc", "abd", ""));
    assert!(eval("contains", "abcdef", "cde", ""));
    assert!(eval("notContains", "abcdef", "xyz", ""));
    assert!(eval("startsWith", "abcdef", "abc", ""));
    assert!(eval("endsWith", "abcdef", "def", ""));
}

#[test]
fn numeric_compare_when_parseable_else_lexicographic() {
    assert!(eval("lt", "9", "10", "")); // 数值：9 < 10
    assert!(!eval("lt", "9x", "10", "")); // 非数值 → 字典序："9x" > "10"
    assert!(eval("gt", "10", "9", ""));
    assert!(eval("lte", "9", "9", ""));
    assert!(eval("gte", "9.5", "9.5", ""));
    assert!(eval("between", "5", "1", "10"));
    assert!(!eval("between", "11", "1", "10"));
}

#[test]
fn empty_regex_always_and_template_expansion() {
    assert!(eval("empty", "", "ignored", ""));
    assert!(eval("notEmpty", "x", "", ""));
    assert!(eval("regex", "abc123", "[0-9]+$", ""));
    assert!(eval("always", "anything", "", ""));
    // 模板展开：value 支持 {{var}}。
    let (message, ctx) = env_with("x", &[("expect", "abc")]);
    let env = EvalEnv::main(&message, &ctx);
    let rule = serde_json::json!({"op": "eq", "value": "{{expect}}"});
    assert!(Condition::from_value(&rule)
        .unwrap()
        .eval(&env, "abc")
        .unwrap());
}

#[test]
fn invalid_regex_and_unknown_op_error() {
    let (message, ctx) = env_with("x", &[]);
    let env = EvalEnv::main(&message, &ctx);
    let rule = serde_json::json!({"op": "regex", "value": "("});
    assert!(Condition::from_value(&rule)
        .unwrap()
        .eval(&env, "x")
        .is_err());
    let bad = serde_json::json!({"op": "wat"});
    assert!(Condition::from_value(&bad).is_err());
}
