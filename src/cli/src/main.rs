use std::io;

use clap::error::ErrorKind as ClapErrorKind;
use clap::Parser;
use dingdong_cli::args::{Cli, Command};
use dingdong_cli::commands::execute;
use dingdong_cli::discovery::{discover, Env, Overrides};
use dingdong_cli::error::CliError;
use dingdong_cli::output::write_error;

fn main() {
    let code = run();
    std::process::exit(code);
}

fn run() -> i32 {
    let cli = match Cli::try_parse() {
        Ok(cli) => cli,
        Err(error) => {
            if matches!(
                error.kind(),
                ClapErrorKind::DisplayHelp | ClapErrorKind::DisplayVersion
            ) {
                let _ = error.print();
                return 0;
            }
            let message = error.to_string();
            let cli_error = CliError::usage(message.trim().to_string());
            let _ = write_error(&mut io::stderr().lock(), &cli_error);
            return cli_error.exit_code();
        }
    };
    match run_async(cli) {
        Ok(()) => 0,
        Err(error) => {
            let _ = write_error(&mut io::stderr().lock(), &error);
            error.exit_code()
        }
    }
}

fn run_async(cli: Cli) -> Result<(), CliError> {
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .map_err(|error| {
            CliError::connection_failed(format!("failed to initialize async runtime: {error}"))
        })?;
    runtime.block_on(run_command(cli))
}

async fn run_command(cli: Cli) -> Result<(), CliError> {
    if cli.timeout_ms == 0 {
        return Err(CliError::usage("--timeout-ms must be greater than 0"));
    }
    let overrides = Overrides {
        endpoint: cli.endpoint.clone(),
        token: cli.token.clone(),
        token_file: cli.token_file.clone(),
        bootstrap: cli.bootstrap.clone(),
    };
    let env = Env::from_process();
    let cwd = std::env::current_dir().map_err(|error| {
        CliError::connection(
            "discovery_failed",
            format!("failed to resolve current directory: {error}"),
        )
    })?;
    let discovery = discover(&overrides, &env, &cwd)?;

    if matches!(&cli.command, Command::Watch(_)) {
        // Keep stdin untouched for watch; stdout is streamed line by line.
        let stdout = io::stdout();
        let mut stdout_lock = stdout.lock();
        let mut empty_stdin = io::empty();
        return execute(&cli, &discovery, &mut empty_stdin, &mut stdout_lock).await;
    }

    let stdin = io::stdin();
    let mut stdin_lock = stdin.lock();
    let stdout = io::stdout();
    let mut stdout_lock = stdout.lock();
    execute(&cli, &discovery, &mut stdin_lock, &mut stdout_lock).await
}
