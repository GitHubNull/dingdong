//! 存储节点：fileWrite 写入文件 / fileRead 读取文件（受信任本地能力，非沙箱）。

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use base64::Engine;

use super::context::ExecContext;
use super::engine_types::{NodeResult, SeqBatch};
use super::model::{param_bool, param_str, Node};
use super::ports::HookMessage;
use super::values::{EvalEnv, VarSink, WriteRef};

const MAX_WRITE_BYTES: usize = 64 * 1024 * 1024;
const MAX_READ_BYTES: u64 = 4 * 1024 * 1024;

static TEMP_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// 同目录唯一临时名：按目标文件名 + pid + 进程内序号隔离，避免同 stem 不同扩展名并发互踩。
fn temp_sibling(path: &Path) -> PathBuf {
    let seq = TEMP_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let file_name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "file".to_string());
    path.with_file_name(format!(".{file_name}.dd-tmp-{}-{seq}", std::process::id()))
}

/// 解析绝对路径模板；拒绝相对路径与 `..` 段。
fn resolve_path(env: &EvalEnv, node: &Node) -> Result<PathBuf, String> {
    let rendered = env.expand(&param_str(&node.params, "path"));
    if rendered.trim().is_empty() {
        return Err("文件节点缺少 path".to_string());
    }
    let path = PathBuf::from(&rendered);
    if !path.is_absolute() {
        return Err(format!("文件路径必须是绝对路径: {rendered}"));
    }
    if path
        .components()
        .any(|component| matches!(component, std::path::Component::ParentDir))
    {
        return Err(format!("文件路径不允许包含 ..: {rendered}"));
    }
    Ok(path)
}

// ---------- fileWrite ----------

fn write_content(node: &Node, env: &EvalEnv, message: &HookMessage) -> Result<Vec<u8>, String> {
    let content = match param_str(&node.params, "contentSource").as_str() {
        "var" => {
            let name = param_str(&node.params, "varName");
            env.lookup(&name).unwrap_or_default().into_bytes()
        }
        "template" => env
            .expand(&param_str(&node.params, "template"))
            .into_bytes(),
        _ => message.body.clone(),
    };
    if content.len() > MAX_WRITE_BYTES {
        return Err(format!(
            "写入内容超过 {} MiB 上限",
            MAX_WRITE_BYTES / 1024 / 1024
        ));
    }
    if param_str(&node.params, "encoding") == "base64" {
        return Ok(base64::engine::general_purpose::STANDARD
            .encode(&content)
            .into_bytes());
    }
    Ok(content)
}

async fn write_file_atomic(path: &Path, content: &[u8], append: bool) -> Result<(), String> {
    if append {
        use tokio::io::AsyncWriteExt;
        let mut file = tokio::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(path)
            .await
            .map_err(|error| format!("打开文件失败 {}: {error}", path.display()))?;
        file.write_all(content)
            .await
            .map_err(|error| format!("写入文件失败 {}: {error}", path.display()))?;
        // tokio::fs::File 的 write_all 只把数据交给后台阻塞写，flush 才等待落盘完成；
        // 不等待则紧随其后的读取/下一次追加可能先于本次写入完成（并发读旧内容）。
        file.flush()
            .await
            .map_err(|error| format!("写入文件失败 {}: {error}", path.display()))?;
        return Ok(());
    }
    let temp = temp_sibling(path);
    if let Err(error) = tokio::fs::write(&temp, content).await {
        return Err(format!("写入临时文件失败 {}: {error}", temp.display()));
    }
    if let Err(error) = tokio::fs::rename(&temp, path).await {
        let _ = tokio::fs::remove_file(&temp).await;
        return Err(format!("原子替换失败 {}: {error}", path.display()));
    }
    Ok(())
}

async fn apply_file_write(
    node: &Node,
    message: &HookMessage,
    ctx: &ExecContext,
    frame_vars: Option<&BTreeMap<String, String>>,
) -> Result<(), String> {
    let env = EvalEnv {
        message,
        ctx,
        frame_vars,
    };
    let path = resolve_path(&env, node)?;
    if param_bool(&node.params, "createParent") {
        if let Some(parent) = path.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|error| format!("创建目录失败 {}: {error}", parent.display()))?;
        }
    }
    let content = write_content(node, &env, message)?;
    write_file_atomic(&path, &content, param_bool(&node.params, "append")).await
}

pub async fn file_write_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    apply_file_write(node, message, ctx, None).await?;
    Ok(NodeResult::main(false))
}

pub async fn file_write_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    for item in &batch.items {
        apply_file_write(node, &item.message, ctx, Some(&item.vars)).await?;
    }
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, std::mem::take(batch))],
        frames_in,
        frames_out: frames_in,
        dropped: 0,
    })
}

// ---------- fileRead ----------

async fn apply_file_read(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
    frame_vars: Option<&mut BTreeMap<String, String>>,
) -> Result<bool, String> {
    let (content, output, base64_encoding) = {
        let env = EvalEnv {
            message,
            ctx,
            frame_vars: frame_vars.as_deref(),
        };
        let path = resolve_path(&env, node)?;
        let metadata = tokio::fs::metadata(&path)
            .await
            .map_err(|error| format!("读取文件失败 {}: {error}", path.display()))?;
        if metadata.len() > MAX_READ_BYTES {
            return Err(format!(
                "文件超过 {} MiB 上限",
                MAX_READ_BYTES / 1024 / 1024
            ));
        }
        let content = tokio::fs::read(&path)
            .await
            .map_err(|error| format!("读取文件失败 {}: {error}", path.display()))?;
        let output = WriteRef::from_params(&node.params, "output")?
            .unwrap_or(WriteRef::Var("fileContent".to_string()))
            .resolved(&env);
        let base64_encoding = param_str(&node.params, "encoding") == "base64";
        (content, output, base64_encoding)
    };
    let mut sink = VarSink {
        message,
        ctx,
        frame_vars,
    };
    if base64_encoding {
        let encoded = base64::engine::general_purpose::STANDARD.encode(&content);
        return output.write(&mut sink, &encoded);
    }
    let text = String::from_utf8(content).map_err(|_| "文件不是合法 UTF-8".to_string())?;
    output.write(&mut sink, &text)
}

pub async fn file_read_main(
    node: &Node,
    message: &mut HookMessage,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let changed = apply_file_read(node, message, ctx, None).await?;
    Ok(NodeResult::main(changed))
}

pub async fn file_read_seq(
    node: &Node,
    batch: &mut SeqBatch,
    ctx: &mut ExecContext,
) -> Result<NodeResult, String> {
    let frames_in = batch.frames();
    for item in &mut batch.items {
        apply_file_read(node, &mut item.message, ctx, Some(&mut item.vars)).await?;
    }
    Ok(NodeResult {
        changed: false,
        main_ports: Vec::new(),
        seq_ports: vec![(0, std::mem::take(batch))],
        frames_in,
        frames_out: frames_in,
        dropped: 0,
    })
}

#[cfg(test)]
#[path = "nodes_storage_tests.rs"]
mod tests;
