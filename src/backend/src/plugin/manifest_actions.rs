use super::manifest::PluginActionDecl;

pub(super) const MAX_ACTIONS: usize = 64;
pub(super) const MAX_ACTION_ID_BYTES: usize = 64;
pub(super) const MAX_ACTION_TITLE_BYTES: usize = 128;
pub(super) const MAX_ACTION_GROUP_BYTES: usize = 64;

pub(super) fn validate_actions(actions: &[PluginActionDecl]) -> Result<(), String> {
    if actions.len() > MAX_ACTIONS {
        return Err(format!("plugin actions exceed {MAX_ACTIONS} entries"));
    }
    let mut seen = std::collections::HashSet::new();
    for action in actions {
        let id = action.id.trim();
        if id.is_empty() {
            return Err("plugin action id is empty".to_string());
        }
        if id.len() > MAX_ACTION_ID_BYTES {
            return Err(format!(
                "plugin action id exceeds {MAX_ACTION_ID_BYTES} bytes"
            ));
        }
        if !id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Err(format!(
                "plugin action id {id} may only contain letters, digits, '-' and '_'"
            ));
        }
        if !seen.insert(id.to_string()) {
            return Err(format!("plugin action id {id} is duplicated"));
        }
        if action.title.trim().is_empty() {
            return Err(format!("plugin action {id} title is empty"));
        }
        if action.title.len() > MAX_ACTION_TITLE_BYTES {
            return Err(format!(
                "plugin action {id} title exceeds {MAX_ACTION_TITLE_BYTES} bytes"
            ));
        }
        if let Some(group) = action.group.as_deref() {
            if !action.send_target {
                return Err(format!("plugin action {id} group requires sendTarget"));
            }
            let trimmed = group.trim();
            if trimmed.is_empty() {
                return Err(format!("plugin action {id} group is empty"));
            }
            if trimmed != group {
                return Err(format!(
                    "plugin action {id} group has leading or trailing whitespace"
                ));
            }
            if group.len() > MAX_ACTION_GROUP_BYTES {
                return Err(format!(
                    "plugin action {id} group exceeds {MAX_ACTION_GROUP_BYTES} bytes"
                ));
            }
        }
        if action.single_selection_only && !action.send_target {
            return Err(format!(
                "plugin action {id} singleSelectionOnly requires sendTarget"
            ));
        }
        if action.open_workspace && !action.send_target {
            return Err(format!(
                "plugin action {id} openWorkspace requires sendTarget"
            ));
        }
    }
    Ok(())
}
