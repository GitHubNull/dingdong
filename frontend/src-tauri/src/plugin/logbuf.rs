use std::collections::VecDeque;

use chrono::{SecondsFormat, Utc};

use super::model::PluginLogEntry;

pub const LOG_CAPACITY: usize = 500;
const MAX_MESSAGE_BYTES: usize = 4 * 1024;

#[derive(Debug, Default)]
pub struct LogBuffer {
    entries: VecDeque<PluginLogEntry>,
    next_seq: u64,
}

impl LogBuffer {
    pub fn push(&mut self, stream: &str, level: &str, message: &str) -> PluginLogEntry {
        let message = truncate_message(message);
        let entry = PluginLogEntry {
            seq: self.next_seq,
            ts: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
            stream: stream.to_string(),
            level: level.to_string(),
            message,
        };
        self.next_seq += 1;
        if self.entries.len() == LOG_CAPACITY {
            self.entries.pop_front();
        }
        self.entries.push_back(entry.clone());
        entry
    }

    pub fn since(&self, cursor: Option<u64>) -> (Vec<PluginLogEntry>, u64) {
        let entries: Vec<PluginLogEntry> = match cursor {
            Some(cursor) => self
                .entries
                .iter()
                .filter(|entry| entry.seq >= cursor)
                .cloned()
                .collect(),
            None => self.entries.iter().cloned().collect(),
        };
        (entries, self.next_seq)
    }

    pub fn clear(&mut self) {
        self.entries.clear();
    }
}

fn truncate_message(message: &str) -> String {
    if message.len() <= MAX_MESSAGE_BYTES {
        return message.to_string();
    }
    let mut end = MAX_MESSAGE_BYTES;
    while !message.is_char_boundary(end) {
        end -= 1;
    }
    format!("{}…[truncated]", &message[..end])
}
