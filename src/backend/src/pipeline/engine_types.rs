//! 引擎激活模型：Main/Seq 双平面数据包、节点执行结果与边激活轨迹。

use std::collections::BTreeMap;

use super::ports::HookMessage;

/// 序列帧数上限（单次执行产出）。
#[allow(dead_code)] // W2+ trigger/exec/function 节点使用
pub const MAX_FRAMES_PER_EXEC: usize = 64;
/// Seq 批次帧数上限。
pub const MAX_SEQ_ITEMS: usize = 1000;
/// Seq 批次总字节上限。
pub const MAX_SEQ_TOTAL_BYTES: usize = 8 * 1024 * 1024;

/// 序列帧：只读报文快照 + 该帧的变量视图；只有 join/batch(collapseToArray) 能折叠回 Main。
#[derive(Debug, Clone)]
pub struct SeqItem {
    pub message: HookMessage,
    /// 帧级变量视图（W4 join 归并时按序并集）。
    #[allow(dead_code)]
    pub vars: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Default)]
pub struct SeqBatch {
    pub items: Vec<SeqItem>,
}

impl SeqBatch {
    pub fn frames(&self) -> usize {
        self.items.len()
    }

    pub fn total_bytes(&self) -> usize {
        self.items.iter().map(|item| item.message.body.len()).sum()
    }

    /// 限额校验：帧数与总字节任一超限报错。
    pub fn check_limits(&self) -> Result<(), String> {
        if self.items.len() > MAX_SEQ_ITEMS {
            return Err(format!("序列帧数超过上限 {MAX_SEQ_ITEMS}"));
        }
        if self.total_bytes() > MAX_SEQ_TOTAL_BYTES {
            return Err(format!(
                "序列总字节超过上限 {} MiB",
                MAX_SEQ_TOTAL_BYTES / 1024 / 1024
            ));
        }
        Ok(())
    }
}

/// 激活数据包：Main 表示该分支持有共享工作副本的写权；Seq 为只读帧流。
#[derive(Debug, Clone)]
pub enum Packet {
    Main,
    Seq(SeqBatch),
}

impl Packet {
    pub fn frames(&self) -> usize {
        match self {
            Self::Main => 1,
            Self::Seq(batch) => batch.frames(),
        }
    }
}

/// 节点执行结果：changed 表示改动了共享工作副本（仅 Main 平面有意义）。
#[derive(Debug, Clone, Default)]
pub struct NodeResult {
    pub changed: bool,
    /// 需要发出 Main 的端口列表。
    pub main_ports: Vec<u32>,
    /// 需要发出 Seq 的端口与批次。
    pub seq_ports: Vec<(u32, SeqBatch)>,
    pub frames_in: usize,
    pub frames_out: usize,
    /// 被节点主动丢弃的帧数（filter 丢弃、Drop 输出等）。
    pub dropped: usize,
}

impl NodeResult {
    /// 旧节点常用结果：单端口 0 恒发 Main。
    pub fn main(changed: bool) -> Self {
        Self {
            changed,
            main_ports: vec![0],
            seq_ports: Vec::new(),
            frames_in: 1,
            frames_out: 1,
            dropped: 0,
        }
    }

    /// 不激活任何下游（无命中、丢弃）。
    #[allow(dead_code)] // W2+ 路由/过滤节点使用
    pub fn silent(frames_in: usize, dropped: usize) -> Self {
        Self {
            changed: false,
            main_ports: Vec::new(),
            seq_ports: Vec::new(),
            frames_in,
            frames_out: 0,
            dropped,
        }
    }
}

/// 边激活轨迹：一次运行中实际有数据流过的边（fromPort 区分多端口来源）。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EdgeTrace {
    pub from: String,
    pub to: String,
    pub from_port: u32,
    pub frames: usize,
}
