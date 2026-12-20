//! 流水线 YAML 导入导出：单图（自动打包引用的 Go 脚本）与整份配置；
//! 导入只产出合并后的草稿配置，由前端点「保存」才落盘。

use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use super::model::{
    param_str, GoScriptDef, Graph, HookPoint, ManualActivationMode, NodeKind, PipelineConfig,
    PIPELINE_CONFIG_VERSION,
};

pub const GRAPH_FORMAT: &str = "dingdong-pipeline-graph";
pub const CONFIG_FORMAT: &str = "dingdong-pipeline-config";

const GRAPH_HEADER: &str = "# 叮咚流水线单图导出（可能包含明文密钥，分享前请脱敏）\n";
const CONFIG_HEADER: &str = "# 叮咚流水线配置导出（可能包含明文密钥，分享前请脱敏）\n";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GraphEnvelope {
    #[serde(default)]
    format: String,
    #[serde(default)]
    version: u32,
    graph: Graph,
    #[serde(default)]
    scripts: Vec<GoScriptDef>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigEnvelope<'a> {
    format: &'static str,
    #[serde(flatten)]
    config: &'a PipelineConfig,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportOutcome {
    /// 来源类型：`graph`（单图）或 `config`（整份配置）。
    pub kind: String,
    pub config: PipelineConfig,
    pub imported_graphs: usize,
    pub skipped_graphs: usize,
    pub imported_scripts: usize,
    pub skipped_scripts: usize,
    /// 钩子启用互斥自动停用的图数量（同钩子已有启用图被导入图顶替等）。
    pub disabled_graphs: usize,
}

/// 导出单图：附带被 Go 脚本节点引用的脚本定义。
pub fn export_graph_yaml(config: &PipelineConfig, graph_id: &str) -> Result<String, String> {
    let graph = config
        .graphs
        .iter()
        .find(|graph| graph.id == graph_id)
        .cloned()
        .ok_or_else(|| format!("未找到图 {graph_id}"))?;
    let mut scripts = Vec::new();
    let mut seen = HashSet::new();
    for node in &graph.nodes {
        if node.kind != NodeKind::GoScript {
            continue;
        }
        let script_id = param_str(&node.params, "scriptId");
        if !seen.insert(script_id.clone()) {
            continue;
        }
        if let Some(script) = config.scripts.iter().find(|script| script.id == script_id) {
            scripts.push(script.clone());
        }
    }
    let envelope = GraphEnvelope {
        format: GRAPH_FORMAT.to_string(),
        version: PIPELINE_CONFIG_VERSION,
        graph,
        scripts,
    };
    let body =
        serde_yaml::to_string(&envelope).map_err(|error| format!("序列化 YAML 失败: {error}"))?;
    Ok(format!("{GRAPH_HEADER}{body}"))
}

/// 导出整份配置（图 + 脚本 + 启用状态），结构可与 pipeline.yaml 互认。
pub fn export_config_yaml(config: &PipelineConfig) -> Result<String, String> {
    let envelope = ConfigEnvelope {
        format: CONFIG_FORMAT,
        config,
    };
    let body =
        serde_yaml::to_string(&envelope).map_err(|error| format!("序列化 YAML 失败: {error}"))?;
    Ok(format!("{CONFIG_HEADER}{body}"))
}

/// 导入 YAML：自动识别单图/整份；`mode` 仅整份配置生效（`replace` 覆盖草稿 / `merge` 合并）。
pub fn import_yaml(
    yaml: &str,
    current: &PipelineConfig,
    mode: &str,
) -> Result<ImportOutcome, String> {
    let value: serde_yaml::Value =
        serde_yaml::from_str(yaml).map_err(|error| format!("解析 YAML 失败: {error}"))?;
    let format = value
        .get("format")
        .and_then(serde_yaml::Value::as_str)
        .unwrap_or_default()
        .to_string();
    let has_graph = value.get("graph").is_some();
    let has_graphs = value.get("graphs").is_some();
    if format == GRAPH_FORMAT || (format.is_empty() && has_graph && !has_graphs) {
        return import_graph_value(value, current);
    }
    if format == CONFIG_FORMAT || format.is_empty() {
        if !has_graphs {
            return Err("无法识别的流水线 YAML：缺少 graph 或 graphs 字段".to_string());
        }
        return import_config_value(value, current, mode);
    }
    Err(format!("不支持的流水线 YAML 格式: {format}"))
}

fn check_version(version: u64) -> Result<(), String> {
    if version > u64::from(PIPELINE_CONFIG_VERSION) {
        return Err(format!(
            "流水线配置版本 {version} 高于支持的 {PIPELINE_CONFIG_VERSION}"
        ));
    }
    Ok(())
}

fn import_graph_value(
    value: serde_yaml::Value,
    current: &PipelineConfig,
) -> Result<ImportOutcome, String> {
    let envelope: GraphEnvelope =
        serde_yaml::from_value(value).map_err(|error| format!("解析单图 YAML 失败: {error}"))?;
    check_version(u64::from(envelope.version))?;
    let mut single = PipelineConfig {
        enabled: true,
        graphs: vec![envelope.graph],
        scripts: envelope.scripts,
        ..Default::default()
    };
    single.normalize();
    merge_config(single, current, "graph")
}

fn import_config_value(
    mut value: serde_yaml::Value,
    current: &PipelineConfig,
    mode: &str,
) -> Result<ImportOutcome, String> {
    if let serde_yaml::Value::Mapping(map) = &mut value {
        map.remove(serde_yaml::Value::String("format".to_string()));
    }
    let version = value
        .get("version")
        .and_then(serde_yaml::Value::as_u64)
        .unwrap_or(0);
    check_version(version)?;
    let mut imported: PipelineConfig =
        serde_yaml::from_value(value).map_err(|error| format!("解析流水线配置失败: {error}"))?;
    imported.normalize();
    // 钩子启用互斥：单份 YAML 内同钩子多张启用图保留第一张，其余停用并计数。
    let disabled_graphs = imported.enforce_single_enabled_per_hook().len();
    imported
        .validate()
        .map_err(|error| format!("导入配置校验失败: {error}"))?;
    if mode == "replace" {
        return Ok(ImportOutcome {
            kind: "config".to_string(),
            imported_graphs: imported.graphs.len(),
            skipped_graphs: 0,
            imported_scripts: imported.scripts.len(),
            skipped_scripts: 0,
            disabled_graphs,
            config: imported,
        });
    }
    merge_config(imported, current, "config")
}

fn merge_config(
    imported: PipelineConfig,
    current: &PipelineConfig,
    kind: &str,
) -> Result<ImportOutcome, String> {
    let mut merged = current.clone();
    merged.normalize();
    let mut imported_scripts = 0;
    let mut skipped_scripts = 0;
    let mut script_remap: HashMap<String, String> = HashMap::new();
    for script in &imported.scripts {
        match merged.scripts.iter().find(|item| item.id == script.id) {
            Some(existing) if same_script_content(existing, script) => {
                skipped_scripts += 1;
                script_remap.insert(script.id.clone(), existing.id.clone());
            }
            Some(_) => {
                let new_id = uuid::Uuid::new_v4().to_string();
                let mut copy = script.clone();
                copy.id = new_id.clone();
                merged.scripts.push(copy);
                script_remap.insert(script.id.clone(), new_id);
                imported_scripts += 1;
            }
            None => {
                merged.scripts.push(script.clone());
                script_remap.insert(script.id.clone(), script.id.clone());
                imported_scripts += 1;
            }
        }
    }
    let mut imported_graphs = 0;
    let mut skipped_graphs = 0;
    let mut imported_ids = HashSet::new();
    for graph in &imported.graphs {
        let mut graph = graph.clone();
        for node in &mut graph.nodes {
            if node.kind != NodeKind::GoScript {
                continue;
            }
            let script_id = param_str(&node.params, "scriptId");
            if let Some(new_id) = script_remap.get(&script_id) {
                node.params.insert(
                    "scriptId".to_string(),
                    serde_json::Value::String(new_id.clone()),
                );
            }
        }
        match merged.graphs.iter().find(|item| item.id == graph.id) {
            Some(existing) if same_graph_content(existing, &graph) => {
                skipped_graphs += 1;
            }
            Some(_) => {
                graph.id = uuid::Uuid::new_v4().to_string();
                imported_ids.insert(graph.id.clone());
                merged.graphs.push(graph);
                imported_graphs += 1;
            }
            None => {
                imported_ids.insert(graph.id.clone());
                merged.graphs.push(graph);
                imported_graphs += 1;
            }
        }
    }
    // 钩子启用互斥：导入的启用图顶替同钩子既有启用图；再按配置顺序去重兜底。
    // 手动执行图默认不互斥；当前配置为互斥激活时同样顶替既有启用手动图。
    let manual_exclusive = merged.manual_activation == ManualActivationMode::Exclusive;
    let imported_enabled_hooks: HashSet<HookPoint> = merged
        .graphs
        .iter()
        .filter(|graph| {
            graph.enabled
                && (graph.hook.exclusive() || (manual_exclusive && graph.hook == HookPoint::Manual))
                && imported_ids.contains(graph.id.as_str())
        })
        .map(|graph| graph.hook)
        .collect();
    let mut disabled_graphs = 0;
    for graph in &mut merged.graphs {
        if graph.enabled
            && !imported_ids.contains(graph.id.as_str())
            && imported_enabled_hooks.contains(&graph.hook)
        {
            graph.enabled = false;
            disabled_graphs += 1;
        }
    }
    disabled_graphs += merged.enforce_single_enabled_per_hook().len();
    merged.normalize();
    merged
        .validate()
        .map_err(|error| format!("合并后的配置校验失败: {error}"))?;
    Ok(ImportOutcome {
        kind: kind.to_string(),
        config: merged,
        imported_graphs,
        skipped_graphs,
        imported_scripts,
        skipped_scripts,
        disabled_graphs,
    })
}

fn same_script_content(first: &GoScriptDef, second: &GoScriptDef) -> bool {
    first.name == second.name
        && first.source == second.source
        && first.files == second.files
        && first.description == second.description
}

fn same_graph_content(first: &Graph, second: &Graph) -> bool {
    first == second
}

#[cfg(test)]
#[path = "transfer_tests.rs"]
mod tests;
