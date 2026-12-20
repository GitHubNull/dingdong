//! 手动执行方法（从 service.rs 拆出控制文件行数）：保存配置 manual 图的严格执行入口。

use super::*;

/// 手动执行一张保存配置中的 manual 图的结果（引擎结果 + 图元数据）。
#[derive(Debug)]
pub struct ManualRunOutcome {
    pub graph_id: String,
    pub graph_name: String,
    pub result: GraphRunResult,
}

impl PipelineService {
    /// 手动执行保存配置中的一张 manual 图：要求 hook=manual && enabled && 方向匹配，
    /// 不看全局 `config.enabled`；以 `TraceMode::None` 执行（不发调试/轨迹事件、不产出 steps）。
    /// 图校验与脚本都来自调用方传入的同一份配置快照，避免热替换造成不一致。
    /// 节点失败时引擎保持报文原样并返回 `ok=false` 的结果；`applied=false` 表示未改动。
    pub async fn run_manual_graph(
        &self,
        config: &PipelineConfig,
        graph_id: &str,
        side: Direction,
        message: &mut HookMessage,
    ) -> Result<ManualRunOutcome, String> {
        let graph = config
            .graphs
            .iter()
            .find(|graph| graph.id == graph_id)
            .ok_or_else(|| "所选流水线图不存在或已被删除".to_string())?;
        if graph.hook != HookPoint::Manual {
            return Err(format!("图「{}」不是手动执行图", graph.name));
        }
        if !graph.enabled {
            return Err(format!("手动执行图「{}」已停用", graph.name));
        }
        if !graph.direction.matches(side) {
            return Err(format!("手动执行图「{}」方向不匹配", graph.name));
        }
        let graph = graph.clone();
        let scripts = config.scripts.clone();
        let mut ctx = ExecContext::new();
        let result =
            engine::run_graph_with_mode(&graph, &scripts, &self.cache_dir, message, &mut ctx, None)
                .await;
        Ok(ManualRunOutcome {
            graph_id: graph.id,
            graph_name: graph.name,
            result,
        })
    }
}
