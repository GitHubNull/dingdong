//! 网络配置保存编排核心：dry-run → 代理运行中试启（失败回滚）→ 落盘（失败回滚）
//! → 刷新运行时、重建重放客户端、广播 configChanged。不依赖 AppHandle，供命令与设置包导入复用。

use std::sync::Arc;

use crate::dto::NetworkSaveResultDto;
use crate::events;
use crate::network::runtime::section_needs_restart;
use crate::network::settings::NetworkSettings;
use crate::network::state::NetworkState;
use crate::proxy::ProxyManager;
use crate::replay::ReplayService;

/// 保存编排：dry-run 构建运行时 → 影响连接器且代理运行中则试启（失败回滚旧运行时并重启）
/// → 落盘（失败同样回滚）→ 刷新运行时、重建重放客户端、广播 configChanged。
#[allow(clippy::too_many_arguments)]
pub async fn apply_network_save<F, E>(
    network: &NetworkState,
    proxy: &ProxyManager,
    replay: &ReplayService,
    section: &'static str,
    previous: NetworkSettings,
    candidate: NetworkSettings,
    persist: F,
    emit_event: E,
) -> Result<NetworkSaveResultDto, String>
where
    F: FnOnce() -> Result<NetworkSettings, String>,
    E: Fn(&'static str, serde_json::Value),
{
    let candidate_runtime = network.build_runtime(&candidate)?;
    let affected = section_needs_restart(section, &previous, &candidate);
    let previous_runtime = network.snapshot();
    let running = proxy.is_running().await;
    let mut restarted = false;

    if affected && running {
        network.set_runtime(Arc::clone(&candidate_runtime));
        if let Err(error) = proxy.apply_network_restart().await {
            network.set_runtime(Arc::clone(&previous_runtime));
            return Err(match proxy.apply_network_restart().await {
                Ok(()) => format!("新网络配置启动失败，已恢复原监听: {error}"),
                Err(rollback_error) => format!(
                    "新网络配置启动失败且原监听恢复失败: {error}; 回滚错误: {rollback_error}"
                ),
            });
        }
        restarted = true;
    }

    let saved = match persist() {
        Ok(saved) => saved,
        Err(error) => {
            if restarted {
                network.set_runtime(Arc::clone(&previous_runtime));
                if let Err(rollback_error) = proxy.apply_network_restart().await {
                    return Err(format!(
                        "保存网络配置失败且原监听恢复失败: {error}; 回滚错误: {rollback_error}"
                    ));
                }
                return Err(format!("保存网络配置失败，已恢复原监听: {error}"));
            }
            return Err(format!("保存网络配置失败: {error}"));
        }
    };

    network.refresh_runtime()?;
    replay
        .rebuild_client()
        .map_err(|error| format!("网络配置已保存，但重放客户端重建失败: {error}"))?;
    let payload = serde_json::json!({ "section": section, "restarted": restarted });
    emit_event(events::NETWORK_CONFIG_CHANGED, payload);
    Ok(NetworkSaveResultDto {
        config: saved,
        restarted,
    })
}
