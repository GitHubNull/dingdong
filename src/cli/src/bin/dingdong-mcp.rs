//! `dingdong-mcp`: MCP stdio server wrapping the Dingdong bridge control plane.

use std::path::PathBuf;
use std::time::Duration;

use clap::Parser;
use dingdong_cli::discovery::{Env, Overrides};
use dingdong_cli::error::CliError;
use dingdong_cli::mcp::bridge::HttpBridge;
use dingdong_cli::mcp::{Server, ServerConfig};

const AFTER_HELP: &str = "\
MCP stdio server for the Dingdong desktop bridge (AI agent automation).

Speaks newline-delimited JSON-RPC 2.0 on stdin/stdout (MCP protocol 2025-06-18).
Every bridge command from GET /capabilities is exposed as an MCP tool; the built-in
`events_tail` tool collects bridge WebSocket events for a fixed window.

Discovery (same as dingdong-cli):
  endpoint: --endpoint/-e > DINGDONG_CLI_ENDPOINT > runtime bootstrap file > http://127.0.0.1:1421
  token: --token > --token-file > DINGDONG_CLI_TOKEN > DINGDONG_CLI_TOKEN_FILE > runtime token

Example MCP client config:
  {\"mcpServers\": {\"dingdong\": {\"command\": \"dingdong-mcp\"}}}";

/// MCP stdio server wrapping the Dingdong bridge control plane.
#[derive(Debug, Parser)]
#[command(
    name = "dingdong-mcp",
    version,
    about = "MCP stdio server for Dingdong HTTP(S) proxy capture, intercept and replay",
    after_help = AFTER_HELP,
    color = clap::ColorChoice::Never
)]
struct McpCli {
    /// Bridge endpoint base URL (e.g. http://127.0.0.1:1421)
    #[arg(short = 'e', long, value_name = "URL")]
    endpoint: Option<String>,
    /// Bearer token (prefer --token-file or DINGDONG_CLI_TOKEN)
    #[arg(long, value_name = "TOKEN")]
    token: Option<String>,
    /// Read the bearer token from a file
    #[arg(long = "token-file", value_name = "PATH")]
    token_file: Option<PathBuf>,
    /// Runtime bootstrap JSON file overriding automatic discovery
    #[arg(long, value_name = "PATH")]
    bootstrap: Option<PathBuf>,
    /// Request/WebSocket timeout in milliseconds
    #[arg(long = "timeout-ms", default_value_t = 15_000, value_name = "MS")]
    timeout_ms: u64,
    /// Only expose tools from these categories (comma-separated)
    #[arg(long, value_name = "CSV", value_delimiter = ',')]
    category: Vec<String>,
    /// Exclude these command/tool names (comma-separated)
    #[arg(long, value_name = "CSV", value_delimiter = ',')]
    exclude: Vec<String>,
    /// Truncate tool result text beyond this many bytes
    #[arg(long = "max-result-bytes", default_value_t = 64 * 1024, value_name = "BYTES")]
    max_result_bytes: usize,
    /// Do not expose the built-in events_tail tool
    #[arg(long = "no-events")]
    no_events: bool,
}

fn main() {
    std::process::exit(run());
}

fn run() -> i32 {
    let cli = McpCli::parse();
    if cli.timeout_ms == 0 {
        eprintln!("error: --timeout-ms must be greater than 0");
        return 2;
    }
    if cli.max_result_bytes == 0 {
        eprintln!("error: --max-result-bytes must be greater than 0");
        return 2;
    }
    let runtime = match tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(error) => {
            eprintln!("error: failed to initialize async runtime: {error}");
            return 1;
        }
    };
    runtime.block_on(async move {
        let overrides = Overrides {
            endpoint: cli.endpoint,
            token: cli.token,
            token_file: cli.token_file,
            bootstrap: cli.bootstrap,
        };
        let bridge = HttpBridge::new(
            overrides,
            Env::from_process(),
            std::env::current_dir().unwrap_or_else(|_| PathBuf::from(".")),
            Duration::from_millis(cli.timeout_ms),
        );
        let config = ServerConfig {
            server_name: "dingdong-mcp".to_string(),
            server_version: env!("CARGO_PKG_VERSION").to_string(),
            categories: cli.category,
            exclude: cli.exclude,
            max_result_bytes: cli.max_result_bytes,
            events: !cli.no_events,
        };
        let server = Server::new(bridge, config);
        let stdin = tokio::io::BufReader::new(tokio::io::stdin());
        let stdout = tokio::io::stdout();
        if let Err(error) = dingdong_cli::mcp::run(&server, stdin, stdout).await {
            let cli_error: CliError = error;
            eprintln!("error: {}: {}", cli_error.code, cli_error.message);
            return cli_error.exit_code();
        }
        0
    })
}
