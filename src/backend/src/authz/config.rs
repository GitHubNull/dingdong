//! 权限测试配置模型：全局配置（单行表）与测试信息配置。
//! 重放参数对标 repeaterManger ReplayConfig；与参考不同，并发与实时模式真实生效。

use serde::{Deserialize, Serialize};

/// 权限测试全局配置（authz_config 单行表）。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzConfig {
    /// 兜底相似度阈值（0.0~1.0）
    pub threshold: f64,
    /// 实时模式：逐组合入库并推送进度；批量模式：结果缓冲到运行结束统一入库
    pub realtime_mode: bool,
    /// 单请求超时（秒，1~120）
    pub request_timeout_secs: i64,
    /// 组合级最大并发（1~10）
    pub max_concurrent: i64,
    /// 失败重试次数（0~5），总尝试 = 1 + retry_count
    pub retry_count: i64,
    /// 重试间隔（毫秒，100~10000）
    pub retry_delay_ms: i64,
    /// 组合间重放间隔（毫秒，0~30000），首个组合不等待
    pub replay_delay_ms: i64,
    /// 自动化测试总开关：代理响应落库后对 Scope 内请求自动建目标并运行
    pub auto_test_enabled: bool,
    /// Scope 判定叠加叮咚目标域（对标参考的「使用 Burp Scope」）
    pub use_target_scope: bool,
}

impl Default for AuthzConfig {
    fn default() -> Self {
        Self {
            threshold: 0.7,
            realtime_mode: true,
            request_timeout_secs: 30,
            max_concurrent: 1,
            retry_count: 0,
            retry_delay_ms: 1000,
            replay_delay_ms: 0,
            auto_test_enabled: false,
            use_target_scope: false,
        }
    }
}

impl AuthzConfig {
    /// 整份校验（保存前置）。
    pub fn validate(&self) -> Result<(), String> {
        if !(0.0..=1.0).contains(&self.threshold) {
            return Err("相似度阈值必须在 0.0~1.0 之间".to_string());
        }
        if !(1..=120).contains(&self.request_timeout_secs) {
            return Err("请求超时必须在 1~120 秒之间".to_string());
        }
        if !(1..=10).contains(&self.max_concurrent) {
            return Err("并发线程数必须在 1~10 之间".to_string());
        }
        if !(0..=5).contains(&self.retry_count) {
            return Err("失败重试次数必须在 0~5 之间".to_string());
        }
        if !(100..=10000).contains(&self.retry_delay_ms) {
            return Err("重试间隔必须在 100~10000 毫秒之间".to_string());
        }
        if !(0..=30000).contains(&self.replay_delay_ms) {
            return Err("重放间隔延迟必须在 0~30000 毫秒之间".to_string());
        }
        Ok(())
    }
}

/// 测试信息配置（authz_test_info 单行表）：报告头部元信息。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzTestInfo {
    #[serde(default)]
    pub target_name: String,
    #[serde(default)]
    pub target_entry: String,
    /// 时间段文本，如 "2026-12-05 10:00 ~ 2026-12-05 18:00"
    #[serde(default)]
    pub time_range: String,
    #[serde(default)]
    pub tester: String,
    #[serde(default)]
    pub report_title: String,
    #[serde(default = "default_true")]
    pub use_default_title: bool,
    #[serde(default)]
    pub report_subtitle: String,
    /// 测试目标截图文件路径列表（报告导出时读取并 base64 内嵌）
    #[serde(default)]
    pub screenshots: Vec<String>,
}

fn default_true() -> bool {
    true
}

impl Default for AuthzTestInfo {
    fn default() -> Self {
        Self {
            target_name: String::new(),
            target_entry: String::new(),
            time_range: String::new(),
            tester: String::new(),
            report_title: String::new(),
            use_default_title: true,
            report_subtitle: String::new(),
            screenshots: Vec::new(),
        }
    }
}

impl AuthzTestInfo {
    /// 报告标题：use_default_title 或留空时用默认标题。
    pub fn effective_title(&self) -> &str {
        if self.use_default_title || self.report_title.trim().is_empty() {
            "越权测试报告"
        } else {
            self.report_title.trim()
        }
    }
}
