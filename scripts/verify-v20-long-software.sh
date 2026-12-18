#!/usr/bin/env bash
set -euo pipefail
repo=${1:?candidate repo};A=${2:?official SHA};B=${3:?locked candidate SHA};out=${4:?out}
test "$A" != "$B";test "$(git -C "$repo" rev-parse "$A")" = "$A";test "$(git -C "$repo" rev-parse "$B")" = "$B"
test -s "$repo/scripts/benchmark-frame-cadence.mjs";test -d "$repo/node_modules"
mkdir -p "$out"/{A,B,run}
for c in A B;do v=${!c};git -C "$repo" archive "$v" site|tar -x -C "$out/$c";done
git -C "$repo" show "$B:scripts/benchmark-frame-cadence.mjs" >"$out/run/benchmark-frame-cadence.mjs"
ln -s "$repo/node_modules" "$out/run/node_modules"
printf 'BASE %s\nCANDIDATE %s\n' "$A" "$B" >"$out/SHA.txt"
sha256sum "$out/run/benchmark-frame-cadence.mjs" >"$out/SCRIPT.sha256"
boot(){ sha256sum /proc/sys/kernel/random/boot_id|cut -d' ' -f1; }
boot >"$out/BOOT_ID_HASH.txt"
printf 'protocol=ABA after boundary permutation: A,B,B,A,A,B; seed=520; actors=168; low; mobile390x844; DPR2; software chromium; only this harness; 90 seconds prep and 1200 seconds sampled per round; require measured >=1199.5s\n' >"$out/PROTOCOL.txt"
printf 'P95<=40ms and P99<=67ms per candidate round; each paired P95/P99 ratio<=1.20; all six exact seeded start fingerprint equal; browser source/engine pinned; no errors/death/actor drops or >2% gameplay time loss; monitor shared environment, no claim of physical or guaranteed hardware reservation. Boot hash change or competing known heavyweight invalidates.\n' >>"$out/PROTOCOL.txt"
printf 'Initial UTC ';date -u '+%FT%TZ';printf 'nproc ';nproc
printf 'Preflight UTC epoch load1 runnable kernelcpu_user_ticks ...\n' >"$out/HOST_PREFLIGHT.tsv"
# Require six quiet host readings first. Software work only, not a hardware reservation.
for i in 1 2 3 4 5 6;do
 printf '%s\t%s\t%s\n' "$(date +%s)" "$(cat /proc/loadavg)" "$(head -n1 /proc/stat)" >>"$out/HOST_PREFLIGHT.tsv";sleep 5
done
python - "$out/HOST_PREFLIGHT.tsv" <<'PY'
import os,sys
rows=[s.split('\t') for s in open(sys.argv[1]).read().splitlines()[1:]]
assert len(rows)==6
cores=os.cpu_count()
assert max(float(s[1].split()[0]) for s in rows)<cores*.50, 'host preflight load not quiet'
a,b=[list(map(int,r[2].split()[1:9])) for r in [rows[0],rows[-1]]]
inc=[y-x for x,y in zip(a,b)]
assert sum(inc)>0 and ((inc[3]+inc[4])/sum(inc))>=.75,'host preflight CPU not quiet'
print('Preflight host quiet: CPU idle>=75%, load1 below 50% visible cores')
PY
export TMPDIR="${TMPDIR:-/tmp}" PETAL_CHROMIUM="${PETAL_CHROMIUM:-/tmp/chromium}"
unset CODEX_PRIMARY_RUNTIME_NODE_MODULES
mon(){
 while :;do printf '%s\t%s\t%s\t%s\n' "$(date +%s)" "$(cat /proc/loadavg)" "$(head -n1 /proc/stat)" "$(boot)";sleep 15;done
}
mon >"$out/HOST_DURING.tsv" & monitor=$!
trap 'kill "$monitor" 2>/dev/null || true' EXIT
printf 'started\t%s\n' "$(date -u '+%FT%TZ')" >"$out/STATE.tsv"
i=0
for side in A B B A A B;do
 ((++i));test "$(boot)" = "$(cat "$out/BOOT_ID_HASH.txt")"
 name=$(printf 'round-%02d-%s' "$i" "$side")
 printf 'round-start\t%s\t%s\n' "$name" "$(date -u '+%FT%TZ')" |tee -a "$out/STATE.tsv"
 env PETAL_BENCH_CHECKOUT="$out/$side" PETAL_BENCH_ACTORS=168 PETAL_BENCH_QUALITY=low PETAL_BENCH_SEED=520 PETAL_BENCH_WARMUP_SECONDS=90 PETAL_BENCH_SAMPLE_SECONDS=1200 PETAL_BENCH_VIEWPORT=mobile PETAL_BENCH_OUTPUT="$out/$name.json" node "$out/run/benchmark-frame-cadence.mjs" |tee "$out/$name.log"
 sha256sum "$out/$name.json" >>"$out/RAW_SHA.txt"
 printf 'round-end\t%s\t%s\n' "$name" "$(date -u '+%FT%TZ')" |tee -a "$out/STATE.tsv"
done
test "$(boot)" = "$(cat "$out/BOOT_ID_HASH.txt")"
python - "$out" <<'PY'
from pathlib import Path
import json,sys,statistics
d=Path(sys.argv[1]); rounds=[]
for p in sorted(d.glob('round-*.json')):
 x=json.loads(p.read_text());rounds.append({'name':p.stem,'side':p.stem[-1], 'p95':x['frames']['p95'],'p99':x['frames']['p99'],'wall':x['wallSeconds'],'identity':x['initialSha256'],'script':x['sourceSha256'],'frames':x['frames']['count'],'browser':x['browser'],'errors':x['errors'],'samples':len(x['samples']),'actors':x['count'],'died':x['dead'],'maxDeviation':x['progressLoss']})
maxload=max(float(row.split('\t')[1].split()[0]) for row in (d/'HOST_DURING.tsv').read_text().splitlines())
same=len({r['identity'] for r in rounds})==1 and len({r['browser'] for r in rounds})==1
durations=len(rounds)==6 and all(r['wall']>=1199.5 and r['frames']>0 and r['samples']>=119 and r['actors']==168 and r['maxDeviation'] is not None and abs(r['maxDeviation'])<=.02 and not r['died'] and not r['errors'] for r in rounds)
pairs=[]
for i in (0,2,4):
 a=next(r for r in rounds[i:i+2] if r['side']=='A');b=next(r for r in rounds[i:i+2] if r['side']=='B')
 pairs.append({'a':a['name'],'b':b['name'],'p95ratio':b['p95']/a['p95'],'p99ratio':b['p99']/a['p99'],'absolute':b['p95']<=40 and b['p99']<=67})
gate=all(x['absolute'] and x['p95ratio']<=1.2 and x['p99ratio']<=1.2 for x in pairs)
res={'scope':'six monitored headless software runs; not physical devices','rounds':rounds,'sameFixture':same,'durationOK':durations,'pairs':pairs,'frameGate':gate,'maxHostLoad1':maxload,'qualifiedMetrics':durations and same and gate,'exclusiveSignoff':False,'note':'Host-process interference and hardware exclusivity require separate review.'}
(d/'SUMMARY.json').write_text(json.dumps(res,indent=2)+'\n')
print(json.dumps({k:v for k,v in res.items() if k not in ['rounds','pairs']}))
PY
printf 'all-rounds-complete\t%s\n' "$(date -u '+%FT%TZ')" >>"$out/STATE.tsv"
