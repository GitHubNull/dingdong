//! 执行上下文：单次报文处理期间跨节点共享的变量表，支持 `{{var}}` 展开。

use std::collections::HashMap;

#[derive(Debug, Clone, Default)]
pub struct ExecContext {
    vars: HashMap<String, String>,
}

impl ExecContext {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn set(&mut self, name: &str, value: impl Into<String>) {
        let name = name.trim();
        if !name.is_empty() {
            self.vars.insert(name.to_string(), value.into());
        }
    }

    pub fn get(&self, name: &str) -> Option<&str> {
        self.vars.get(name).map(String::as_str)
    }

    /// 删除变量（change 节点的 delete/move 用）；返回是否删除成功。
    pub fn remove(&mut self, name: &str) -> bool {
        self.vars.remove(name).is_some()
    }

    pub fn vars(&self) -> &HashMap<String, String> {
        &self.vars
    }

    /// 展开模板中的 `{{name}}`；未定义变量保留字面（与环境变量模块同口径）。
    pub fn expand(&self, template: &str) -> String {
        expand_template(template, |name| self.get(name).map(str::to_string))
    }
}

pub fn expand_template(template: &str, lookup: impl Fn(&str) -> Option<String>) -> String {
    let mut output = String::with_capacity(template.len());
    let mut rest = template;
    while let Some(start) = rest.find("{{") {
        output.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        match after.find("}}") {
            Some(end) => {
                let name = after[..end].trim();
                match lookup(name) {
                    Some(value) => output.push_str(&value),
                    None => {
                        output.push_str("{{");
                        output.push_str(&after[..end]);
                        output.push_str("}}");
                    }
                }
                rest = &after[end + 2..];
            }
            None => {
                output.push_str(&rest[start..]);
                rest = "";
            }
        }
    }
    output.push_str(rest);
    output
}

#[cfg(test)]
#[path = "context_tests.rs"]
mod tests;
