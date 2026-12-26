//! Pipeline subcommand argument definitions.

use clap::{Args, Subcommand, ValueEnum};

#[derive(Debug, Args)]
pub struct PipelineArgs {
    #[command(subcommand)]
    pub command: PipelineCommand,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum DirectionArg {
    Request,
    Response,
}

impl DirectionArg {
    pub fn as_str(self) -> &'static str {
        match self {
            DirectionArg::Request => "request",
            DirectionArg::Response => "response",
        }
    }
}

#[derive(Debug, Args)]
pub struct PipelineCommon {
    /// Raw invoke args object (inline JSON, @file, or -); cannot be combined with convenience flags
    #[arg(long, value_name = "JSON|@FILE|-")]
    pub args: Option<String>,
}

#[derive(Debug, Subcommand)]
pub enum PipelineCommand {
    /// Validate a pipeline config (pipeline_validate)
    Validate {
        #[command(flatten)]
        common: PipelineCommon,
        /// Pipeline config JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        config: Option<String>,
    },
    /// Test-run a graph against a sample message (pipeline_test_run)
    ///
    /// The `input` object contains {graph, direction, method, url, bodyBase64,
    /// statusCode?, headers?, scripts?}. Use --args for full control.
    Test {
        #[command(flatten)]
        common: PipelineCommon,
        /// Graph JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        graph: Option<String>,
        /// Direction: request (default) or response
        #[arg(long, value_enum, value_name = "DIRECTION")]
        direction: Option<DirectionArg>,
        /// HTTP method for the sample message
        #[arg(long)]
        method: Option<String>,
        /// URL for the sample message
        #[arg(long)]
        url: Option<String>,
        /// Base64 body for the sample message (defaults to empty)
        #[arg(long = "body-base64", value_name = "BASE64")]
        body_base64: Option<String>,
        /// Response status code for the sample message
        #[arg(long = "status-code", value_name = "CODE")]
        status_code: Option<u16>,
        /// Headers JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        headers: Option<String>,
        /// Draft script library JSON array (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        scripts: Option<String>,
    },
    /// Trigger an inject node and its downstream subgraph (pipeline_inject_run)
    ///
    /// The `input` object contains {graph, nodeId, scripts?}. Use --args for full control.
    Run {
        #[command(flatten)]
        common: PipelineCommon,
        /// Graph JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        graph: Option<String>,
        /// Inject node id to trigger
        #[arg(long = "node-id", value_name = "ID")]
        node_id: Option<String>,
        /// Draft script library JSON array (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        scripts: Option<String>,
    },
    /// Enable or disable pipeline trace events (pipeline_set_trace)
    Trace {
        #[command(flatten)]
        common: PipelineCommon,
        /// Enable (true) or disable (false)
        #[arg(
            long,
            value_name = "BOOL",
            action = clap::ArgAction::Set,
            value_parser = clap::value_parser!(bool)
        )]
        enabled: Option<bool>,
    },
    /// Export a graph or full config to YAML (pipeline_export_yaml)
    Export {
        #[command(flatten)]
        common: PipelineCommon,
        /// Pipeline config JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        config: Option<String>,
        /// Export kind: graph or config
        #[arg(long, value_name = "KIND")]
        kind: Option<String>,
        /// Graph id (required when kind=graph)
        #[arg(long = "graph-id", value_name = "ID")]
        graph_id: Option<String>,
    },
    /// Import YAML into the current pipeline config (pipeline_import_yaml)
    ///
    /// The args object contains {yaml, current, mode?}. Use --args for full control.
    Import {
        #[command(flatten)]
        common: PipelineCommon,
        /// YAML text, @file, or - for stdin
        #[arg(long, value_name = "YAML|@FILE|-")]
        yaml: Option<String>,
        /// Current pipeline config JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        current: Option<String>,
        /// Import mode for full config: merge (default) or replace
        #[arg(long, value_name = "MODE")]
        mode: Option<String>,
    },
    /// Manually run a saved manual graph on a captured request (pipeline_manual_run)
    ///
    /// The `input` object contains {requestId, side, graphId}. Use --args for full control.
    Manual {
        #[command(flatten)]
        common: PipelineCommon,
        /// Request id (positive integer)
        #[arg(long = "request-id", value_name = "ID")]
        request_id: Option<i64>,
        /// Side: request or response
        #[arg(long, value_enum, value_name = "SIDE")]
        side: Option<DirectionArg>,
        /// Saved manual graph id
        #[arg(long = "graph-id", value_name = "ID")]
        graph_id: Option<String>,
    },
    /// Compile-test a Go script definition (pipeline_compile_script)
    CompileScript {
        #[command(flatten)]
        common: PipelineCommon,
        /// Go script definition JSON object (inline, @file, or -)
        #[arg(long, value_name = "JSON|@FILE|-")]
        script: Option<String>,
    },
    /// Check whether the Go toolchain is available (pipeline_go_available)
    GoAvailable {
        #[command(flatten)]
        common: PipelineCommon,
    },
}
