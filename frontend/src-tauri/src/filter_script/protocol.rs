use serde::Deserialize;

pub const PROTOCOL_VERSION: &str = "dingdong-go-filter-v1";

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WireResult {
    pub id: i64,
    #[serde(rename = "match")]
    pub match_value: Option<bool>,
    pub error: Option<String>,
}

const RUNNER_PREFIX: &str = r#"package main

import (
    "encoding/json"
    "fmt"
    "io"
    "os"
)

"#;

const RUNNER_SUFFIX: &str = r#"
type HistoryItem struct {
    ID int64 `json:"id"`
    Method string `json:"method"`
    URL string `json:"url"`
    Protocol string `json:"protocol"`
    Host string `json:"host"`
    TargetPort uint16 `json:"targetPort"`
    Path string `json:"path"`
    Query string `json:"query"`
    RequestHeaders map[string]string `json:"requestHeaders"`
    ResponseHeaders map[string]string `json:"responseHeaders"`
    RequestBody []byte `json:"requestBody"`
    ResponseBody []byte `json:"responseBody"`
    StatusCode int64 `json:"statusCode"`
    HasResponse bool `json:"hasResponse"`
    MIME string `json:"mime"`
    FileExtension string `json:"fileExtension"`
    HasURLParams bool `json:"hasUrlParams"`
    HasBodyParams bool `json:"hasBodyParams"`
    Note string `json:"note"`
    Color string `json:"color"`
    ListenerPort *uint16 `json:"listenerPort"`
    Timestamp string `json:"timestamp"`
    DurationMS int64 `json:"durationMs"`
    InScope bool `json:"inScope"`
}

type ItemResult struct {
    ID int64 `json:"id"`
    Match *bool `json:"match,omitempty"`
    Error string `json:"error,omitempty"`
}

func evaluate(item *HistoryItem) (result ItemResult) {
    result.ID = item.ID
    defer func() {
        if recovered := recover(); recovered != nil {
            result.Match = nil
            result.Error = fmt.Sprintf("panic in matches: %v", recovered)
        }
    }()
    matched := matches(item)
    result.Match = &matched
    return result
}

func main() {
    decoder := json.NewDecoder(os.Stdin)
    encoder := json.NewEncoder(os.Stdout)
    for {
        var item HistoryItem
        if err := decoder.Decode(&item); err != nil {
            if err == io.EOF {
                return
            }
            fmt.Fprintf(os.Stderr, "decode input: %v\n", err)
            os.Exit(2)
        }
        result := evaluate(&item)
        if err := encoder.Encode(result); err != nil {
            fmt.Fprintf(os.Stderr, "encode output: %v\n", err)
            os.Exit(3)
        }
    }
}
"#;

pub fn render_runner(source: &str) -> String {
    let mut rendered =
        String::with_capacity(RUNNER_PREFIX.len() + source.len() + RUNNER_SUFFIX.len() + 2);
    rendered.push_str(RUNNER_PREFIX);
    rendered.push_str(source);
    if !source.ends_with('\n') {
        rendered.push('\n');
    }
    rendered.push_str(RUNNER_SUFFIX);
    rendered
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn template_contains_all_camel_case_fields() {
        let rendered = render_runner("func matches(item *HistoryItem) bool { return true }");
        for field in [
            "targetPort",
            "requestHeaders",
            "responseBody",
            "hasUrlParams",
            "durationMs",
            "listenerPort",
        ] {
            assert!(rendered.contains(field), "missing {field}");
        }
        assert!(rendered.contains("recover()"));
    }
}
