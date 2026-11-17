//! 引擎配置提取：脚本内 hammer.SetConcurrency/SetPipeline/SetTimeout/SetBlast/SetBlastDelay
//! 声明在 Attack 内部，引擎需在脚本运行前完成预连接，故像原版 bridge 一样从源码正则提取。

use std::time::Duration;

use regex::Regex;

use super::engine::EngineConfig;

pub const MAX_CONCURRENCY: usize = 200;
pub const MAX_PIPELINE: usize = 100;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExtractedConfig {
    pub concurrency: usize,
    pub pipeline: usize,
    pub timeout_ms: u64,
    pub blast: bool,
    pub blast_delay_ms: u64,
}

impl Default for ExtractedConfig {
    fn default() -> Self {
        Self {
            concurrency: 10,
            pipeline: 1,
            timeout_ms: 30_000,
            blast: false,
            blast_delay_ms: 0,
        }
    }
}

fn capture_int(source: &str, pattern: &str) -> Option<u64> {
    Regex::new(pattern)
        .ok()?
        .captures(source)
        .and_then(|captures| captures.get(1))
        .and_then(|value| value.as_str().parse::<u64>().ok())
}

/// 提取脚本声明的引擎配置（取首次出现，对标 bridge.extractScriptConfig）。
pub fn extract_config(script_source: &str) -> ExtractedConfig {
    let mut config = ExtractedConfig::default();
    if let Some(value) = capture_int(script_source, r"SetConcurrency\(\s*(\d+)") {
        config.concurrency = value as usize;
    }
    if let Some(value) = capture_int(script_source, r"SetPipeline\(\s*(\d+)") {
        config.pipeline = value as usize;
    }
    if let Some(value) = capture_int(script_source, r"SetTimeout\(\s*(\d+)") {
        config.timeout_ms = value;
    }
    if let Some(value) = capture_int(script_source, r"SetBlastDelay\(\s*(\d+)") {
        config.blast_delay_ms = value;
    }
    if let Ok(regex) = Regex::new(r"SetBlast\(\s*(true|false)") {
        if let Some(captures) = regex.captures(script_source) {
            config.blast = captures
                .get(1)
                .map(|value| value.as_str() == "true")
                .unwrap_or(false);
        }
    }
    config
}

impl ExtractedConfig {
    pub fn validate(&self) -> Result<(), String> {
        if self.concurrency == 0 || self.concurrency > MAX_CONCURRENCY {
            return Err(format!(
                "并发数需在 1..={MAX_CONCURRENCY} 之间（脚本 SetConcurrency 声明为 {}）",
                self.concurrency
            ));
        }
        if self.pipeline == 0 || self.pipeline > MAX_PIPELINE {
            return Err(format!(
                "管道深度需在 1..={MAX_PIPELINE} 之间（脚本 SetPipeline 声明为 {}）",
                self.pipeline
            ));
        }
        if self.timeout_ms == 0 || self.timeout_ms > 600_000 {
            return Err(format!(
                "请求超时需在 1..=600000 毫秒之间（脚本 SetTimeout 声明为 {}）",
                self.timeout_ms
            ));
        }
        Ok(())
    }

    pub fn to_engine_config(&self, use_tls: bool, port: Option<u16>) -> EngineConfig {
        EngineConfig {
            concurrency: self.concurrency,
            pipeline: self.pipeline,
            timeout: Duration::from_millis(self.timeout_ms),
            use_tls,
            port,
            blast: self.blast,
            blast_delay: Duration::from_millis(self.blast_delay_ms),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{extract_config, ExtractedConfig, MAX_CONCURRENCY};

    #[test]
    fn extracts_declared_config_with_defaults() {
        let script = r#"
func Attack() {
	hammer.SetConcurrency(50)
	hammer.SetPipeline(4)
	hammer.SetTimeout(8000)
	hammer.SetBlast(true)
	hammer.SetBlastDelay(25)
}
"#;
        let config = extract_config(script);
        assert_eq!(
            config,
            ExtractedConfig {
                concurrency: 50,
                pipeline: 4,
                timeout_ms: 8000,
                blast: true,
                blast_delay_ms: 25,
            }
        );
    }

    #[test]
    fn falls_back_to_defaults_when_undeclared() {
        let config = extract_config("func Attack() {}");
        assert_eq!(config, ExtractedConfig::default());
        assert!(!config.blast);
    }

    #[test]
    fn validates_limits() {
        let mut config = ExtractedConfig::default();
        assert!(config.validate().is_ok());
        config.concurrency = MAX_CONCURRENCY + 1;
        assert!(config.validate().is_err());
        config.concurrency = 10;
        config.timeout_ms = 0;
        assert!(config.validate().is_err());
    }
}
