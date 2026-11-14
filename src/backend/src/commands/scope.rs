use std::fs;
use std::path::Path;

use tauri::State;

use crate::scope::ScopeConfig;
use crate::state::AppState;

#[tauri::command]
pub fn get_scope(state: State<'_, AppState>) -> Result<ScopeConfig, String> {
    Ok(state.scope.snapshot())
}

#[tauri::command]
pub fn save_scope(state: State<'_, AppState>, config: ScopeConfig) -> Result<ScopeConfig, String> {
    state
        .scope
        .replace(config)
        .map_err(|error| error.to_string())?;
    Ok(state.scope.snapshot())
}

#[tauri::command]
pub fn load_scope_file(path: String) -> Result<ScopeConfig, String> {
    read_scope_config(Path::new(&path))
}

fn read_scope_config(path: &Path) -> Result<ScopeConfig, String> {
    let bytes = fs::read(path)
        .map_err(|error| format!("failed to read scope file {}: {error}", path.display()))?;
    let config: ScopeConfig = serde_yaml::from_slice(&bytes)
        .map_err(|error| format!("failed to parse scope file {}: {error}", path.display()))?;
    config.validate().map_err(|error| error.to_string())?;
    Ok(config)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scope::{ScopeRule, ScopeStore};

    #[test]
    fn load_file_validates_without_replacing_the_store() {
        let temp = tempfile::tempdir().unwrap();
        let store = ScopeStore::load(temp.path().join("scope.yaml"));
        let original = ScopeConfig::default();
        store.replace(original.clone()).unwrap();
        let imported = ScopeConfig {
            includes: vec![ScopeRule {
                prefix: "https://example.com/".to_string(),
                ..ScopeRule::default()
            }],
            ..ScopeConfig::default()
        };
        let path = temp.path().join("import.yaml");
        fs::write(&path, serde_yaml::to_string(&imported).unwrap()).unwrap();
        assert_eq!(read_scope_config(&path).unwrap(), imported);
        assert_eq!(store.snapshot(), original);

        let legacy = temp.path().join("import.json");
        fs::write(&legacy, serde_json::to_vec(&imported).unwrap()).unwrap();
        assert_eq!(read_scope_config(&legacy).unwrap(), imported);

        imported_invalid(&path);
        assert!(read_scope_config(&path).is_err());
        assert_eq!(store.snapshot(), original);
    }

    fn imported_invalid(path: &Path) {
        fs::write(path, b"version: 99\n").unwrap();
    }
}
