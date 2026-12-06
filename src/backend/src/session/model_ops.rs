//! SessionConfig 的归一与校验实现（与模型定义分离以控制文件规模）。

use std::collections::HashSet;

use uuid::Uuid;

use super::builtin::builtin_default_fields;
use super::model::{
    DefaultField, SessionConfig, SessionLocation, MAX_DEFAULT_FIELDS, MAX_FIELDS_PER_SESSION,
    MAX_FIELD_DEFS, MAX_PLANS, MAX_SESSIONS, SESSION_CONFIG_VERSION,
};

impl SessionConfig {
    /// 补齐版本/ID/名称、清理禁用会话激活态、强制重置内置默认字段并裁剪空白。
    pub fn normalize(&mut self) {
        self.version = SESSION_CONFIG_VERSION;
        for (index, session) in self.sessions.iter_mut().enumerate() {
            if session.id.trim().is_empty() {
                session.id = Uuid::new_v4().to_string();
            }
            if session.name.trim().is_empty() {
                session.name = format!("会话 {}", index + 1);
            } else {
                session.name = session.name.trim().to_string();
            }
            session.description = session.description.trim().to_string();
            session.group = session.group.trim().to_string();
            if !session.enabled {
                session.active = false;
            }
            for field in &mut session.fields {
                field.name = field.name.trim().to_string();
                field.path = field.path.trim().to_string();
            }
        }
        for (index, def) in self.field_defs.iter_mut().enumerate() {
            if def.id.trim().is_empty() {
                def.id = Uuid::new_v4().to_string();
            }
            if def.field_name.trim().is_empty() {
                def.field_name = format!("字段 {}", index + 1);
            } else {
                def.field_name = def.field_name.trim().to_string();
            }
            def.expression = def.expression.trim().to_string();
            def.remark = def.remark.trim().to_string();
        }
        for (index, plan) in self.plans.iter_mut().enumerate() {
            if plan.id.trim().is_empty() {
                plan.id = Uuid::new_v4().to_string();
            }
            if plan.name.trim().is_empty() {
                plan.name = format!("方案 {}", index + 1);
            } else {
                plan.name = plan.name.trim().to_string();
            }
            plan.description = plan.description.trim().to_string();
            plan.domain_patterns = plan
                .domain_patterns
                .iter()
                .map(|pattern| pattern.trim().to_string())
                .filter(|pattern| !pattern.is_empty())
                .collect();
        }
        self.scope.custom_prefixes = self
            .scope
            .custom_prefixes
            .iter()
            .map(|prefix| prefix.trim().to_string())
            .filter(|prefix| !prefix.is_empty())
            .collect();
        let mut custom: Vec<DefaultField> = self
            .default_fields
            .drain(..)
            .filter(|field| !field.builtin)
            .map(|mut field| {
                if field.id.trim().is_empty() {
                    field.id = Uuid::new_v4().to_string();
                } else {
                    field.id = field.id.trim().to_string();
                }
                field.name = field.name.trim().to_string();
                field.expression = field.expression.trim().to_string();
                field
            })
            .collect();
        let mut all = builtin_default_fields();
        all.append(&mut custom);
        self.default_fields = all;
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != SESSION_CONFIG_VERSION {
            return Err(format!(
                "会话配置版本 {} 高于支持的 {SESSION_CONFIG_VERSION}",
                self.version
            ));
        }
        if self.sessions.len() > MAX_SESSIONS {
            return Err(format!("会话数量超过上限 {MAX_SESSIONS}"));
        }
        let active_count = self
            .sessions
            .iter()
            .filter(|session| session.active && session.enabled)
            .count();
        if active_count > 1 {
            return Err("同一时间只能激活一个会话".to_string());
        }
        ensure_unique_ids(
            self.sessions.iter().map(|session| session.id.as_str()),
            "会话",
        )?;
        ensure_unique_ids(
            self.field_defs.iter().map(|def| def.id.as_str()),
            "字段定义",
        )?;
        ensure_unique_ids(self.plans.iter().map(|plan| plan.id.as_str()), "会话方案")?;
        ensure_unique_ids(
            self.default_fields.iter().map(|field| field.id.as_str()),
            "默认字段",
        )?;
        if self.field_defs.len() > MAX_FIELD_DEFS {
            return Err(format!("字段定义数量超过上限 {MAX_FIELD_DEFS}"));
        }
        for (index, session) in self.sessions.iter().enumerate() {
            let label = format!("第 {} 个会话（{}）", index + 1, session.name);
            if session.name.trim().is_empty() {
                return Err(format!("{label} 名称不能为空"));
            }
            if session.fields.len() > MAX_FIELDS_PER_SESSION {
                return Err(format!("{label} 字段数量超过上限 {MAX_FIELDS_PER_SESSION}"));
            }
            for (field_index, field) in session.fields.iter().enumerate() {
                let field_label = format!("{label} 第 {} 个字段", field_index + 1);
                match field.location {
                    SessionLocation::Header => {
                        if field.name.trim().is_empty() {
                            return Err(format!("{field_label} 请求头名称不能为空"));
                        }
                    }
                    _ => {
                        if field.path.trim().is_empty() {
                            return Err(format!(
                                "{field_label}（{}）表达式不能为空",
                                field.location.label()
                            ));
                        }
                    }
                }
            }
        }
        for (index, def) in self.field_defs.iter().enumerate() {
            let label = format!("第 {} 个字段定义（{}）", index + 1, def.field_name);
            if def.field_name.trim().is_empty() {
                return Err(format!("{label} 名称不能为空"));
            }
            if def.expression.trim().is_empty() {
                return Err(format!("{label} 表达式不能为空"));
            }
        }
        if self.plans.len() > MAX_PLANS {
            return Err(format!("会话方案数量超过上限 {MAX_PLANS}"));
        }
        // 方案可引用全局字段定义或默认字段（内置默认字段 id 恒为 builtin:<位置>:<表达式>）
        let known_fields: HashSet<&str> = self
            .field_defs
            .iter()
            .map(|def| def.id.as_str())
            .chain(self.default_fields.iter().map(|field| field.id.as_str()))
            .collect();
        for (index, plan) in self.plans.iter().enumerate() {
            let label = format!("第 {} 个方案（{}）", index + 1, plan.name);
            if plan.name.trim().is_empty() {
                return Err(format!("{label} 名称不能为空"));
            }
            for pattern in &plan.domain_patterns {
                regex::Regex::new(pattern)
                    .map_err(|error| format!("{label} 域名正则无效: {error}"))?;
            }
            for field_id in &plan.field_ids {
                if !known_fields.contains(field_id.as_str()) {
                    return Err(format!("{label} 引用了不存在的字段 {field_id}"));
                }
            }
        }
        let custom_count = self.default_fields.iter().filter(|f| !f.builtin).count();
        if custom_count > MAX_DEFAULT_FIELDS {
            return Err(format!("自定义默认字段数量超过上限 {MAX_DEFAULT_FIELDS}"));
        }
        for (index, field) in self.default_fields.iter().enumerate() {
            if field.builtin {
                continue;
            }
            let label = format!("第 {} 个自定义默认字段", index + 1);
            if field.name.trim().is_empty() {
                return Err(format!("{label} 名称不能为空"));
            }
            if field.expression.trim().is_empty() {
                return Err(format!("{label} 表达式不能为空"));
            }
        }
        Ok(())
    }
}

fn ensure_unique_ids<'a>(ids: impl Iterator<Item = &'a str>, label: &str) -> Result<(), String> {
    let mut seen = HashSet::new();
    for id in ids {
        if id.trim().is_empty() {
            return Err(format!("{label} ID 不能为空"));
        }
        if !seen.insert(id) {
            return Err(format!("{label} ID 重复: {id}"));
        }
    }
    Ok(())
}
