use std::collections::BTreeMap;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;

use super::model::{HookKind, RequestHook, ResponseHook};
use super::protocol::WireHook;
use super::runtime::PluginRuntime;
use crate::dto::RequestWithResponse;

impl PluginRuntime {
    /// 详情读取时的 Decode 链：库存储始终为原始密文，解码结果只挂在返回 DTO 上。
    pub async fn decode_detail(&self, detail: &mut RequestWithResponse) {
        if !self.has_hook(HookKind::Decode, None) {
            return;
        }
        let mut decoded_by = Vec::new();

        if let Ok(body) = STANDARD.decode(detail.request.body.as_bytes()) {
            let input = RequestHook {
                method: detail.request.method.clone(),
                url: detail.request.url.clone(),
                headers: to_btree(&detail.request.headers),
                body,
                content_type: detail.request.content_type.clone(),
            };
            let result = self
                .run_request_chain(HookKind::Decode, WireHook::DecodeRequest, None, input, true)
                .await;
            if result.changed {
                detail.decoded_request_body_base64 = Some(STANDARD.encode(&result.value.body));
                decoded_by.extend(result.contributors);
            }
        }

        if let Some(response) = &detail.response {
            if let Ok(body) = STANDARD.decode(response.body.as_bytes()) {
                let request_view = RequestHook {
                    method: detail.request.method.clone(),
                    url: detail.request.url.clone(),
                    headers: to_btree(&detail.request.headers),
                    body: Vec::new(),
                    content_type: detail.request.content_type.clone(),
                };
                let input = ResponseHook {
                    status_code: response.status_code as u16,
                    headers: to_btree(&response.headers),
                    body,
                    content_type: response.content_type.clone(),
                };
                let result = self
                    .run_response_chain(
                        HookKind::Decode,
                        WireHook::DecodeResponse,
                        None,
                        request_view,
                        input,
                        true,
                    )
                    .await;
                if result.changed {
                    detail.decoded_response_body_base64 = Some(STANDARD.encode(&result.value.body));
                    decoded_by.extend(result.contributors);
                }
            }
        }

        if !decoded_by.is_empty() {
            detail.decoded_by = Some(decoded_by);
        }
    }
}

fn to_btree(map: &std::collections::HashMap<String, String>) -> BTreeMap<String, String> {
    map.iter()
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect()
}
