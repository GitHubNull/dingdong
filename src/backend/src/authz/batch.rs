//! 批量发送到权限测试：取请求详情 → 去重（批量内 keepPolicy + 运行时集合）→ 建目标。
//! 对标 repeaterManger RequestLoader.setPrivilegeTestRequests：批次开始清空去重记录。

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Serialize;

use super::{AuthzService, AuthzTargetInput};

/// 批量建目标结果。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthzBatchResult {
    pub created: i64,
    pub skipped: i64,
}

impl AuthzService {
    /// 从 HTTP 历史请求批量创建测试目标（带去重）。
    pub async fn create_targets_from_requests(
        &self,
        request_ids: Vec<i64>,
    ) -> Result<AuthzBatchResult, String> {
        // 批次开始清空运行时去重记录（对标参考）
        self.auto.clear_processed();
        let api_rules = self.all_api_rules().await?;
        let dedup_configs = self.all_dedup_configs().await?;

        struct Item {
            input: AuthzTargetInput,
            key: String,
        }
        let mut items: Vec<Item> = Vec::new();
        for id in request_ids {
            let Some(detail) = self.db.get_request(id).await? else {
                continue;
            };
            let request = detail.request;
            let body = STANDARD.decode(&request.body).unwrap_or_default();
            let mut lines: Vec<String> = request
                .headers
                .iter()
                .map(|(name, value)| format!("{name}: {value}"))
                .collect();
            lines.sort();
            let headers = lines.join("\n");
            let content_type = Some(request.content_type.clone()).filter(|v| !v.is_empty());
            let (key, _) = super::dedup::compute_key(
                &dedup_configs,
                &super::dedup::DedupInput {
                    url: &request.url,
                    headers: &headers,
                    body: &body,
                    content_type: content_type.as_deref(),
                },
                &api_rules,
            );
            let (baseline_status, baseline_headers, baseline_body) = match &detail.response {
                Some(response) => {
                    let mut response_lines: Vec<String> = response
                        .headers
                        .iter()
                        .map(|(name, value)| format!("{name}: {value}"))
                        .collect();
                    response_lines.sort();
                    (
                        Some(response.status_code),
                        Some(response_lines.join("\n")),
                        Some(response.body.clone()),
                    )
                }
                None => (None, None, None),
            };
            items.push(Item {
                input: AuthzTargetInput {
                    id: 0,
                    name: String::new(),
                    method: request.method,
                    url: request.url,
                    headers,
                    body_base64: STANDARD.encode(&body),
                    content_type,
                    baseline_status,
                    baseline_headers,
                    baseline_body_base64: baseline_body,
                },
                key,
            });
        }

        // 批量内前置去重：按最高优先级启用配置的保留策略
        let policy = dedup_configs
            .iter()
            .filter(|config| config.enabled)
            .min_by_key(|config| config.priority)
            .map(|config| config.keep_policy_enum())
            .unwrap_or_default();
        let keys: Vec<String> = items.iter().map(|item| item.key.clone()).collect();
        let kept = super::dedup::deduplicate_indices(&keys, policy);

        let mut created = 0i64;
        let mut skipped = (items.len() - kept.len()) as i64;
        for index in kept {
            let item = &items[index];
            // 运行时集合去重（与自动测试共享）
            if self.auto.check_and_add(&item.key) {
                skipped += 1;
                continue;
            }
            self.save_target(AuthzTargetInput {
                id: 0,
                name: item.input.name.clone(),
                method: item.input.method.clone(),
                url: item.input.url.clone(),
                headers: item.input.headers.clone(),
                body_base64: item.input.body_base64.clone(),
                content_type: item.input.content_type.clone(),
                baseline_status: item.input.baseline_status,
                baseline_headers: item.input.baseline_headers.clone(),
                baseline_body_base64: item.input.baseline_body_base64.clone(),
            })
            .await?;
            created += 1;
        }
        if created > 0 {
            self.emit_targets_changed();
        }
        Ok(AuthzBatchResult { created, skipped })
    }
}
