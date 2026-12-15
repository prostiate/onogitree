# OnoGitTree Makefile
# High-Performance Cross-Platform Multi-Repository Git GUI (Windows 10/11, macOS, Linux/Ubuntu)

UNAME_S := $(shell uname -s 2>/dev/null || echo Windows)
GOPATH ?= $(shell go env GOPATH 2>/dev/null || echo $(HOME)/go)
PNPM ?= $(shell command -v pnpm 2>/dev/null || echo $(HOME)/.local/share/pnpm/bin/pnpm)
WAILS ?= $(shell command -v wails 2>/dev/null || echo $(GOPATH)/bin/wails)

ifeq ($(UNAME_S),Linux)
  WAILS_TAGS ?= webkit2_41
  WAILS_TAG_FLAGS := -tags "$(WAILS_TAGS)"
else
  WAILS_TAGS ?=
  WAILS_TAG_FLAGS :=
endif

ifneq ($(OS),Windows_NT)
  export PATH := $(PATH):$(GOPATH)/bin:$(HOME)/go/bin:$(HOME)/.local/share/pnpm/bin:$(HOME)/.bun/bin:/opt/homebrew/bin:/usr/local/bin
endif

.PHONY: all dev build build-linux build-macos build-windows build-windows-arm64 test test-backend test-frontend check lint clean help setup-ubuntu setup-macos setup-windows

all: build

help:
	@echo "OnoGitTree Build & Development Commands (Windows 10/11, macOS, Linux/Ubuntu):"
	@echo "  make dev                 - Start live development server with HMR"
	@echo "  make build               - Build production desktop binary for current OS"
	@echo "  make build-linux         - Build Linux/Ubuntu (amd64, webkit2_41)"
	@echo "  make build-macos         - Build macOS Universal (.app, arm64 + amd64)"
	@echo "  make build-windows       - Build Windows 10/11 (amd64 .exe)"
	@echo "  make build-windows-arm64 - Build Windows 11 ARM64 (.exe)"
	@echo "  make test                - Run all backend (Go) and frontend (Vitest) unit tests"
	@echo "  make check               - Run TypeScript strict type-check and Go vet"
	@echo "  make clean               - Remove build artifacts and temporary binaries"
	@echo "  make setup-ubuntu        - Show Ubuntu/Linux system prerequisites"
	@echo "  make setup-macos         - Show macOS system prerequisites"
	@echo "  make setup-windows       - Show Windows 10/11 system prerequisites"

setup-ubuntu:
	@echo "Run the following command to install required Linux GTK/WebKit dev headers:"
	@echo "sudo apt-get update && sudo apt-get install -y pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev"

setup-macos:
	@echo "Install Xcode Command Line Tools, Go, Node.js, pnpm, and Wails v2:"
	@echo "xcode-select --install && go install github.com/wailsapp/wails/v2/cmd/wails@latest"

setup-windows:
	@echo "Install Go, Node.js, pnpm, WebView2 Runtime (preinstalled on Win11), and Wails v2:"
	@echo "go install github.com/wailsapp/wails/v2/cmd/wails@latest"

dev:
	@echo "🚀 Starting OnoGitTree in development mode ($(UNAME_S))..."
	$(WAILS) dev $(WAILS_TAG_FLAGS)

build:
	@echo "📦 Building production frontend and desktop binary ($(UNAME_S))..."
	cd frontend && $(PNPM) build
	$(WAILS) build -s $(WAILS_TAG_FLAGS)

build-linux:
	@echo "📦 Building OnoGitTree for Linux (amd64)..."
	cd frontend && $(PNPM) build
	$(WAILS) build -s -platform linux/amd64 -tags "webkit2_41"

build-macos:
	@echo "📦 Building OnoGitTree for macOS (universal)..."
	cd frontend && $(PNPM) build
	$(WAILS) build -s -platform darwin/universal

build-windows:
	@echo "📦 Building OnoGitTree for Windows 10/11 (amd64)..."
	cd frontend && $(PNPM) build
	$(WAILS) build -s -platform windows/amd64

build-windows-arm64:
	@echo "📦 Building OnoGitTree for Windows 11 (arm64)..."
	cd frontend && $(PNPM) build
	$(WAILS) build -s -platform windows/arm64

test: test-backend test-frontend
	@echo "✅ All tests passed successfully!"

test-backend:
	@echo "🧪 Running Go backend unit tests with race detection..."
	go test -v -race ./backend/...

test-frontend:
	@echo "🧪 Running SolidJS frontend unit tests with Vitest..."
	cd frontend && $(PNPM) test

check:
	@echo "🔍 Running strict TypeScript check..."
	cd frontend && $(PNPM) check
	@echo "🔍 Running Go vet..."
	go vet ./...

clean:
	@echo "🧹 Cleaning build artifacts..."
	rm -rf build/bin/
	rm -rf frontend/dist/
