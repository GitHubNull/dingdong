//! 内置脚本模板（移植自 TurboHammer `scripts/`，MIT）。
//! 模板名与展示文案保持原样；import "hammer/hammer" 由宿主编译管线解析。

/// (id, 名称, 源码) 三元组。
pub struct HammerTemplate {
    pub id: &'static str,
    pub name: &'static str,
    pub source: &'static str,
}

const TEMPLATES: &[HammerTemplate] = &[
    template(
        "race_coupon",
        "优惠券并发使用检测",
        include_str!("templates/race_coupon.go"),
    ),
    template(
        "race_order",
        "秒杀/抢购并发下单检测",
        include_str!("templates/race_order.go"),
    ),
    template(
        "race_upload",
        "文件并发上传竞态检测",
        include_str!("templates/race_upload.go"),
    ),
    template(
        "race_register",
        "账号并发注册检测",
        include_str!("templates/race_register.go"),
    ),
    template(
        "idempotency_test",
        "接口幂等性并发检测",
        include_str!("templates/idempotency_test.go"),
    ),
    template(
        "session_race",
        "会话/Token并发刷新检测",
        include_str!("templates/session_race.go"),
    ),
    template(
        "rate_limit_test",
        "限流策略并发验证",
        include_str!("templates/rate_limit_test.go"),
    ),
    template(
        "data_race",
        "数据一致性并发检测",
        include_str!("templates/data_race.go"),
    ),
    template(
        "transfer_race",
        "转账/余额并发操作检测",
        include_str!("templates/transfer_race.go"),
    ),
    template(
        "workflow_race",
        "工作流审批状态并发检测",
        include_str!("templates/workflow_race.go"),
    ),
    template(
        "race_vps_reinstall",
        "VPS重装并发竞态检测",
        include_str!("templates/race_vps_reinstall.go"),
    ),
];

const fn template(id: &'static str, name: &'static str, source: &'static str) -> HammerTemplate {
    HammerTemplate { id, name, source }
}

pub fn list_templates() -> &'static [HammerTemplate] {
    TEMPLATES
}

#[cfg(test)]
mod tests {
    use super::list_templates;

    #[test]
    fn templates_have_unique_ids_and_attack_entry() {
        let templates = list_templates();
        assert_eq!(templates.len(), 11);
        let mut ids: Vec<&str> = templates.iter().map(|item| item.id).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), 11, "template ids must be unique");
        for item in templates {
            assert!(
                item.source.contains("func Attack()"),
                "{} missing Attack()",
                item.id
            );
            assert!(
                item.source.contains("\"hammer/hammer\""),
                "{} missing hammer import",
                item.id
            );
            assert!(!item.name.is_empty());
        }
    }
}
