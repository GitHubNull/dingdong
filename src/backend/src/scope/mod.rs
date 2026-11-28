mod advanced;
mod dns;
mod error;
mod matcher;
mod model;
mod store;

#[cfg(test)]
mod tests;

pub use dns::ScopeEvaluator;
#[cfg(test)]
pub use error::ScopeError;
pub(crate) use matcher::is_in_scope;
pub use model::ScopeConfig;
pub use model::ScopeRule;
pub use model::SCOPE_CONFIG_VERSION;
pub use store::ScopeStore;
