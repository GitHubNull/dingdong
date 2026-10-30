use serde::{de::DeserializeOwned, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::{commands, state::AppState};

pub fn is_supported(name: &str) -> bool {
    matches!(
        name,
        "get_requests"
            | "get_request"
            | "delete_requests"
            | "clear_requests"
            | "update_request_metadata"
            | "get_statistics"
            | "start_proxy"
            | "stop_proxy"
            | "restart_proxy"
            | "get_proxy_status"
            | "get_proxy_config"
            | "save_proxy_listeners"
            | "enable_intercept"
            | "disable_intercept"
            | "get_intercept_status"
            | "get_intercept_queue"
            | "forward_intercepted_request"
            | "drop_intercepted_request"
            | "modify_intercepted_request"
            | "get_intercept_rules"
            | "replay_request"
            | "get_replay_history"
            | "get_ca_certificate_info"
            | "install_ca_certificate"
            | "get_system_info"
            | "open_url"
    )
}

pub async fn dispatch(app: AppHandle, name: &str, args: Value) -> Result<Value, String> {
    if !args.is_object() {
        return Err("command args must be a JSON object".to_string());
    }
    let state = app.state::<AppState>();
    match name {
        "get_requests" => serialize(
            commands::requests::get_requests(
                state,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "get_request" => {
            serialize(commands::requests::get_request(state, parse(&args, "id")?).await?)
        }
        "delete_requests" => {
            serialize(commands::requests::delete_requests(state, parse(&args, "ids")?).await?)
        }
        "clear_requests" => serialize(commands::requests::clear_requests(state).await?),
        "update_request_metadata" => serialize(
            commands::requests::update_request_metadata(
                state,
                parse(&args, "id")?,
                optional(&args, "note")?,
                optional(&args, "color")?,
            )
            .await?,
        ),
        "get_statistics" => serialize(commands::requests::get_statistics(state).await?),
        "start_proxy" => {
            serialize(commands::proxy::start_proxy(state, optional(&args, "port")?).await?)
        }
        "stop_proxy" => serialize(commands::proxy::stop_proxy(state).await?),
        "restart_proxy" => {
            serialize(commands::proxy::restart_proxy(state, optional(&args, "port")?).await?)
        }
        "get_proxy_status" => serialize(commands::proxy::get_proxy_status(state).await?),
        "get_proxy_config" => serialize(commands::proxy::get_proxy_config(state).await?),
        "save_proxy_listeners" => serialize(
            commands::proxy::save_proxy_listeners(state, parse(&args, "listeners")?).await?,
        ),
        "enable_intercept" => serialize(commands::intercept::enable_intercept(state).await?),
        "disable_intercept" => serialize(commands::intercept::disable_intercept(state).await?),
        "get_intercept_status" => {
            serialize(commands::intercept::get_intercept_status(state).await?)
        }
        "get_intercept_queue" => serialize(commands::intercept::get_intercept_queue(state).await?),
        "forward_intercepted_request" => serialize(
            commands::intercept::forward_intercepted_request(state, parse(&args, "request_id")?)
                .await?,
        ),
        "drop_intercepted_request" => serialize(
            commands::intercept::drop_intercepted_request(state, parse(&args, "request_id")?)
                .await?,
        ),
        "modify_intercepted_request" => serialize(
            commands::intercept::modify_intercepted_request(
                state,
                parse(&args, "request_id")?,
                parse(&args, "modifications")?,
            )
            .await?,
        ),
        "get_intercept_rules" => serialize(commands::intercept::get_intercept_rules(state).await?),
        "replay_request" => {
            serialize(commands::replay::replay_request(state, parse(&args, "request_data")?).await?)
        }
        "get_replay_history" => serialize(
            commands::replay::get_replay_history(
                state,
                parse(&args, "limit")?,
                parse(&args, "offset")?,
            )
            .await?,
        ),
        "get_ca_certificate_info" => {
            serialize(commands::cert::get_ca_certificate_info(state).await?)
        }
        "install_ca_certificate" => serialize(commands::cert::install_ca_certificate(state).await?),
        "get_system_info" => serialize(commands::system::get_system_info()),
        "open_url" => {
            commands::system::open_url(app.clone(), parse(&args, "url")?)?;
            Ok(Value::Null)
        }
        _ => Err(format!("unsupported web debug command: {name}")),
    }
}

fn parse<T: DeserializeOwned>(args: &Value, key: &str) -> Result<T, String> {
    let value = args
        .get(key)
        .ok_or_else(|| format!("missing argument: {key}"))?;
    serde_json::from_value(value.clone())
        .map_err(|error| format!("invalid argument {key}: {error}"))
}

fn optional<T: DeserializeOwned>(args: &Value, key: &str) -> Result<Option<T>, String> {
    serde_json::from_value(args.get(key).cloned().unwrap_or(Value::Null))
        .map_err(|error| format!("invalid argument {key}: {error}"))
}

fn serialize<T: Serialize>(value: T) -> Result<Value, String> {
    serde_json::to_value(value).map_err(|error| error.to_string())
}
