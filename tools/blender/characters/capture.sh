#!/usr/bin/env bash
# From game/ after npm run build: ../tools/blender/characters/capture.sh /tmp/crew [part...]
# Every part starts its own server and browser, so they run at the same time.
set -uo pipefail
out=$1; shift
parts=("$@"); [[ ${#parts[@]} -gt 0 ]] || parts=(start crowd heroes horde boss motion maps)
here=$(dirname "$0")
mkdir -p "$out"
pids=()
for part in "${parts[@]}"; do
  PORT=0 node "$here/check.mjs" "$out" "$part" >"$out/$part.log" 2>&1 &
  pids+=($!)
done
failed=0
for i in "${!pids[@]}"; do
  wait "${pids[$i]}" || { failed=1; echo "${parts[$i]} failed"; tail -5 "$out/${parts[$i]}.log"; }
done
exit $failed
