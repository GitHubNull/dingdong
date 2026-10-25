.PHONY: help dev build test clean install lint type-check

# Default target
help:
	@echo "Available commands:"
	@echo "  make dev         - Start Wails development mode (hot reload)"
	@echo "  make dev-frontend - Start frontend dev server only (no Go backend)"
	@echo "  make build       - Build production app (wails build)"
	@echo "  make test        - Run all tests"
	@echo "  make clean       - Clean build artifacts"
	@echo "  make install     - Install dependencies"
	@echo "  make lint        - Run linters"
	@echo "  make type-check  - Run TypeScript type checks"

# Install dependencies
install:
	@echo "Installing dependencies..."
	go mod download
	cd frontend && pnpm install

# Development - Wails hot reload
dev:
	@echo "Starting Wails development mode (hot reload)..."
	wails dev

# Frontend-only dev server (no Go backend)
dev-frontend:
	@echo "Starting frontend dev server only..."
	cd frontend && pnpm run dev

# Build production app (must use wails build)
build:
	@echo "Building production app with Wails..."
	wails build

# Run tests
test:
	@echo "Running tests..."
	go test ./...
	cd frontend && pnpm run test

# Clean build artifacts
clean:
	@echo "Cleaning build artifacts..."
	rm -rf build/bin/
	rm -rf frontend/dist/

# Lint code
lint:
	@echo "Running linters..."
	go fmt ./... && go vet ./...
	cd frontend && pnpm run lint

# Type check
type-check:
	@echo "Running type checks..."
	cd frontend && pnpm run type-check