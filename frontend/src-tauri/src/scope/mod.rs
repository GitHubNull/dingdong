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
#[cfg(test)]
pub use matcher::is_in_scope;
pub use model::ScopeConfig;
#[cfg(test)]
pub use model::ScopeRule;
pub use store::ScopeStore;
