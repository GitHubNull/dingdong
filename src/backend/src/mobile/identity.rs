//! 桌面端身份设置（config/mobile.yaml）：设备昵称的风格、当前值与最近用过的名字。

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use rand::thread_rng;
use serde::{Deserialize, Serialize};

use super::nickname::{self, NickStyle};
use crate::utils::config_io::{load_yaml, write_yaml_atomic, MAX_CONFIG_BYTES};

pub const MOBILE_IDENTITY_VERSION: u32 = 1;
pub const MAX_RECENT_NICKNAMES: usize = 8;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Nickname {
    pub style: NickStyle,
    pub current: String,
    pub recent: Vec<String>,
}

impl Default for Nickname {
    fn default() -> Self {
        Self {
            style: NickStyle::Elegant,
            current: String::new(),
            recent: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MobileIdentity {
    pub version: u32,
    pub nickname: Nickname,
}

impl Default for MobileIdentity {
    fn default() -> Self {
        Self {
            version: MOBILE_IDENTITY_VERSION,
            nickname: Nickname::default(),
        }
    }
}

impl MobileIdentity {
    pub fn style(&self) -> NickStyle {
        self.nickname.style
    }

    pub fn current(&self) -> &str {
        &self.nickname.current
    }
}

/// 校验并归一化：当前昵称缺失时补生成，最近列表去重截断。
fn normalized(mut identity: MobileIdentity) -> Result<MobileIdentity, String> {
    if identity.version > MOBILE_IDENTITY_VERSION {
        return Err(format!(
            "移动端身份设置版本 {} 高于支持的 {MOBILE_IDENTITY_VERSION}",
            identity.version
        ));
    }
    identity.version = MOBILE_IDENTITY_VERSION;
    identity.nickname.current = nickname::sanitize(&identity.nickname.current);
    identity.nickname.recent = normalize_recent(identity.nickname.recent);
    if identity.nickname.current.is_empty() {
        identity.nickname.current = nickname::generate(
            identity.nickname.style,
            "",
            &identity.nickname.recent,
            &mut thread_rng(),
        );
    }
    Ok(identity)
}

fn normalize_recent(recent: Vec<String>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for raw in recent {
        let name = nickname::sanitize(&raw);
        if name.is_empty() || out.iter().any(|existing| existing == &name) {
            continue;
        }
        out.push(name);
        if out.len() == MAX_RECENT_NICKNAMES {
            break;
        }
    }
    out
}

pub struct MobileIdentityStore {
    path: PathBuf,
    identity: Mutex<MobileIdentity>,
}

impl MobileIdentityStore {
    pub fn load(path: impl Into<PathBuf>) -> Self {
        let path = path.into();
        let loaded = load_yaml::<MobileIdentity>(&path, MAX_CONFIG_BYTES);
        let mut warning = loaded.warning;
        let (identity, needs_write) = match loaded.value {
            Some(identity) => {
                let missing_name = identity.nickname.current.trim().is_empty();
                match normalized(identity) {
                    Ok(identity) => (identity, missing_name),
                    Err(error) => {
                        warning = Some(format!("{error}; 已重置移动端身份设置"));
                        (fallback_identity(), true)
                    }
                }
            }
            None => (fallback_identity(), true),
        };
        if needs_write {
            if let Err(error) = write_yaml_atomic(&path, &identity) {
                tracing::warn!(path = %path.display(), %error, "failed to persist mobile identity");
            }
        }
        if let Some(warning) = warning {
            tracing::warn!(path = %path.display(), %warning, "failed to load mobile identity; using fallback");
        }
        Self {
            path,
            identity: Mutex::new(identity),
        }
    }

    pub fn snapshot(&self) -> MobileIdentity {
        self.lock().clone()
    }

    /// 换一个昵称（可同时切换风格），持久化后返回新身份。
    pub fn regenerate(&self, style: Option<NickStyle>) -> Result<MobileIdentity, String> {
        let mut guard = self.lock();
        let mut next = guard.clone();
        let style = style.unwrap_or(next.nickname.style);
        let old = next.nickname.current.clone();
        next.nickname.style = style;
        next.nickname.current =
            nickname::generate(style, &old, &next.nickname.recent, &mut thread_rng());
        if !old.is_empty() {
            let mut recent = vec![old];
            recent.extend(next.nickname.recent.iter().cloned());
            next.nickname.recent = normalize_recent(recent);
        }
        write_yaml_atomic(&self.path, &next)
            .map_err(|error| format!("保存移动端身份设置失败: {error}"))?;
        *guard = next.clone();
        Ok(next)
    }

    fn lock(&self) -> MutexGuard<'_, MobileIdentity> {
        self.identity
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn fallback_identity() -> MobileIdentity {
    let mut identity = MobileIdentity::default();
    identity.nickname.current = nickname::generate(NickStyle::Elegant, "", &[], &mut thread_rng());
    identity
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_file_generates_and_persists_nickname() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("config").join("mobile.yaml");
        let store = MobileIdentityStore::load(path.clone());
        let identity = store.snapshot();
        assert_eq!(identity.version, MOBILE_IDENTITY_VERSION);
        assert_eq!(identity.nickname.style, NickStyle::Elegant);
        assert!(!identity.nickname.current.is_empty());
        assert!(path.exists());

        let reloaded = MobileIdentityStore::load(path).snapshot();
        assert_eq!(reloaded, identity);
    }

    #[test]
    fn regenerate_rotates_name_and_keeps_old_in_recent() {
        let temp = tempfile::tempdir().unwrap();
        let store = MobileIdentityStore::load(temp.path().join("mobile.yaml"));
        let before = store.snapshot();
        let after = store.regenerate(None).unwrap();
        assert_ne!(after.nickname.current, before.nickname.current);
        assert!(after.nickname.recent.contains(&before.nickname.current));
        assert_eq!(store.snapshot(), after);
    }

    #[test]
    fn regenerate_switches_style() {
        let temp = tempfile::tempdir().unwrap();
        let store = MobileIdentityStore::load(temp.path().join("mobile.yaml"));
        let after = store.regenerate(Some(NickStyle::Geek)).unwrap();
        assert_eq!(after.nickname.style, NickStyle::Geek);
        assert!(after.nickname.current.chars().count() <= 24);
    }

    #[test]
    fn recent_is_trimmed_to_limit_and_deduped() {
        let temp = tempfile::tempdir().unwrap();
        let store = MobileIdentityStore::load(temp.path().join("mobile.yaml"));
        for _ in 0..(MAX_RECENT_NICKNAMES + 4) {
            store.regenerate(None).unwrap();
        }
        let identity = store.snapshot();
        assert!(identity.nickname.recent.len() <= MAX_RECENT_NICKNAMES);
        let mut unique = identity.nickname.recent.clone();
        unique.sort();
        unique.dedup();
        assert_eq!(unique.len(), identity.nickname.recent.len());
    }

    #[test]
    fn corrupted_file_falls_back_to_defaults() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("mobile.yaml");
        std::fs::write(&path, b"nickname: [").unwrap();
        let identity = MobileIdentityStore::load(path).snapshot();
        assert_eq!(identity.nickname.style, NickStyle::Elegant);
        assert!(!identity.nickname.current.is_empty());
    }

    #[test]
    fn unsupported_version_resets_identity() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("mobile.yaml");
        std::fs::write(
            &path,
            b"version: 9\nnickname:\n  style: geek\n  current: old\n  recent: []\n",
        )
        .unwrap();
        let identity = MobileIdentityStore::load(path).snapshot();
        assert_eq!(identity.version, MOBILE_IDENTITY_VERSION);
        assert_eq!(identity.nickname.style, NickStyle::Elegant);
        assert!(!identity.nickname.current.is_empty());
    }
}
