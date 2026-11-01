use std::collections::HashMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ModifiedRequest {
    #[serde(default)]
    pub method: Option<String>,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub headers: Option<HashMap<String, String>>,
    #[serde(default)]
    pub body: Option<String>,
    #[serde(default, rename = "bodyBase64", alias = "body_base64")]
    pub body_base64: Option<String>,
    #[serde(default)]
    pub content_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ModifiedResponse {
    #[serde(default, alias = "statusCode")]
    pub status_code: Option<i64>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub headers: Option<HashMap<String, String>>,
    #[serde(default)]
    pub body: Option<String>,
    #[serde(default)]
    pub content_type: Option<String>,
}

#[derive(Debug, Clone)]
pub struct InterceptAction {
    pub action: String,
    pub modified_request: Option<ModifiedRequest>,
    pub modified_response: Option<ModifiedResponse>,
}

impl InterceptAction {
    pub fn forward() -> Self {
        Self {
            action: "forward".to_string(),
            modified_request: None,
            modified_response: None,
        }
    }

    pub fn drop() -> Self {
        Self {
            action: "drop".to_string(),
            modified_request: None,
            modified_response: None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct InterceptView {
    pub id: String,
    pub method: String,
    pub url: String,
    pub host: String,
    pub path: String,
    pub headers: HashMap<String, String>,
    pub body: String,
    #[serde(rename = "requestBody")]
    pub request_body: String,
    #[serde(rename = "contentType")]
    pub content_type: String,
    pub timestamp: String,
    #[serde(rename = "dateTime")]
    pub date_time: String,
    pub is_modified: bool,
    #[serde(rename = "isModified")]
    pub is_modified_camel: bool,
    pub intercepted: bool,
    #[serde(rename = "targetPort")]
    pub target_port: u16,
    pub has_params: bool,
    #[serde(rename = "hasParams")]
    pub has_params_camel: bool,
    #[serde(rename = "isTLS")]
    pub is_tls: bool,
    #[serde(rename = "dataSequence")]
    pub data_sequence: i64,
    #[serde(rename = "statusCode")]
    pub status_code: i64,
    #[serde(rename = "responseLength")]
    pub response_length: i64,
    pub duration: i64,
    pub modified_request: Option<ModifiedRequest>,
    pub modified_response: Option<ModifiedResponse>,
    #[serde(rename = "decodedBodyBase64", skip_serializing_if = "Option::is_none")]
    pub decoded_body_base64: Option<String>,
    #[serde(rename = "decodedBy")]
    pub decoded_by: Vec<String>,
    #[serde(rename = "bodyDecoded")]
    pub body_decoded: bool,
}

impl InterceptView {
    pub fn mark_modified(&mut self, request: &ModifiedRequest, response: Option<ModifiedResponse>) {
        if let Some(method) = &request.method {
            self.method = method.clone();
        }
        if let Some(url) = &request.url {
            self.url = url.clone();
        }
        if let Some(headers) = &request.headers {
            self.headers = headers.clone();
        }
        if let Some(body) = &request.body {
            self.body = body.clone();
            self.request_body = body.clone();
        }
        if let Some(content_type) = &request.content_type {
            self.content_type = content_type.clone();
        }
        self.is_modified = true;
        self.is_modified_camel = true;
        self.modified_request = Some(request.clone());
        if response.is_some() {
            self.modified_response = response;
        }
    }
}
