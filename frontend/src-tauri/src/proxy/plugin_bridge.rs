use std::collections::{BTreeMap, HashMap};
use std::sync::Arc;

use http::header::{HeaderName, HeaderValue};
use http::{HeaderMap, Method, Uri};
use hudsucker::hyper::header;

use crate::db::Db;
use crate::events::{EventSink, REQUEST_UPDATED};
use crate::intercept::{InterceptView, ModifiedRequest};
use crate::plugin::{Annotation, HookKind, PluginRuntime, RequestHook, ResponseHook};

pub fn encode_for_intercept(
    view: &InterceptView,
    modified: Option<&ModifiedRequest>,
    plaintext: &[u8],
) -> RequestHook {
    let method = modified
        .and_then(|request| request.method.clone())
        .unwrap_or_else(|| view.method.clone());
    let url = modified
        .and_then(|request| request.url.clone())
        .unwrap_or_else(|| view.url.clone());
    let headers = modified
        .and_then(|request| request.headers.clone())
        .unwrap_or_else(|| view.headers.clone());
    let content_type = modified
        .and_then(|request| request.content_type.clone())
        .unwrap_or_else(|| view.content_type.clone());
    request_hook(&method, &url, &headers, plaintext, content_type)
}

pub fn request_hook(
    method: &str,
    url: &str,
    headers: &HashMap<String, String>,
    body: &[u8],
    content_type: String,
) -> RequestHook {
    RequestHook {
        method: method.to_string(),
        url: url.to_string(),
        headers: to_btree(headers),
        body: body.to_vec(),
        content_type,
    }
}

pub fn response_hook(
    status_code: u16,
    headers: &HashMap<String, String>,
    body: &[u8],
    content_type: String,
) -> ResponseHook {
    ResponseHook {
        status_code,
        headers: to_btree(headers),
        body: body.to_vec(),
        content_type,
    }
}

pub fn apply_request_hook(
    parts: &mut http::request::Parts,
    body: &mut Vec<u8>,
    hook: &RequestHook,
) {
    if let Ok(method) = Method::from_bytes(hook.method.as_bytes()) {
        parts.method = method;
    }
    if let Ok(uri) = hook.url.parse::<Uri>() {
        parts.uri = uri;
        parts.headers.remove(header::HOST);
    }
    parts.headers = to_header_map(&hook.headers);
    *body = hook.body.clone();
    parts.headers.remove(header::CONTENT_LENGTH);
    parts.headers.remove(header::TRANSFER_ENCODING);
}

pub fn apply_response_hook(
    parts: &mut http::response::Parts,
    body: &mut Vec<u8>,
    hook: &ResponseHook,
) {
    if let Ok(status) = http::StatusCode::from_u16(hook.status_code) {
        parts.status = status;
    }
    parts.headers = to_header_map(&hook.headers);
    *body = hook.body.clone();
    parts.headers.remove(header::CONTENT_LENGTH);
    parts.headers.remove(header::TRANSFER_ENCODING);
}

pub fn spawn_annotate_request(
    plugins: &Arc<PluginRuntime>,
    db: &Db,
    emit: &EventSink,
    request_id: i64,
    view: RequestHook,
) {
    if !plugins.has_hook(HookKind::Annotate, None) {
        return;
    }
    let plugins = Arc::clone(plugins);
    let db = db.clone();
    let emit = emit.clone();
    tokio::spawn(async move {
        let annotation = plugins.annotate_request(&view).await;
        persist_annotation(request_id, annotation, &db, &emit).await;
    });
}

pub fn spawn_annotate_response(
    plugins: &Arc<PluginRuntime>,
    db: &Db,
    emit: &EventSink,
    request_id: i64,
    request: RequestHook,
    response: ResponseHook,
) {
    if !plugins.has_hook(HookKind::Annotate, None) {
        return;
    }
    let plugins = Arc::clone(plugins);
    let db = db.clone();
    let emit = emit.clone();
    tokio::spawn(async move {
        let annotation = plugins.annotate_response(&request, &response).await;
        persist_annotation(request_id, annotation, &db, &emit).await;
    });
}

async fn persist_annotation(request_id: i64, annotation: Annotation, db: &Db, emit: &EventSink) {
    if annotation.is_empty() {
        return;
    }
    let note = annotation.note.clone();
    let color = annotation.color.clone();
    if let Err(error) = db
        .update_metadata(request_id, note.clone(), color.clone())
        .await
    {
        tracing::warn!(%error, request_id, "failed to persist plugin annotation");
        return;
    }
    (emit)(
        REQUEST_UPDATED,
        serde_json::json!({ "id": request_id, "note": note, "color": color }),
    );
}

fn to_btree(map: &HashMap<String, String>) -> BTreeMap<String, String> {
    map.iter()
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect()
}

fn to_header_map(map: &BTreeMap<String, String>) -> HeaderMap {
    let mut headers = HeaderMap::new();
    for (name, value) in map {
        let Ok(name) = HeaderName::from_bytes(name.as_bytes()) else {
            continue;
        };
        let Ok(value) = HeaderValue::from_str(value) else {
            continue;
        };
        headers.insert(name, value);
    }
    headers
}
