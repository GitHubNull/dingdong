mod chains;
mod decode;
mod host;
mod host_io;
mod logbuf;
mod manifest;
mod manifest_actions;
mod model;
mod passive;
mod protocol;
mod runtime;
mod runtime_info;
mod scaffold;
mod store;
mod store_io;
mod store_ui;
mod ui_server;
mod wire;

#[allow(unused_imports)]
pub use manifest::{extract_inline_manifest, PluginActionDecl, PluginManifest, UiMode};
#[allow(unused_imports)]
pub use model::{
    Annotation, ChainInfo, Finding, HookKind, HookScope, PluginLogEntry, PluginRef, PluginStatus,
    RequestHook, RequestMod, ResponseHook, ResponseMod,
};
pub use protocol::WireHook;
pub use runtime::PluginRuntime;
#[allow(unused_imports)]
pub use runtime_info::{PluginActionInfo, PluginInfo};
#[allow(unused_imports)]
pub use store::{PluginStore, StoredPlugin, UiBundle, MAX_PLUGINS};

#[cfg(test)]
mod tests;
#[cfg(test)]
mod tests_lifecycle;
#[cfg(test)]
mod tests_runtime;
#[cfg(test)]
mod tests_shortcuts;
#[cfg(test)]
mod tests_store;
#[cfg(test)]
mod ui_server_tests;
