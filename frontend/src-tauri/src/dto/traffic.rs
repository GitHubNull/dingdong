use serde::Serialize;

use super::request::RequestDto;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrafficPageDto {
    pub items: Vec<RequestDto>,
    pub total: i64,
    pub has_more: bool,
}
