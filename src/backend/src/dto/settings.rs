//! 设置相关 IPC 返回结构：双作用域读取、设置包导入导出结果。

use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScopedSettingsDto {
    /// 用户级文件内容；缺失或非法时为 null。
    pub user: Option<Value>,
    /// 工程级覆盖内容；无覆盖或非法时为 null。
    pub project: Option<Value>,
    /// 运行时有效值：工程级 ?? 用户级 ?? 默认。
    pub effective: Value,
    /// 该类配置的内置默认值（两级都没有文件时的有效值）。
    pub defaults: Value,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsExportResultDto {
    pub path: String,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsImportResultDto {
    pub applied: Vec<String>,
    pub warnings: Vec<String>,
}
