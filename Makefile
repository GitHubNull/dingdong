.PHONY: help dev dev-frontend build test clean install lint fmt type-check check-size verify bench bench-quick bench-shop bench-shop-quick ws-e2e-build ws-e2e

# Default target
help:
	@echo "Available commands:"
	@echo "  make dev          - Start Tauri development mode"
	@echo "  make dev-frontend - Start frontend dev server only"
	@echo "  make build        - Build Linux .deb with Tauri"
	@echo "  make test         - Run Rust and frontend tests"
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

install:
	@echo "Installing dependencies..."
	cd frontend && pnpm install
	cd frontend/src-tauri && cargo fetch

dev:
	@echo "Starting Tauri development mode..."
	cd frontend && pnpm tauri dev

dev-frontend:
	@echo "Starting frontend dev server only..."
	cd frontend && pnpm run dev

build:
	@echo "Building Tauri Linux package..."
	cd frontend && pnpm tauri build --bundles deb

test:
	@echo "Running tests..."
	cd frontend/src-tauri && cargo test
	cd frontend && pnpm exec vitest run --passWithNoTests

clean:
	@echo "Cleaning build artifacts..."
	rm -rf frontend/src-tauri/target frontend/dist

lint:
	@echo "Running linters..."
	cd frontend/src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings
	cd frontend && pnpm run lint

fmt:
	cd frontend/src-tauri && cargo fmt

type-check:
	@echo "Running type checks..."
	cd frontend && pnpm run type-check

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
	cd frontend && pnpm build
	cd frontend/src-tauri && cargo build
	cd tools/perf-shop/frontend && pnpm build
	cargo build --release --manifest-path tools/perf-shop/server/Cargo.toml --bin dingdong-perf-shop --bin ws-probe

ws-e2e:
	@if [ -z "$$DISPLAY" ]; then echo "ws-e2e 需要 DISPLAY（桌面会话）"; exit 3; fi
	node scripts/ws-e2e.mjs $(ARGS)
