//! clap 4 command-line definitions for dingdong-cli.

use std::path::PathBuf;

use clap::{Args, Parser, Subcommand};

pub use crate::pipeline_args::*;

const AFTER_HELP: &str = "\
Examples:
  dingdong-cli doctor
  dingdong-cli requests list --limit 20 --pretty
  dingdong-cli --endpoint http://127.0.0.1:1421 --token-file ./token info
  dingdong-cli invoke get_project_info --args '{}'
  dingdong-cli pipeline manual --request-id 42 --side request --graph-id g1
  dingdong-cli watch --event request:captured,response:captured --max 5

Discovery:
  endpoint: --endpoint/-e > DINGDONG_CLI_ENDPOINT > runtime bootstrap file > http://127.0.0.1:1421
  runtime files: --bootstrap > DINGDONG_CLI_BOOTSTRAP > <DINGDONG_DATA_DIR|data_dir()/com.dingdong.desktop>/config/cli.runtime.json
                 > DINGDONG_WEB_DEBUG_CONFIG > src/backend/target/dingdong-web-debug.json
                 > ../backend/target/dingdong-web-debug.json
  token: --token > --token-file > DINGDONG_CLI_TOKEN > DINGDONG_CLI_TOKEN_FILE > runtime token

Remote endpoints:
  When --endpoint or DINGDONG_CLI_ENDPOINT points to a non-loopback host, the local runtime
  bootstrap token is NEVER used automatically. Provide a token explicitly via --token-file,
  DINGDONG_CLI_TOKEN, DINGDONG_CLI_TOKEN_FILE (or --token). Prefer --token-file or an environment
  variable over --token so the secret is not exposed in shell history or process listings.
  Tokens are never printed, logged, or embedded into URLs.

Capabilities & events:
  `commands` and `schema` cover all 217 bridge commands. Commands marked
  localOnly: true (file dialogs, project lifecycle, UI settings, certificate/firewall,
  screenshots, mobile pairing, CLI self settings) work only on loopback and are
  rejected with 403 on remote endpoints. Use `invoke <command> --args <json|@file|->`
  for any command. `watch` streams all 30 bridge events; the legacy browser dev bridge
  keeps forwarding its 21-event subset.";

/// Dingdong bridge command-line client for AI agents.
#[derive(Debug, Parser)]
#[command(
    name = "dingdong-cli",
    version,
    about = "AI agent CLI for Dingdong HTTP(S) proxy capture, intercept and replay",
    long_about = "AI agent command-line client for the Dingdong desktop bridge.\n\
Use `doctor` to verify discovery/connectivity/authentication, `commands` and `schema` \
to discover supported bridge commands, and the typed subcommands for common workflows. \
Use `invoke <command> --args <json|@file|->` for any other bridge command.",
    after_help = AFTER_HELP,
    color = clap::ColorChoice::Never,
    disable_help_subcommand = false
)]
pub struct Cli {
    /// Bridge endpoint base URL (e.g. http://127.0.0.1:1421)
    #[arg(short = 'e', long, global = true, value_name = "URL")]
    pub endpoint: Option<String>,
    /// Bearer token (prefer --token-file or DINGDONG_CLI_TOKEN to avoid shell history leaks)
    #[arg(long, global = true, value_name = "TOKEN")]
    pub token: Option<String>,
    /// Read the bearer token from a file (leading/trailing whitespace trimmed)
    #[arg(long = "token-file", global = true, value_name = "PATH")]
    pub token_file: Option<PathBuf>,
    /// Runtime bootstrap JSON file overriding automatic discovery
    #[arg(long, global = true, value_name = "PATH")]
    pub bootstrap: Option<PathBuf>,
    /// Pretty-print JSON output
    #[arg(long, global = true)]
    pub pretty: bool,
    /// Request/WebSocket timeout in milliseconds
    #[arg(
        long = "timeout-ms",
        global = true,
        default_value_t = 15_000,
        value_name = "MS"
    )]
    pub timeout_ms: u64,
    #[command(subcommand)]
    pub command: Command,
}

#[derive(Debug, Subcommand)]
pub enum Command {
    /// Collect discovery info and verify connectivity/authentication (get_app_version, get_proxy_status)
    Doctor,
    /// Collect version, system, proxy, intercept and project info
    Info,
    /// Invoke a raw bridge command with a JSON object of arguments
    Invoke(InvokeArgs),
    /// List bridge capabilities from GET /capabilities
    Commands(CommandsArgs),
    /// Show the full capability schema or one command entry
    Schema(SchemaArgs),
    /// Inspect captured requests
    Requests(RequestsArgs),
    /// Control the MITM proxy
    Proxy(ProxyArgs),
    /// Control request interception
    Intercept(InterceptArgs),
    /// Replay requests and inspect replay history
    Replay(ReplayArgs),
    /// Inspect the site map
    Site(SiteArgs),
    /// Read or save target scope
    Scope(ScopeArgs),
    /// Validate, test, run and transfer pipelines
    Pipeline(PipelineArgs),
    /// Stream bridge events over WebSocket as NDJSON
    Watch(WatchArgs),
}

#[derive(Debug, Args)]
pub struct InvokeArgs {
    /// Bridge command name (e.g. get_project_info)
    pub command: String,
    /// Arguments as inline JSON object, @file, or - for stdin (default {})
    #[arg(long, value_name = "JSON|@FILE|-")]
    pub args: Option<String>,
}

#[derive(Debug, Args)]
pub struct CommandsArgs {
    /// Only include commands with this exact category
    #[arg(long, value_name = "CATEGORY")]
    pub category: Option<String>,
}

#[derive(Debug, Args)]
pub struct SchemaArgs {
    /// Command name; omit to print the full capabilities document
    pub command: Option<String>,
}

#[derive(Debug, Args)]
pub struct RequestsArgs {
    #[command(subcommand)]
    pub command: RequestsCommand,
}

#[derive(Debug, Subcommand)]
pub enum RequestsCommand {
    /// List captured requests (get_requests)
    List {
        /// Maximum number of requests
        #[arg(long, default_value_t = 50)]
        limit: i64,
        /// Offset into the result set
        #[arg(long, default_value_t = 0)]
        offset: i64,
    },
    /// Get one request by id (get_request)
    Get {
        /// Request id
        #[arg(long)]
        id: i64,
    },
    /// Get capture statistics (get_statistics)
    Stats,
    /// Clear all captured requests (clear_requests)
    Clear,
    /// Delete requests by comma-separated ids (delete_requests)
    Delete {
        /// Comma-separated request ids
        #[arg(long, value_name = "ID1,ID2")]
        ids: String,
    },
    /// Filter requests by ids with a filter config (filter_requests)
    Filter {
        /// Operation id correlating the filter run
        #[arg(long = "operation-id", value_name = "ID")]
        operation_id: String,
        /// Comma-separated candidate request ids
        #[arg(long, value_name = "ID1,ID2")]
        ids: String,
        /// Filter config JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        config: String,
    },
}

#[derive(Debug, Args)]
pub struct ProxyArgs {
    #[command(subcommand)]
    pub command: ProxyCommand,
}

#[derive(Debug, Subcommand)]
pub enum ProxyCommand {
    /// Get proxy status (get_proxy_status)
    Status,
    /// Start the proxy (start_proxy)
    Start {
        /// Optional port override
        #[arg(long)]
        port: Option<u16>,
    },
    /// Stop the proxy (stop_proxy)
    Stop,
    /// Restart the proxy (restart_proxy)
    Restart {
        /// Optional port override
        #[arg(long)]
        port: Option<u16>,
    },
    /// Get proxy listener config (get_proxy_config)
    Config,
}

#[derive(Debug, Args)]
pub struct InterceptArgs {
    #[command(subcommand)]
    pub command: InterceptCommand,
}

#[derive(Debug, Subcommand)]
pub enum InterceptCommand {
    /// Get intercept status (get_intercept_status)
    Status,
    /// Enable interception (enable_intercept)
    Enable,
    /// Disable interception (disable_intercept)
    Disable,
    /// List queued intercepted requests (get_intercept_queue; takes no parameters)
    Queue,
    /// Forward one queued interception (forward_intercepted_request)
    Forward {
        /// Intercepted request id
        #[arg(long = "request-id", value_name = "ID")]
        request_id: String,
        /// Pass bodyDecoded=true/false; bare `--body-decoded` means true
        #[arg(
            long = "body-decoded",
            value_name = "BOOL",
            action = clap::ArgAction::Set,
            num_args = 0..=1,
            default_missing_value = "true",
            value_parser = clap::value_parser!(bool)
        )]
        body_decoded: Option<bool>,
    },
    /// Drop one queued interception (drop_intercepted_request)
    Drop {
        /// Intercepted request id
        #[arg(long = "request-id", value_name = "ID")]
        request_id: String,
    },
    /// Modify one queued interception (modify_intercepted_request)
    Modify {
        /// Intercepted request id
        #[arg(long = "request-id", value_name = "ID")]
        request_id: String,
        /// Modification object (inline, @file, or -): fields like headers/body/content_type; headers replaces the full header map
        #[arg(long, value_name = "JSON|@FILE|-")]
        modifications: String,
    },
    /// Get intercept config (get_intercept_config)
    Config,
}

#[derive(Debug, Args)]
pub struct ReplayArgs {
    #[command(subcommand)]
    pub command: ReplayCommand,
}

#[derive(Debug, Subcommand)]
pub enum ReplayCommand {
    /// Replay a request (replay_request)
    Request {
        /// Flat request object (inline, @file, or -): method/url/headers/body/timeout (do NOT wrap in request_data)
        #[arg(long, value_name = "JSON|@FILE|-")]
        data: String,
    },
    /// List replay history (get_replay_history)
    History {
        /// Maximum number of records
        #[arg(long, default_value_t = 50)]
        limit: i64,
        /// Offset into the result set
        #[arg(long, default_value_t = 0)]
        offset: i64,
    },
}

#[derive(Debug, Args)]
pub struct SiteArgs {
    #[command(subcommand)]
    pub command: SiteCommand,
}

#[derive(Debug, Subcommand)]
pub enum SiteCommand {
    /// List site map hosts (list_site_map)
    Map,
    /// List site map requests for a host (list_site_map_requests)
    Requests {
        /// Host name
        #[arg(long)]
        host: String,
        /// Optional path prefix filter
        #[arg(long = "path-prefix", value_name = "PREFIX")]
        path_prefix: Option<String>,
        /// Maximum number of entries
        #[arg(long, default_value_t = 100)]
        limit: i64,
    },
}

#[derive(Debug, Args)]
pub struct ScopeArgs {
    #[command(subcommand)]
    pub command: ScopeCommand,
}

#[derive(Debug, Subcommand)]
pub enum ScopeCommand {
    /// Read target scope (get_scope)
    Get,
    /// Save target scope (save_scope)
    Save {
        /// Scope config JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        config: String,
    },
}

#[derive(Debug, Args)]
pub struct WatchArgs {
    /// Comma-separated event names to include (default: all events including debug:ready)
    #[arg(long, value_delimiter = ',', value_name = "NAME1,NAME2")]
    pub event: Vec<String>,
    /// Stop after emitting N matching events (exit 0)
    #[arg(long, value_name = "N")]
    pub max: Option<usize>,
}
