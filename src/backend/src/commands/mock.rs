use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::Path;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::mock::{MockConfig, MockTestRequest, MAX_SCRIPT_BYTES};
use crate::state::AppState;

const MAX_TEST_BODY_BYTES: usize = 32 * 1024 * 1024;

#[tauri::command]
pub fn get_mock_config(state: State<'_, AppState>) -> Result<MockConfig, String> {
    Ok((*state.mock.config()).clone())
}

#[tauri::command]
pub fn save_mock_config(
    state: State<'_, AppState>,
    config: MockConfig,
) -> Result<MockConfig, String> {
    let saved = state
        .mock
        .save(config)
        .map_err(|error| format!("保存 Mock 配置失败: {error}"))?;
    Ok((*saved).clone())
}

#[tauri::command]
pub fn load_mock_script_file(path: String) -> Result<String, String> {
    let path = Path::new(&path);
    let metadata = fs::metadata(path)
        .map_err(|error| format!("读取 Mock 脚本文件失败 {}: {error}", path.display()))?;
    if metadata.len() > MAX_SCRIPT_BYTES as u64 {
        return Err(format!(
            "Mock 脚本文件 {} 超过 {} KiB 上限",
            path.display(),
            MAX_SCRIPT_BYTES / 1024
        ));
    }
    fs::read_to_string(path)
        .map_err(|error| format!("读取 Mock 脚本文件失败 {}: {error}", path.display()))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MockScriptTestInput {
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub headers: HashMap<String, String>,
    #[serde(default)]
    pub body_base64: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MockScriptTestOutput {
    pub status: u16,
    pub headers: BTreeMap<String, String>,
    pub body_base64: String,
    pub duration_ms: u64,
    pub stderr: String,
}

#[tauri::command]
pub async fn test_mock_script(
    state: State<'_, AppState>,
    source: String,
    request: MockScriptTestInput,
) -> Result<MockScriptTestOutput, String> {
    if source.len() > MAX_SCRIPT_BYTES {
        return Err(format!(
            "Mock 脚本超过 {} KiB 上限",
            MAX_SCRIPT_BYTES / 1024
        ));
    }
    let body = STANDARD
        .decode(&request.body_base64)
        .map_err(|error| format!("请求正文 Base64 无效: {error}"))?;
    if body.len() > MAX_TEST_BODY_BYTES {
        return Err(format!(
            "请求正文超过 {} MiB 上限",
            MAX_TEST_BODY_BYTES / (1024 * 1024)
        ));
    }
    let input = MockTestRequest {
        method: request.method,
        url: request.url,
        headers: request.headers,
        body,
    };
    let result = state.mock.test_script(&source, &input).await?;
    Ok(MockScriptTestOutput {
        status: result.status,
        headers: result.headers,
        body_base64: STANDARD.encode(&result.body),
        duration_ms: result.duration_ms,
        stderr: result.stderr,
    })
}
