//! 环境变量模块 IPC 返回结构：YAML 导入结果与 Go 脚本试算结果。

use serde::Serialize;

use super::ScopedSettingsDto;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentImportOutcomeDto {
    pub imported_args: usize,
    pub skipped_args: usize,
    pub imported_environments: usize,
    pub skipped_environments: usize,
    pub config: ScopedSettingsDto,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentScriptTestDto {
    pub value: String,
    pub stderr: String,
    pub duration_ms: u64,
}
