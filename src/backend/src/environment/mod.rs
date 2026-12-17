//! 环境变量模块：`{{name}}` 占位符在请求发送前替换为静态/自动更新/Go 脚本生成的值。
//! 简洁模式为扁平变量表（兼容参考插件 burp-environment），高级模式为多命名环境集合。

pub mod import_export;
mod import_parse;
pub mod model;
mod model_ops;
mod replace;
mod script;
mod service;
mod sha1;
mod store;
mod values;

pub use import_export::{merge_import, parse_yaml};
pub use model::{EnvVariable, EnvironmentConfig, ENVIRONMENT_CONFIG_VERSION};
pub use service::{EnvChannel, EnvironmentService};
pub use store::EnvironmentStore;
