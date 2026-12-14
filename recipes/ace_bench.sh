#!/usr/bin/env bash
# Time ACE Music V1 Flash songs through the documented local HTTP API and append one JSON
# line per song. It never starts, stops or reconfigures the service: launch it yourself
# with the configuration under test (see content/ace-music-flash.md, section 9).
#
#   recipes/ace_bench.sh LABEL "CAPTION" [LYRICS_FILE|-] [DURATION] [SEEDS] [EXTRA_JSON]
#
#   recipes/ace_bench.sh staged-4bit "Instrumental jazz trio" - 180 "42 43 44"
#   recipes/ace_bench.sh fi-kaamos "Nordic indie pop, Finnish male lead" songs/kaamos.txt 180 "42"
#   recipes/ace_bench.sh whole "Instrumental synthwave" - 180 "42" '{"streaming": false}'
#
# Output: bench/ace-results.jsonl (BENCH_OUT overrides). Requires curl, jq and a running
# service. Untested on an M5 Pro: treat the first run as a check of the script itself.
set -euo pipefail

label=${1:?label}; caption=${2:?caption}; lyrics_file=${3:--}
duration=${4:-180}; seeds=${5:-42}; extra=${6:-'{}'}
out=${BENCH_OUT:-bench/ace-results.jsonl}
mkdir -p "$(dirname "$out")" songs
ACE=${ACE:-$(acemusic ps --json | jq -r '.host // empty')}
[ -n "$ACE" ] || { echo "No running service (acemusic service start ...)" >&2; exit 1; }

swap_mb() { sysctl -n vm.swapusage 2>/dev/null | sed -E 's/.*used = ([0-9.]+)M.*/\1/' || echo null; }
lyrics=""
[ "$lyrics_file" != "-" ] && lyrics=$(cat "$lyrics_file")

cores=$(system_profiler SPDisplaysDataType 2>/dev/null | awk -F': ' '/Total Number of Cores/{print $2; exit}' || true)
host=$(jq -n \
  --arg chip "$(sysctl -n machdep.cpu.brand_string 2>/dev/null || uname -m)" \
  --arg macos "$(sw_vers -productVersion 2>/dev/null || uname -r)" \
  --arg cli "$(acemusic --version 2>/dev/null || echo unknown)" \
  --arg cores "$cores" \
  '{chip:$chip, macos:$macos, cli:$cli, gpu_cores:($cores | tonumber? // null)}')
launch=$(curl -fsS "$ACE/api/launch" || echo null)
info=$(curl -fsS "$ACE/api/info" | jq '{lm_backend, flash_precision, audio_backend, audio_device, warmup_seconds}')
config=$(curl -fsS "$ACE/api/service/config" || echo null)

for seed in $seeds; do
  body=$(jq -n --arg c "$caption" --arg l "$lyrics" --argjson d "$duration" \
    --argjson s "$seed" --argjson x "$extra" \
    '{caption:$c, lyrics:$l, duration:$d, seed:$s} + $x')
  swap0=$(swap_mb); t0=$(date +%s)
  id=$(curl -fsS -X POST "$ACE/api/sessions" -H 'Content-Type: application/json' -d "$body" | jq -er .id)
  seq=0; events='[]'
  while :; do
    page=$(curl -fsS "$ACE/api/sessions/$id/events?since=$seq")
    events=$(jq -c --argjson p "$page" '. + $p.events' <<<"$events")
    seq=$(jq --argjson s "$seq" '[.events[].seq] | max // $s' <<<"$page")
    status=$(jq -r .status <<<"$page")
    case $status in complete|failed|stopped|paused) break;; esac
    sleep 1
  done
  wall=$(( $(date +%s) - t0 )); swap1=$(swap_mb)
  curl -fsS "$ACE/api/sessions/$id/flac" -o "songs/bench-$label-$seed.flac" || true
  jq -nc --arg label "$label" --arg id "$id" --arg status "$status" \
    --argjson seed "$seed" --argjson req "$duration" --argjson wall "$wall" \
    --arg swap0 "$swap0" --arg swap1 "$swap1" --argjson ev "$events" \
    --argjson host "$host" --argjson launch "$launch" --argjson info "$info" \
    --argjson config "$config" --argjson extra "$extra" '
    def first_of(e): ([$ev[] | select(.event == e)] | first);
    {date: (now | todate), label: $label, id: $id, status: $status, seed: $seed,
     requested_s: $req, extra: $extra, wall_s: $wall,
     audio_s: (([$ev[] | select(.event == "audio") | .end] | max // 0) / 48000),
     first_audio_s: (first_of("first_pcm").elapsed // null),
     done_s: ([$ev[] | .elapsed // empty] | max // null),
     stages: [$ev[] | select(.event == "stage_end") | {stage, tokens, seconds}],
     dit_windows: [$ev[] | select(.event == "dit") | .seconds],
     decoder_windows: [$ev[] | select(.event == "decoder") | .seconds],
     plan: (first_of("metadata").metadata // null),
     swap_mb_before: $swap0, swap_mb_after: $swap1,
     host: $host, launch: $launch, info: $info, service_config: $config,
     errors: [$ev[] | select(.event == "error" or .event == "warning") | .message]}' >>"$out"
  echo "$label seed=$seed status=$status -> $out"
done
