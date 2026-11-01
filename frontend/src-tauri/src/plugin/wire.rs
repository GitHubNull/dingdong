use super::model::{RequestHook, RequestMod, ResponseHook, ResponseMod};

pub fn apply_request_mod(request: &mut RequestHook, modification: RequestMod) {
    if let Some(method) = modification.method {
        request.method = method;
    }
    if let Some(url) = modification.url {
        request.url = url;
    }
    if let Some(headers) = modification.headers {
        request.headers = headers;
    }
    if let Some(body) = modification.body {
        request.body = body;
    }
    if let Some(content_type) = modification.content_type {
        request
            .headers
            .insert("content-type".to_string(), content_type.clone());
        request.content_type = content_type;
    }
}

pub fn apply_response_mod(response: &mut ResponseHook, modification: ResponseMod) {
    if let Some(status_code) = modification.status_code {
        response.status_code = status_code;
    }
    if let Some(headers) = modification.headers {
        response.headers = headers;
    }
    if let Some(body) = modification.body {
        response.body = body;
    }
    if let Some(content_type) = modification.content_type {
        response
            .headers
            .insert("content-type".to_string(), content_type.clone());
        response.content_type = content_type;
    }
}
