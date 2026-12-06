//! 内置默认字段：自动解析时的兜底候选，与参考实现保持同一清单。
//! 内置条目随配置保存落盘（`builtin: true`），但保存时由代码常量强制重置。

use super::model::{DefaultField, SessionLocation};

pub const BUILTIN_COUNT: usize = 18;

pub fn builtin_default_fields() -> Vec<DefaultField> {
    const SPECS: [(&str, SessionLocation, &str); BUILTIN_COUNT] = [
        ("token", SessionLocation::Header, "token"),
        ("Authorization", SessionLocation::Header, "Authorization"),
        ("Cookie", SessionLocation::Header, "Cookie"),
        ("X-CSRF-Token", SessionLocation::Header, "X-CSRF-Token"),
        ("X-XSRF-Token", SessionLocation::Header, "X-XSRF-Token"),
        ("X-Access-Token", SessionLocation::Header, "X-Access-Token"),
        ("X-API-Key", SessionLocation::Header, "X-API-Key"),
        ("X-Auth-Token", SessionLocation::Header, "X-Auth-Token"),
        ("Authorization", SessionLocation::BodyJson, "Authorization"),
        ("token", SessionLocation::BodyJson, "token"),
        ("access_token", SessionLocation::BodyJson, "access_token"),
        ("refresh_token", SessionLocation::BodyJson, "refresh_token"),
        ("session", SessionLocation::BodyJson, "session"),
        ("sessionId", SessionLocation::BodyJson, "sessionId"),
        ("session_id", SessionLocation::BodyJson, "session_id"),
        ("jsessionid", SessionLocation::BodyUrlencoded, "jsessionid"),
        ("session_id", SessionLocation::BodyUrlencoded, "session_id"),
        ("token", SessionLocation::BodyUrlencoded, "token"),
    ];
    SPECS
        .iter()
        .enumerate()
        .map(|(index, (name, location, expression))| DefaultField {
            // 稳定 id 供方案引用（方案可把内置默认字段纳入其字段集合）
            id: format!("builtin:{}:{}", location.key(), expression),
            name: (*name).to_string(),
            location: *location,
            expression: (*expression).to_string(),
            builtin: true,
            sort_order: index as i32 + 1,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builtin_fields_match_reference_manifest() {
        let fields = builtin_default_fields();
        assert_eq!(fields.len(), BUILTIN_COUNT);
        assert!(fields.iter().all(|field| field.builtin));
        assert_eq!(fields[0].name, "token");
        assert_eq!(fields[0].location, SessionLocation::Header);
        assert_eq!(fields[0].id, "builtin:header:token");
        assert_eq!(fields[7].name, "X-Auth-Token");
        assert_eq!(fields[8].name, "Authorization");
        assert_eq!(fields[8].location, SessionLocation::BodyJson);
        assert_eq!(fields[8].id, "builtin:bodyJson:Authorization");
        assert_eq!(fields[15].name, "jsessionid");
        assert_eq!(fields[15].location, SessionLocation::BodyUrlencoded);
        assert_eq!(fields[17].sort_order, 18);
    }

    #[test]
    fn builtin_field_ids_are_unique_and_stable() {
        let fields = builtin_default_fields();
        let ids: std::collections::HashSet<&str> =
            fields.iter().map(|field| field.id.as_str()).collect();
        assert_eq!(ids.len(), BUILTIN_COUNT);
        // 重置前后 id 稳定（重复生成一致）
        assert_eq!(fields, builtin_default_fields());
    }
}
