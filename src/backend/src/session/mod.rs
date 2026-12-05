//! 会话管理/切换：集中维护多用户会话字段集合，在重放与攻击发送前替换会话信息。

mod auto_parse;
mod builtin;
mod extract;
mod import_export;
mod json_path;
mod model;
mod parse;
mod replace;
mod service;
mod store;
mod update;
mod xml_match;
mod xml_path;
mod xml_read;

pub use auto_parse::{MatchSource, ParseOutcome};
pub use extract::CandidateField;
pub use import_export::import_yaml;
pub use model::{SessionConfig, SessionLocation, SESSION_CONFIG_VERSION};
pub use service::{SessionChannel, SessionService};
pub(crate) use store::SessionStore;
pub use update::FieldDiff;
