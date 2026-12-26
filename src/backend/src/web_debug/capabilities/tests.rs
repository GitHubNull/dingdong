use std::collections::HashSet;

use serde_json::Value;

use super::super::commands as debug_commands;
use super::{catalog, commands, find, is_allowed, is_local_only};

const LOCAL_ONLY: &[&str] = &[
    "open_url",
    "read_clipboard_text",
    "open_file_dialog",
    "save_file_dialog",
    "pick_directory",
    "read_text_file",
    "write_binary_file",
    "stitch_png_chunks",
    "render_text_shot_file",
    "render_text_shot_clipboard",
    "install_ca_certificate",
    "ensure_firewall_rule",
    "mobile_adb_install_ca",
    "mobile_pairing_start",
    "mobile_pairing_stop",
    "regenerate_mobile_nickname",
    "finish_startup_splash",
    "get_startup_init_state",
    "notify_startup_init_state",
    "save_ui_settings",
    "save_shortcuts",
    "open_project",
    "create_project",
    "save_project",
    "save_project_as",
    "clear_recent_projects",
    "preview_temp_project_name",
    "peek_project_file",
    "pin_project_configs",
    "get_cli_settings",
    "save_cli_settings",
    "generate_cli_token",
    "get_cli_token",
];

#[test]
fn every_args_example_is_json_object() {
    for command in commands() {
        let value: Value = serde_json::from_str(command.args_example).unwrap_or_else(|error| {
            panic!("{} 的 args_example 不是合法 JSON: {error}", command.name)
        });
        assert!(
            value.is_object(),
            "{} 的 args_example 必须是 JSON 对象",
            command.name
        );
    }
}

#[test]
fn registry_entries_are_unique_sorted_and_complete() {
    let mut names = HashSet::new();
    for command in commands() {
        assert!(!command.name.is_empty(), "命令名不能为空");
        assert!(!command.category.is_empty(), "{} 缺少分类", command.name);
        assert!(!command.summary.is_empty(), "{} 缺少说明", command.name);
        assert!(
            !command.args_example.is_empty(),
            "{} 缺少示例",
            command.name
        );
        assert!(names.insert(command.name), "命令重复注册: {}", command.name);
        assert!(
            is_allowed(command.name),
            "{} 应被 is_allowed 放行",
            command.name
        );
        let found = find(command.name).expect("find 应命中注册命令");
        assert_eq!(found.name, command.name);
        assert_eq!(found.category, command.category);
    }
    assert_eq!(names.len(), 217, "注册命令数量应与完整 IPC 命令清单一致");
    let sorted: Vec<_> = commands()
        .iter()
        .map(|command| (command.category, command.name))
        .collect();
    let mut expected = sorted.clone();
    expected.sort();
    assert_eq!(sorted, expected, "注册表应按 category、name 稳定排序");
}

#[test]
fn every_registered_command_has_dispatch_handler() {
    for command in commands() {
        assert!(
            debug_commands::has_cli_handler(command.name),
            "{} 已在注册表但缺少 dispatch 处理分支",
            command.name
        );
    }
}

#[test]
fn local_only_commands_are_registered_and_marked() {
    assert_eq!(LOCAL_ONLY.len(), 33);
    for name in LOCAL_ONLY {
        assert!(is_allowed(name), "{name} 应被 CLI 注册表允许（本地专属）");
        assert!(is_local_only(name), "{name} 应标记为 localOnly");
        assert!(find(name).is_some(), "{name} 应能被 find 命中");
        assert!(
            debug_commands::has_cli_handler(name),
            "{name} 应有本地专属 dispatch 处理"
        );
    }
    assert!(!is_allowed("definitely_not_a_command"));
    assert!(find("definitely_not_a_command").is_none());
    assert!(!is_local_only("get_requests"));
    assert!(!is_local_only("definitely_not_a_command"));
}

#[test]
fn key_workflow_commands_are_allowed() {
    for name in [
        "save_scope",
        "replay_request",
        "pipeline_manual_run",
        "pipeline_import_yaml",
        "set_intercept_config",
        "save_proxy_listeners",
        "session_import_yaml",
        "environment_import_yaml",
        "authz_start_run",
        "authz_save_target",
        "authz_delete_target",
        "authz_export_report",
        "save_mock_config",
        "test_mock_script",
        "save_network_connections",
        "save_traffic_config",
        "save_scoped_settings",
        "import_settings",
        "save_project_settings",
        "delete_request",
        "get_request_count",
        "log_plugin_ui_message",
        "mobile_pairing_status",
        "get_app_version",
    ] {
        assert!(is_allowed(name), "{name} 应被允许");
        assert!(
            debug_commands::has_cli_handler(name),
            "{name} 应有 dispatch 分支"
        );
    }
    for name in [
        "save_ui_settings",
        "save_shortcuts",
        "open_url",
        "create_project",
    ] {
        assert!(is_allowed(name), "{name} 应被允许（本地专属）");
        assert!(is_local_only(name), "{name} 应为 localOnly");
    }
}

#[test]
fn catalog_shape_matches_registry() {
    let catalog = catalog();
    assert_eq!(catalog["version"], 1);
    let items = catalog["commands"].as_array().expect("commands 应为数组");
    let registry = commands();
    assert_eq!(items.len(), registry.len());
    for (item, command) in items.iter().zip(registry.iter()) {
        assert_eq!(item["name"], command.name);
        assert_eq!(item["category"], command.category);
        assert_eq!(item["summary"], command.summary);
        assert_eq!(item["argsExample"], command.args_example);
        assert_eq!(item["localOnly"], is_local_only(command.name));
        assert!(
            item.get("args_example").is_none(),
            "序列化应使用 camelCase 键名"
        );
    }
}
