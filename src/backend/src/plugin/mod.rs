mod chains;
mod decode;
mod host;
mod host_io;
mod logbuf;
mod manifest;
mod model;
mod passive;
mod protocol;
mod runtime;
mod scaffold;
mod store;
mod store_io;
mod wire;

#[allow(unused_imports)]
pub use manifest::{extract_inline_manifest, PluginActionDecl, PluginManifest};
#[allow(unused_imports)]
pub use model::{
    Annotation, ChainInfo, Finding, HookKind, HookScope, PluginLogEntry, PluginRef, PluginStatus,
    RequestHook, RequestMod, ResponseHook, ResponseMod,
};
pub use protocol::WireHook;
#[allow(unused_imports)]
pub use runtime::{PluginInfo, PluginRuntime};
#[allow(unused_imports)]
pub use store::{PluginStore, StoredPlugin, UiBundle, MAX_PLUGINS};

#[cfg(test)]
mod tests;
#[cfg(test)]
mod tests_runtime;
#[cfg(test)]
mod tests_shortcuts;
