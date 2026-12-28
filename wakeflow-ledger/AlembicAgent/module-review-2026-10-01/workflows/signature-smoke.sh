#!/bin/zsh
# 在临时目录构建并跑公开面签名/导入检查；不触碰仓库 dist/（宿主正在使用）。
set -e
R=$(cd "$(dirname "$0")/../.." && pwd)
S=$(mktemp -d /tmp/agent-sigsmoke.XXXXXX)
mkdir -p "$S/config" "$S/scripts"
cp "$R/package.json" "$S/"
cp "$R"/config/agent-public-api-*.json "$S/config/"
cp "$R/scripts/smoke-agent-public-signatures.mjs" "$R/scripts/smoke-agent-public-imports.mjs" "$S/scripts/"
ln -s "$R/node_modules" "$S/node_modules"
cd "$R" && node node_modules/typescript/bin/tsc -p tsconfig.json --outDir "$S/dist"
cd "$S" && node scripts/smoke-agent-public-signatures.mjs && node scripts/smoke-agent-public-imports.mjs | tail -1
rm -rf "$S"
