#!/usr/bin/env bash
# Compila o núcleo em Rust para WebAssembly e coloca o resultado em /wasm (na raiz do site).
# Requer: rustup target add wasm32-unknown-unknown  e  cargo install wasm-bindgen-cli --version 0.2.100
set -euo pipefail
cd "$(dirname "$0")"
cargo test --quiet
cargo build --release --target wasm32-unknown-unknown
wasm-bindgen --target web --no-typescript --out-dir ../../wasm target/wasm32-unknown-unknown/release/investimentos.wasm
echo "Pronto: wasm/investimentos.js e wasm/investimentos_bg.wasm atualizados."
