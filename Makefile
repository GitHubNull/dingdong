.PHONY: help dev dev-frontend build cli mcp test clean install lint fmt type-check check-size verify bench bench-quick bench-shop bench-shop-quick ws-e2e-build ws-e2e

# Default target
help:
	@echo "Available commands:"
	@echo "  make dev          - Start Tauri development mode"
	@echo "  make dev-frontend - Start frontend dev server only"
	@echo "  make build        - Build Linux .deb with Tauri"
	@echo "  make cli          - Build dingdong-cli release binary"
	@echo "  make mcp          - Build dingdong-mcp release binary (MCP stdio server)"
	@echo "  make test         - Run Rust, CLI and frontend tests"
	@echo "  make clean        - Clean build artifacts"
	@echo "  make install      - Install dependencies"
	@echo "  make lint         - Run cargo fmt/clippy + eslint"
	@echo "  make fmt          - Format Rust code"
	@echo "  make type-check   - Run TypeScript type checks"
	@echo "  make check-size   - Enforce source file size limits"
	@echo "  make verify       - Run all gates"
	@echo "  make bench        - Run 3-run proxy E2E benchmark (synthetic origin)"
	@echo "  make bench-quick  - Run a short proxy benchmark smoke test"
	@echo "  make bench-shop   - Run 3-run benchmark against perf-shop e-commerce target"
	@echo "  make bench-shop-quick - Short perf-shop benchmark smoke test"
	@echo "  make ws-e2e-build - Build debug app, perf-shop and ws-probe for WS E2E"
	@echo "  make ws-e2e       - Run WebSocket E2E against the real shop target (needs DISPLAY)"

# Tauri CLI 默认只识别 frontend 同级的 src-tauri；后端位于 src/backend，须经 TAURI_APP_PATH 显式定位。
install:
	@echo "Installing dependencies..."
	cd src/frontend && pnpm install
	cd src/backend && cargo fetch
	cd src/cli && cargo fetch

dev:
	@echo "Starting Tauri development mode..."
	cd src/frontend && TAURI_APP_PATH=../backend pnpm tauri dev

dev-frontend:
	@echo "Starting frontend dev server only..."
	cd src/frontend && pnpm run dev

build:
	@echo "Building Tauri Linux package..."
	cd src/frontend && TAURI_APP_PATH=../backend pnpm tauri build --bundles deb

cli:
	@echo "Building dingdong-cli..."
	cd src/cli && cargo build --release --bin dingdong-cli

mcp:
	@echo "Building dingdong-mcp..."
	cd src/cli && cargo build --release --bin dingdong-mcp

test:
	@echo "Running tests..."
	cd src/backend && cargo test
	cd src/cli && cargo test
	cd src/frontend && pnpm exec vitest run --passWithNoTests

clean:
	@echo "Cleaning build artifacts..."
	rm -rf src/backend/target src/cli/target src/frontend/dist

lint:
	@echo "Running linters..."
	cd src/backend && cargo fmt --check && cargo clippy --all-targets -- -D warnings
	cd src/cli && cargo fmt --check && cargo clippy --all-targets -- -D warnings
	cd src/frontend && pnpm run lint
	cd src/frontend && pnpm run icons:check

fmt:
	cd src/backend && cargo fmt
	cd src/cli && cargo fmt

type-check:
	@echo "Running type checks..."
	cd src/frontend && pnpm run type-check

check-size:
	node scripts/check-file-length.mjs

verify: type-check lint check-size test
	@echo "All gates passed."

bench:
	node scripts/bench-proxy.mjs --runs 3 $(ARGS)

bench-quick:
	node scripts/bench-proxy.mjs --runs 1 --duration 5 --warmup 2 --baseline-duration 3 $(ARGS)

bench-shop:
	node scripts/bench-shop.mjs --runs 3 $(ARGS)

bench-shop-quick:
	node scripts/bench-shop.mjs --runs 1 --duration 5 --warmup 2 --baseline-duration 3 $(ARGS)

ws-e2e-build:
	@echo "Building WebSocket E2E binaries..."
	cd src/frontend && pnpm build
	cd src/backend && cargo build
	cd tools/perf-shop/frontend && pnpm build
	cargo build --release --manifest-path tools/perf-shop/server/Cargo.toml --bin dingdong-perf-shop --bin ws-probe

ws-e2e:
	@if [ -z "$$DISPLAY" ]; then echo "ws-e2e 需要 DISPLAY（桌面会话）"; exit 3; fi
	node scripts/ws-e2e.mjs $(ARGS)
