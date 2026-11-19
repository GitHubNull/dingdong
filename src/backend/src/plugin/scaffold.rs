use super::manifest::PluginManifest;
use super::model::HookKind;
use super::protocol::WireHook;

pub const PLUGIN_PROTOCOL_VERSION: &str = "dingdong-go-plugin-v1";

const GO_PREFIX: &str = r#"package main

import (
    "encoding/json"
    "fmt"
    "os"
)

"#;

const GO_TYPES: &str = r#"
const protocolVersion = "dingdong-go-plugin-v1"

type PluginRef struct {
    Name     string `json:"name"`
    Version  string `json:"version"`
    Priority uint32 `json:"priority"`
}

type ChainInfo struct {
    Self PluginRef `json:"self"`
    Prev PluginRef `json:"prev"`
    Next PluginRef `json:"next"`
}

type Request struct {
    Method      string            `json:"method"`
    URL         string            `json:"url"`
    Headers     map[string]string `json:"headers"`
    Body        []byte            `json:"bodyBase64"`
    ContentType string            `json:"contentType"`
}

type Response struct {
    StatusCode  int               `json:"statusCode"`
    Headers     map[string]string `json:"headers"`
    Body        []byte            `json:"bodyBase64"`
    ContentType string            `json:"contentType"`
}

type RequestMod struct {
    Method      *string           `json:"method,omitempty"`
    URL         *string           `json:"url,omitempty"`
    Headers     map[string]string `json:"headers,omitempty"`
    Body        *[]byte           `json:"bodyBase64,omitempty"`
    ContentType *string           `json:"contentType,omitempty"`
}

type ResponseMod struct {
    StatusCode  *int              `json:"statusCode,omitempty"`
    Headers     map[string]string `json:"headers,omitempty"`
    Body        *[]byte           `json:"bodyBase64,omitempty"`
    ContentType *string           `json:"contentType,omitempty"`
}

type Annotation struct {
    Color string `json:"color,omitempty"`
    Note  string `json:"note,omitempty"`
}

type Finding struct {
    Severity string `json:"severity"`
    Title    string `json:"title"`
    Detail   string `json:"detail"`
}

type HistoryItem struct {
    ID              int64             `json:"id"`
    Method          string            `json:"method"`
    URL             string            `json:"url"`
    Protocol        string            `json:"protocol"`
    Host            string            `json:"host"`
    TargetPort      uint16            `json:"targetPort"`
    Path            string            `json:"path"`
    Query           string            `json:"query"`
    RequestHeaders  map[string]string `json:"requestHeaders"`
    ResponseHeaders map[string]string `json:"responseHeaders"`
    RequestBody     []byte            `json:"requestBody"`
    ResponseBody    []byte            `json:"responseBody"`
    StatusCode      int64             `json:"statusCode"`
    HasResponse     bool              `json:"hasResponse"`
    MIME            string            `json:"mime"`
    FileExtension   string            `json:"fileExtension"`
    HasURLParams    bool              `json:"hasUrlParams"`
    HasBodyParams   bool              `json:"hasBodyParams"`
    Note            string            `json:"note"`
    Color           string            `json:"color"`
    ListenerPort    *uint16           `json:"listenerPort"`
    Timestamp       string            `json:"timestamp"`
    DurationMS      int64             `json:"durationMs"`
    InScope         bool              `json:"inScope"`
}

type frame struct {
    Type        string          `json:"type"`
    Protocol    string          `json:"protocol,omitempty"`
    Hooks       []string        `json:"hooks,omitempty"`
    ID          uint64          `json:"id,omitempty"`
    Hook        string          `json:"hook,omitempty"`
    Chain       *ChainInfo      `json:"chain,omitempty"`
    Request     *Request        `json:"request,omitempty"`
    Response    *Response       `json:"response,omitempty"`
    Scope       string          `json:"scope,omitempty"`
    Action      string          `json:"action,omitempty"`
    Payload     json.RawMessage `json:"payload,omitempty"`
    Config      json.RawMessage `json:"config,omitempty"`
    Level       string          `json:"level,omitempty"`
    Message     string          `json:"message,omitempty"`
    RequestMod  *RequestMod     `json:"requestMod,omitempty"`
    ResponseMod *ResponseMod    `json:"responseMod,omitempty"`
    Annotation  *Annotation     `json:"annotation,omitempty"`
    Value       json.RawMessage `json:"value,omitempty"`
    Error       string          `json:"error,omitempty"`
}

var stdoutEncoder = json.NewEncoder(os.Stdout)

func writeFrame(f frame) {
    if err := stdoutEncoder.Encode(f); err != nil {
        fmt.Fprintf(os.Stderr, "encode output: %v\n", err)
    }
}

func logf(format string, args ...any) {
    writeFrame(frame{Type: "log", Level: "info", Message: fmt.Sprintf(format, args...)})
}

func logErrorf(format string, args ...any) {
    writeFrame(frame{Type: "log", Level: "error", Message: fmt.Sprintf(format, args...)})
}
"#;

const GO_DISPATCH_PREFIX: &str = r#"
func dispatch(f frame) (result frame) {
    result = frame{Type: "result", ID: f.ID}
    defer func() {
        if recovered := recover(); recovered != nil {
            result = frame{Type: "result", ID: f.ID, Error: fmt.Sprintf("panic in %s: %v", f.Hook, recovered)}
        }
    }()
    switch f.Hook {
"#;

const GO_DISPATCH_SUFFIX: &str = r#"    default:
        result.Error = "unsupported hook " + f.Hook
    }
    return result
}
"#;

const GO_RESIDENT_MAIN: &str = r#"
func residentMain() {
    decoder := json.NewDecoder(os.Stdin)
    var hello frame
    if err := decoder.Decode(&hello); err != nil || hello.Type != "hello" || hello.Protocol != protocolVersion {
        fmt.Fprintln(os.Stderr, "plugin protocol handshake failed")
        os.Exit(2)
    }
    writeFrame(frame{Type: "ready", Protocol: protocolVersion, Hooks: declaredHooks})
    for {
        var f frame
        if err := decoder.Decode(&f); err != nil {
            return
        }
        if f.Type != "invoke" {
            continue
        }
        writeFrame(dispatch(f))
    }
}
"#;

const GO_PASSIVE_MAIN: &str = r#"
type passiveResult struct {
    ID      int64    `json:"id"`
    Finding *Finding `json:"finding,omitempty"`
    Error   string   `json:"error,omitempty"`
}

func passiveMain() {
    decoder := json.NewDecoder(os.Stdin)
    for {
        var item HistoryItem
        if err := decoder.Decode(&item); err != nil {
            return
        }
        result := passiveResult{ID: item.ID}
        func() {
            defer func() {
                if recovered := recover(); recovered != nil {
                    result.Finding = nil
                    result.Error = fmt.Sprintf("panic in analyze: %v", recovered)
                }
            }()
            result.Finding = analyze(&item)
        }()
        if err := stdoutEncoder.Encode(result); err != nil {
            return
        }
    }
}
"#;

#[allow(dead_code)]
pub fn render_plugin(manifest: &PluginManifest, source: &str) -> Result<String, String> {
    render_plugin_parts(manifest, source, source)
}

pub fn render_plugin_sources(
    manifest: &PluginManifest,
    sources: &super::store_io::PluginSources,
) -> Result<String, String> {
    render_plugin_parts(manifest, &sources.entry, &sources.combined())
}

fn render_plugin_parts(
    manifest: &PluginManifest,
    entry: &str,
    combined: &str,
) -> Result<String, String> {
    let mut rendered = String::with_capacity(GO_PREFIX.len() + entry.len() + GO_TYPES.len() + 4096);
    rendered.push_str(GO_PREFIX);
    rendered.push_str(entry);
    if !entry.ends_with('\n') {
        rendered.push('\n');
    }
    rendered.push_str(GO_TYPES);
    rendered.push_str(&render_declared_hooks(manifest));
    rendered.push_str(GO_DISPATCH_PREFIX);
    rendered.push_str(&render_dispatch_arms(manifest, combined)?);
    rendered.push_str(GO_DISPATCH_SUFFIX);
    rendered.push_str(GO_RESIDENT_MAIN);
    if manifest.supports(HookKind::Passive) {
        rendered.push_str(GO_PASSIVE_MAIN);
        rendered.push_str(
            "\nfunc main() {\n    if len(os.Args) > 1 && os.Args[1] == \"--passive\" {\n        passiveMain()\n        return\n    }\n    residentMain()\n}\n",
        );
    } else {
        rendered.push_str("\nfunc main() {\n    residentMain()\n}\n");
    }
    Ok(rendered)
}

fn render_declared_hooks(manifest: &PluginManifest) -> String {
    let names: Vec<String> = manifest
        .hooks
        .iter()
        .map(|hook| format!("{:?}", hook.as_str()))
        .collect();
    format!("\nvar declaredHooks = []string{{{}}}\n", names.join(", "))
}

fn render_dispatch_arms(manifest: &PluginManifest, source: &str) -> Result<String, String> {
    let mut arms = String::new();
    let require = |function: &str| -> Result<(), String> {
        if defines_function(source, function) {
            Ok(())
        } else {
            Err(format!(
                "plugin manifest requires function `{function}` but the source does not define it"
            ))
        }
    };
    if manifest.supports(HookKind::PreSend) {
        require("onRequest")?;
        arms.push_str("    case \"preSend\":\n        result.RequestMod = onRequest(f.Request, f.Scope, f.Chain)\n");
    }
    if manifest.supports(HookKind::PostReceive) {
        require("onResponse")?;
        arms.push_str("    case \"postReceive\":\n        result.ResponseMod = onResponse(f.Request, f.Response, f.Scope, f.Chain)\n");
    }
    if manifest.supports(HookKind::Decode) {
        let request = defines_function(source, "decodeRequest");
        let response = defines_function(source, "decodeResponse");
        if !request && !response {
            return Err(
                "decode hook requires at least one of `decodeRequest` or `decodeResponse`"
                    .to_string(),
            );
        }
        if request {
            arms.push_str("    case \"decodeRequest\":\n        result.RequestMod = decodeRequest(f.Request, f.Chain)\n");
        }
        if response {
            arms.push_str("    case \"decodeResponse\":\n        result.ResponseMod = decodeResponse(f.Request, f.Response, f.Chain)\n");
        }
    }
    if manifest.supports(HookKind::Encode) {
        require("encodeRequest")?;
        arms.push_str("    case \"encodeRequest\":\n        result.RequestMod = encodeRequest(f.Request, f.Chain)\n");
    }
    if manifest.supports(HookKind::Annotate) {
        let request = defines_function(source, "annotateRequest");
        let response = defines_function(source, "annotateResponse");
        if !request && !response {
            return Err(
                "annotate hook requires at least one of `annotateRequest` or `annotateResponse`"
                    .to_string(),
            );
        }
        if request {
            arms.push_str("    case \"annotateRequest\":\n        result.Annotation = annotateRequest(f.Request, f.Chain)\n");
        }
        if response {
            arms.push_str("    case \"annotateResponse\":\n        result.Annotation = annotateResponse(f.Request, f.Response, f.Chain)\n");
        }
    }
    if manifest.supports(HookKind::Lifecycle) {
        if defines_function(source, "onLoad") {
            arms.push_str("    case \"load\":\n        if err := onLoad(f.Config); err != nil {\n            result.Error = err.Error()\n        }\n");
        }
        if defines_function(source, "onUnload") {
            arms.push_str("    case \"unload\":\n        onUnload()\n");
        }
    }
    if manifest.supports(HookKind::Passive) {
        require("analyze")?;
    }
    if manifest.ui.is_some() || manifest.has_actions() {
        require("onAction")?;
        arms.push_str("    case \"action\":\n        value, err := json.Marshal(onAction(f.Action, f.Payload))\n        if err != nil {\n            result.Error = err.Error()\n        } else {\n            result.Value = value\n        }\n");
    }
    if defines_function(source, "onConfigChanged") {
        arms.push_str("    case \"config\":\n        onConfigChanged(f.Config)\n");
    }
    Ok(arms)
}

fn defines_function(source: &str, name: &str) -> bool {
    source.contains(&format!("func {name}("))
}

pub fn wire_capabilities_sources(
    manifest: &PluginManifest,
    sources: &super::store_io::PluginSources,
) -> Vec<WireHook> {
    wire_capabilities(manifest, &sources.combined())
}

pub fn wire_capabilities(manifest: &PluginManifest, source: &str) -> Vec<WireHook> {
    let mut caps = Vec::new();
    if manifest.supports(HookKind::PreSend) {
        caps.push(WireHook::PreSend);
    }
    if manifest.supports(HookKind::PostReceive) {
        caps.push(WireHook::PostReceive);
    }
    if manifest.supports(HookKind::Decode) {
        if defines_function(source, "decodeRequest") {
            caps.push(WireHook::DecodeRequest);
        }
        if defines_function(source, "decodeResponse") {
            caps.push(WireHook::DecodeResponse);
        }
    }
    if manifest.supports(HookKind::Encode) && defines_function(source, "encodeRequest") {
        caps.push(WireHook::EncodeRequest);
    }
    if manifest.supports(HookKind::Annotate) {
        if defines_function(source, "annotateRequest") {
            caps.push(WireHook::AnnotateRequest);
        }
        if defines_function(source, "annotateResponse") {
            caps.push(WireHook::AnnotateResponse);
        }
    }
    if manifest.supports(HookKind::Lifecycle) {
        if defines_function(source, "onLoad") {
            caps.push(WireHook::Load);
        }
        if defines_function(source, "onUnload") {
            caps.push(WireHook::Unload);
        }
    }
    if manifest.ui.is_some() || manifest.has_actions() {
        caps.push(WireHook::Action);
    }
    if defines_function(source, "onConfigChanged") {
        caps.push(WireHook::ConfigPush);
    }
    caps
}
