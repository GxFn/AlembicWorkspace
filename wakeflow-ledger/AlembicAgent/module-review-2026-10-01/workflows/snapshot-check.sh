#!/bin/zsh
# snapshot-check.sh <quick|full> [<file>...] [-- <testfile>...]
# Materialises HEAD plus the given working-tree files into a temp dir (sibling symlink to AlembicCore,
# node_modules symlinked) and validates there, so in-flight edits of other packages never leak in.
# quick: tsc --noEmit + the listed test files.  full: tsc build + biome + every lint:* + validation floor
# + public signature/import smoke + full vitest (failures caused only by the better-sqlite3 ABI mismatch
# are reported as known-environmental and do not fail the run).
set -u
R=$(cd "$(dirname "$0")/../.." && pwd)
MODE=${1:-quick}; shift || true
FILES=(); TESTS=()
while [ $# -gt 0 ]; do
  if [ "$1" = "--" ]; then shift; TESTS=("$@"); break; fi
  FILES+=("$1"); shift
done
T=$(mktemp -d /tmp/agent-snap.XXXXXX)
cleanup() { cd /; rm -rf "$T"; }
trap cleanup EXIT
mkdir -p "$T/AlembicAgent"
ln -s "$(cd "$R/.." && pwd)/AlembicCore" "$T/AlembicCore"
git -C "$R" archive HEAD | tar -x -C "$T/AlembicAgent"
for f in "${FILES[@]}"; do
  if [ -e "$R/$f" ]; then
    mkdir -p "$T/AlembicAgent/$(dirname "$f")"; cp "$R/$f" "$T/AlembicAgent/$f"
  else
    rm -f "$T/AlembicAgent/$f"; echo "### note: $f absent in working tree, removed from snapshot"
  fi
done
ln -s "$R/node_modules" "$T/AlembicAgent/node_modules"
cd "$T/AlembicAgent"
echo "### snapshot: HEAD $(git -C "$R" rev-parse --short HEAD) + ${#FILES[@]} working-tree file(s), mode=$MODE"
overall=0
# 性能门禁对机器负载敏感（第五轮审计确认），在并行运行中会误报并连带阻塞无关包的提交。
# 因此 *-performance.test.ts 与其余测试分开、单线程运行，失败时最多再重试 2 次；三次都失败才算失败。
run_perf() {
  local files=("$@"); [ ${#files[@]} -eq 0 ] && return 0
  local attempt=1
  while [ $attempt -le 3 ]; do
    echo "### perf gates (isolated, attempt $attempt/3): ${files[*]}"
    if npx vitest run --maxWorkers=1 "${files[@]}" > "$T/perf.log" 2>&1; then
      sed "s/\x1b\[[0-9;]*m//g" "$T/perf.log" | grep -E "^ (Test Files|     Tests) " | head -4
      [ $attempt -gt 1 ] && echo "### perf gates passed on attempt $attempt (earlier attempts load-sensitive)"
      return 0
    fi
    sed "s/\x1b\[[0-9;]*m//g" "$T/perf.log" | grep -E "^ FAIL |x HEAD|×" | head -12
    attempt=$((attempt + 1))
  done
  overall=1; echo "### FAILED: perf gates (3 isolated attempts)"
  sed "s/\x1b\[[0-9;]*m//g" "$T/perf.log" | grep -A14 -E "^ FAIL " | head -60
}
run() { local label=$1; shift; echo "### $label"; "$@"; local rc=$?; if [ $rc -ne 0 ]; then overall=1; echo "### FAILED: $label (exit $rc)"; fi; }
if [ "$MODE" = "quick" ]; then
  run "tsc --noEmit" node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit
  # quick lints：全部是秒级的边界与规则检查，让实施者自检时就能看到 layer-contract 等越界，而不是等复查或提交门。
  echo "### quick lints"
  for s in lint:layer-contract lint:implicit-keys lint:doctrine lint:agent-import-boundary lint:core-import-boundary lint:naming lint:provider-neutral-kernel lint:public-api-boundary; do
    run "$s" npm run -s "$s"
  done
  if [ ${#FILES[@]} -gt 0 ]; then
    biome_targets=()
    for f in "${FILES[@]}"; do case "$f" in *.ts|*.mts|*.mjs|*.js|*.json) [ -e "$f" ] && biome_targets+=("$f");; esac; done
    if [ ${#biome_targets[@]} -gt 0 ]; then run "biome (package files)" npx biome check "${biome_targets[@]}"; fi
  fi
  NONPERF=(); PERF=()
  for t in "${TESTS[@]}"; do case "$t" in *-performance.test.ts) PERF+=("$t");; *) NONPERF+=("$t");; esac; done
  if [ ${#NONPERF[@]} -gt 0 ]; then run "vitest selected" npx vitest run --maxWorkers=2 "${NONPERF[@]}"; fi
  run_perf "${PERF[@]}"
else
  run "tsc build" node node_modules/typescript/bin/tsc -p tsconfig.json --outDir dist
  run "biome" npx biome check src scripts test
  for s in lint:agent-import-boundary lint:public-api-boundary lint:core-import-boundary lint:space-edges lint:layer-contract lint:doctrine lint:naming lint:implicit-keys lint:provider-neutral-kernel lint:retired-symbols verify:validation-floor; do
    run "$s" npm run -s "$s"
  done
  run "smoke signatures" node scripts/smoke-agent-public-signatures.mjs
  run "smoke imports" node scripts/smoke-agent-public-imports.mjs
  echo "### vitest full"
  npx vitest run --maxWorkers=3 --reporter=dot --exclude "test/*-performance.test.ts" > "$T/vitest.log" 2>&1; vrc=$?
  sed 's/\x1b\[[0-9;]*m//g' "$T/vitest.log" | grep -E "^ (FAIL|Test Files|     Tests) " | head -60
  if [ $vrc -ne 0 ]; then
    sed 's/\x1b\[[0-9;]*m//g' "$T/vitest.log" | grep -E '^ FAIL  test/' | sort -u > "$T/fails.txt"
    # Known environmental failures (better-sqlite3 built for Node 22) are listed by exact test name in
    # tmp/tools/known-env-failures.txt; only failures outside that baseline count.
    comm -23 "$T/fails.txt" "$R/tmp/tools/known-env-failures.txt" > "$T/newfails.txt"
    known=$(comm -12 "$T/fails.txt" "$R/tmp/tools/known-env-failures.txt" | wc -l | tr -d ' ')
    # 计时类用例（名字含 linear / bounded overhead / within Nx 等）在并行全量测试里对机器负载敏感，会误报并拦住无关包。
    # 失败全部是这类用例时，只把它们所在的测试文件单线程隔离重跑，最多 3 次；任一次全部通过即视为通过并注明。阈值不变，
    # 只要有一条非计时类失败，或隔离重跑三次都失败，仍判失败。
    if [ -s "$T/newfails.txt" ] && ! grep -qviE "linear|bounded overhead|within [0-9.]+x|overhead over|grows|growth|cost stays" "$T/newfails.txt"; then
      tfiles=($(sed -E "s/^ FAIL  (test\/[^ ]+\.test\.ts).*/\1/" "$T/newfails.txt" | sort -u))
      tattempt=1; tpassed=0
      while [ $tattempt -le 3 ]; do
        echo "### timing-sensitive failures only; isolated retry $tattempt/3: ${tfiles[*]}"
        if npx vitest run --maxWorkers=1 "${tfiles[@]}" > "$T/timing.log" 2>&1; then tpassed=1; break; fi
        sed "s/\x1b\[[0-9;]*m//g" "$T/timing.log" | grep -E "^ FAIL " | head -6
        tattempt=$((tattempt + 1))
      done
      if [ $tpassed -eq 1 ]; then echo "### vitest full: timing-sensitive failure(s) passed on isolated retry $tattempt (load-sensitive, thresholds unchanged)"; : > "$T/newfails.txt"; fi
    fi
    if [ ! -s "$T/newfails.txt" ]; then
      echo "### vitest full: $known failing test(s) all in the known better-sqlite3 ABI baseline (environmental, not counted)"
    else
      overall=1; echo "### FAILED: vitest full (exit $vrc; $(wc -l < "$T/newfails.txt" | tr -d ' ') failure(s) outside the environmental baseline, $known known)"
      cat "$T/newfails.txt"
      sed 's/\x1b\[[0-9;]*m//g' "$T/vitest.log" | grep -vE 'NODE_MODULE_VERSION|compiled against|re-compiling|bindings' | grep -A14 -E "^ FAIL " | head -160
    fi
  fi
fi
# 性能门禁只度量脱敏门面与台账入口（src/agent/utils/** 与 src/agent/evidence/**）。本包没有改这些源码、也没有改性能测试时，
# 被测代码与 HEAD 逐字节相同，HEAD 已通过同一门禁；在高负载的并行运行里重跑只会产生误报，所以跳过并注明原因。
if [ "$MODE" != "quick" ]; then
  PERF=(test/*-performance.test.ts(N)); perf_relevant=0
  for f in "${FILES[@]}"; do case "$f" in src/agent/utils/*|src/agent/evidence/*|test/*-performance.test.ts|test/fixtures/redaction-*) perf_relevant=1;; esac; done
  if [ $perf_relevant -eq 1 ]; then run_perf "${PERF[@]}"; else echo "### perf gates skipped: package touches no redaction/evidence source or perf test (measured code identical to HEAD)"; fi
fi
if [ $overall -eq 0 ]; then echo "### SNAPSHOT RESULT: PASS"; else echo "### SNAPSHOT RESULT: FAIL"; fi
exit $overall
