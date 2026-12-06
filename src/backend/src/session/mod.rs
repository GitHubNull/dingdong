//! 会话管理/切换：集中维护多用户会话字段集合，在重放与攻击发送前替换会话信息。

mod auto_parse;
mod builtin;
mod extract;
mod import_export;
pub(crate) mod json_path;
pub(crate) mod model;
mod model_ops;
mod parse;
pub(crate) mod replace;
mod service;
mod store;
mod tab_import_export;
mod tab_import_merge;
mod update;
mod xml_match;
pub(crate) mod xml_path;
pub(crate) mod xml_read;

pub use auto_parse::{MatchSource, ParseOutcome};
pub use extract::CandidateField;
pub use import_export::import_yaml;
pub use model::{
    SessionConfig, SessionField, SessionLocation, UserSession, SESSION_CONFIG_VERSION,
};
pub use service::{SessionChannel, SessionService};
pub(crate) use store::SessionStore;
pub use tab_import_export::parse_tab;
pub use tab_import_merge::import_tab;
pub use update::FieldDiff;
