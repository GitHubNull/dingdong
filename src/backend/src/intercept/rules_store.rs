use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::project::manager::ProjectDirty;
use crate::utils::config_io::{
    load_yaml_or_legacy, read_yaml_file, write_yaml_atomic, MAX_CONFIG_BYTES,
};

use super::InterceptRule;

const RULES_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RulesFile {
    #[serde(default = "rules_version")]
    version: u32,
    #[serde(default)]
    rules: Vec<InterceptRule>,
}

pub struct InterceptRulesStore {
    user_path: PathBuf,
    project_path: Option<PathBuf>,
    dirty: Option<Arc<ProjectDirty>>,
}

impl InterceptRulesStore {
    pub fn new(
        user_path: impl Into<PathBuf>,
        project_path: Option<PathBuf>,
        dirty: Option<Arc<ProjectDirty>>,
    ) -> Self {
        Self {
            user_path: user_path.into(),
            project_path,
            dirty,
        }
    }

    pub fn load(&self) -> (Vec<InterceptRule>, Option<String>) {
        let mut project_warning = None;
        if let Some(project_path) = &self.project_path {
            if project_path.exists() {
                match read_yaml_file::<RulesFile>(project_path, MAX_CONFIG_BYTES) {
                    Ok(Some(file)) => {
                        if file.version <= RULES_VERSION {
                            return (file.rules, None);
                        }
                        project_warning = Some(format!(
                            "工程拦截规则版本 {} 高于支持的 {}，已继承用户配置",
                            file.version, RULES_VERSION
                        ));
                    }
                    Ok(None) => {}
                    Err(error) => {
                        project_warning =
                            Some(format!("工程拦截规则读取失败，已继承用户配置: {error}"));
                    }
                }
            }
        }
        let loaded = load_yaml_or_legacy::<RulesFile>(
            &self.user_path,
            &self.user_path.with_extension("json"),
            MAX_CONFIG_BYTES,
        );
        let warning = match (project_warning, loaded.warning) {
            (Some(project), Some(user)) => Some(format!("{project}; {user}")),
            (Some(project), None) => Some(project),
            (None, Some(user)) => Some(user),
            (None, None) => None,
        };
        match loaded.value {
            Some(file) if file.version <= RULES_VERSION => (file.rules, warning),
            Some(file) => (
                Vec::new(),
                Some(format!("拦截规则版本 {} 不受支持", file.version)),
            ),
            None => (Vec::new(), warning),
        }
    }

    pub fn save(&self, rules: &[InterceptRule]) -> Result<(), String> {
        let file = RulesFile {
            version: RULES_VERSION,
            rules: rules.to_vec(),
        };
        let target = self.project_path.as_deref().unwrap_or(&self.user_path);
        write_yaml_atomic(target, &file)?;
        if let Some(dirty) = &self.dirty {
            dirty.mark();
        }
        Ok(())
    }

    #[allow(dead_code)]
    pub fn project_path(&self) -> Option<&Path> {
        self.project_path.as_deref()
    }
}

fn rules_version() -> u32 {
    RULES_VERSION
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(id: &str) -> InterceptRule {
        InterceptRule {
            id: id.to_string(),
            pattern: "*".to_string(),
            ..InterceptRule::default()
        }
    }

    #[test]
    fn project_rules_override_user_and_save_stays_in_project() {
        let temp = tempfile::tempdir().unwrap();
        let user_path = temp.path().join("config").join("intercept.yaml");
        let project_path = temp
            .path()
            .join("work")
            .join("config")
            .join("intercept.yaml");
        std::fs::create_dir_all(user_path.parent().unwrap()).unwrap();
        std::fs::create_dir_all(project_path.parent().unwrap()).unwrap();
        let user = RulesFile {
            version: RULES_VERSION,
            rules: vec![rule("user")],
        };
        let project = RulesFile {
            version: RULES_VERSION,
            rules: vec![rule("project")],
        };
        crate::utils::config_io::write_yaml_atomic(&user_path, &user).unwrap();
        crate::utils::config_io::write_yaml_atomic(&project_path, &project).unwrap();

        let store = InterceptRulesStore::new(&user_path, Some(project_path.clone()), None);
        let (rules, warning) = store.load();
        assert!(warning.is_none());
        assert_eq!(rules[0].id, "project");

        std::fs::remove_file(&project_path).unwrap();
        let (rules, _) = store.load();
        assert_eq!(rules[0].id, "user");

        store.save(&[rule("saved")]).unwrap();
        let reloaded = InterceptRulesStore::new(&user_path, Some(project_path), None);
        assert_eq!(reloaded.load().0[0].id, "saved");
    }
}
