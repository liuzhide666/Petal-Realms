set -euo pipefail
root=$PWD
qa="$root/.qa-c150"
base=4ee28c38e06ff19f42018876d2bfac51b18e4a9d
b=15ef75f596a4c1020eaf83fa082a4cd53e24a409
scratch="$RUNNER_TEMP/petal-c150-tree"
git worktree add --detach "$scratch" "$base"
cd "$scratch"
test "$(git rev-parse HEAD^{tree})" = c40738ee4c17680dba2f29e2cd0f83434d9a4222
cat "$qa"/runtime.part.* > "$RUNNER_TEMP/runtime.patch.gz"
echo "714c93b1b1cf33674ba22b8a65bc09ea23083bb09502b0f4b3d84918d01d7232  $RUNNER_TEMP/runtime.patch.gz" | sha256sum -c
gzip -dc "$RUNNER_TEMP/runtime.patch.gz" | git apply --index
projected=$(git write-tree)
test "$(git rev-parse "$projected:site")" = 94b8e63c83fc5841a062e17fd870356cc867d59b
test "$(git rev-parse "$projected:scripts/verify-v20-long-software.sh")" = 8ad872c6c74496d0036f38c4c78344909eff3a43
test "$(git rev-parse "$projected:scripts/benchmark-frame-cadence.mjs")" = c0c3d0456f63315df51bb45da6d7e468a7d34c5f
test "$(git mktree --missing < "$qa/scripts.proof")" = b70bd38df62b7418a7da26fad20ad8c79cd44cf2
test "$(git mktree --missing < "$qa/root.proof")" = ceabac4854350dd98a6f7f412a29122aeb868ec8
test "$(git hash-object -w -t commit "$qa/candidate.commit")" = "$b"
test "$(git rev-parse "$b:site")" = "$(git rev-parse "$projected:site")"
for name in verify-v20-long-software.sh benchmark-frame-cadence.mjs; do
 test "$(git rev-parse "$b:scripts/$name")" = "$(git rev-parse "$projected:scripts/$name")"
done
kit="$RUNNER_TEMP/petal-kit"
npm install --prefix "$kit" --no-audit --no-fund --ignore-scripts --save-exact playwright@1.58.0 @sparticuz/chromium@143.0.4
ln -s "$kit/node_modules" node_modules
export PETAL_CHROMIUM
PETAL_CHROMIUM=$(node -e 'require(process.argv[1]).executablePath().then(console.log)' "$kit/node_modules/@sparticuz/chromium")
sha256sum "$PETAL_CHROMIUM" scripts/benchmark-frame-cadence.mjs scripts/verify-v20-long-software.sh
# Identical runtime bytes, extracted directly from each verified site subtree.
# The withheld non-runtime subtrees are committed only by hash; do not traverse them.
python3 - <<'PY'
from pathlib import Path
src=Path('scripts/verify-v20-long-software.sh').read_text()
old='archive "$v" site|tar'
assert src.count(old)==1
Path('qa-gate.sh').write_text(src.replace(old,'archive --prefix=site/ "$v:site"|tar'))
PY
bash qa-gate.sh "$scratch" "$base" "$b" "$RUNNER_TEMP/petal-c150-evidence"
