//! 节点执行器：各类节点的参数解析与执行（engine 的拓扑/图编排之外的部分）。

use std::path::Path;

use super::context::ExecContext;
use super::engine_types::{NodeResult, Packet};
use super::model::{GoScriptDef, HookPoint, Node, NodeKind};
use super::ports::HookMessage;

/// 执行一个已激活节点：按输入包类型分发 Main（共享工作副本）或 Seq（帧流）。
/// 旧 11 节点仅支持 Main；Seq 到达不支持的节点报错 → 图级 fail-open。
pub(super) async fn execute_activated(
    node: &Node,
    hook: HookPoint,
    scripts: &[GoScriptDef],
    cache_dir: &Path,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    packets: Vec<Packet>,
) -> Result<NodeResult, String> {
    match merge_packets(packets)? {
        MergedInput::Main(frames) => {
            let mut result = super::engine_nodes_core::execute_node_main(
                node, hook, scripts, cache_dir, message, ctx,
            )
            .await?;
            result.frames_in = frames.max(1);
            Ok(result)
        }
        MergedInput::Seq(batch) => execute_node_seq(node, batch, message, ctx, cache_dir).await,
    }
}

/// Seq 输入分发：仅支持序列语义的节点可达，其余报错 → 图级 fail-open。
/// `message` 为共享工作副本，join/batch(collapseToArray) 折叠回 Main 时写回。
async fn execute_node_seq(
    node: &Node,
    mut batch: super::engine_types::SeqBatch,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    cache_dir: &Path,
) -> Result<NodeResult, String> {
    match node.kind {
        NodeKind::Switch => super::nodes_switch::switch_seq(node, &mut batch, ctx),
        NodeKind::Filter => super::nodes_switch::filter_seq(node, &mut batch, ctx),
        NodeKind::Change => super::nodes_flow::change_seq(node, &mut batch, ctx),
        NodeKind::Range => super::nodes_range::range_seq(node, &mut batch, ctx),
        NodeKind::TextTemplate => super::nodes_range::text_template_seq(node, &mut batch, ctx),
        NodeKind::Delay => super::nodes_timing::delay_seq(node, &mut batch, ctx).await,
        NodeKind::Trigger => super::nodes_timing::trigger_seq(node, &mut batch, ctx).await,
        NodeKind::TimeRange => super::nodes_timing::time_range_seq(node, &mut batch, ctx),
        NodeKind::Function => {
            super::nodes_function::function_seq(node, cache_dir, &mut batch, ctx).await
        }
        NodeKind::Exec => super::nodes_exec::exec_seq(node, &mut batch, ctx).await,
        NodeKind::HttpIn => super::nodes_net::http_in_seq(node, &mut batch, ctx),
        NodeKind::HttpResponse => super::nodes_net::http_response_seq(node, &mut batch, ctx),
        NodeKind::HttpRequest => {
            super::nodes_http_req::http_request_seq(node, &mut batch, ctx).await
        }
        NodeKind::FileWrite => super::nodes_storage::file_write_seq(node, &mut batch, ctx).await,
        NodeKind::FileRead => super::nodes_storage::file_read_seq(node, &mut batch, ctx).await,
        NodeKind::Split => super::nodes_seq::split_seq(node, &mut batch, ctx),
        NodeKind::Join => super::nodes_seq::join_seq(node, &mut batch, message, ctx),
        NodeKind::Sort => super::nodes_seq_order::sort_seq(node, &mut batch, ctx),
        NodeKind::Batch => super::nodes_seq_order::batch_seq(node, &mut batch, message, ctx),
        NodeKind::Json => super::parse_json::json_seq(node, &mut batch, ctx),
        NodeKind::Xml => super::parse_xml::xml_seq(node, &mut batch, ctx),
        NodeKind::Yaml => super::parse_yaml::yaml_seq(node, &mut batch, ctx),
        NodeKind::Csv => super::parse_csv::csv_seq(node, &mut batch, ctx),
        NodeKind::Html => super::parse_html::html_seq(node, &mut batch, ctx),
        // 钩子输出是图的终点锚点：到达的残余序列就地丢弃（同图尾无人归并语义），不报错。
        NodeKind::HookOut => {
            let frames_in = batch.frames();
            Ok(NodeResult::silent(frames_in, frames_in))
        }
        other => Err(format!("节点「{}」不支持序列输入", other.label())),
    }
}

/// 多入边汇合：Main 合并为 1 个；Seq 按入边声明顺序拼接；混合类型报错。
pub(super) enum MergedInput {
    /// 合并后的 Main 令牌与到达的 Main 包数。
    Main(usize),
    Seq(super::engine_types::SeqBatch),
}

pub(super) fn merge_packets(packets: Vec<Packet>) -> Result<MergedInput, String> {
    let mut seq: Option<super::engine_types::SeqBatch> = None;
    let mut main_count = 0usize;
    for packet in packets {
        match packet {
            Packet::Main => {
                if seq.is_some() {
                    return Err("Main 与序列不能同时到达同一节点".to_string());
                }
                main_count += 1;
            }
            Packet::Seq(batch) => {
                if main_count > 0 {
                    return Err("Main 与序列不能同时到达同一节点".to_string());
                }
                seq.get_or_insert_with(Default::default)
                    .items
                    .extend(batch.items);
            }
        }
    }
    match seq {
        Some(batch) => {
            batch.check_limits()?;
            Ok(MergedInput::Seq(batch))
        }
        None => Ok(MergedInput::Main(main_count)),
    }
}
