use std::path::PathBuf;

use tauri::State;

use crate::proxy_auto::{ProxyAutoConfig, TestRuleInput, TestRuleOutput};
use crate::state::AppState;
use crate::utils::config_io::{read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES};

#[tauri::command]
pub fn get_proxy_auto_config(state: State<'_, AppState>) -> ProxyAutoConfig {
    state.proxy_auto.config()
}

#[tauri::command]
pub fn set_proxy_auto_config(
    state: State<'_, AppState>,
    config: ProxyAutoConfig,
) -> Result<ProxyAutoConfig, String> {
    state.proxy_auto.replace(config)
}

#[tauri::command]
pub fn proxy_auto_test_rule(input: TestRuleInput) -> Result<TestRuleOutput, String> {
    Ok(crate::proxy_auto::run_test(input))
}

#[tauri::command]
pub fn proxy_auto_load_file(path: String) -> Result<ProxyAutoConfig, String> {
    let path = PathBuf::from(path);
    let mut config = read_yaml_file::<ProxyAutoConfig>(&path, MAX_CONFIG_BYTES)
        .map_err(|error| format!("读取代理自动化配置失败: {error}"))?
        .ok_or_else(|| "代理自动化配置文件为空".to_string())?;
    config.ensure_ids();
    config
        .validate()
        .map_err(|error| format!("代理自动化配置无效: {error}"))?;
    Ok(config)
}

#[tauri::command]
pub fn proxy_auto_save_file(path: String, config: ProxyAutoConfig) -> Result<(), String> {
    let path = PathBuf::from(path);
    write_yaml_atomic(&path, &config).map_err(|error| format!("导出代理自动化配置失败: {error}"))
}
