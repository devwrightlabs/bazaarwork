#!/usr/bin/env bash
# Usage: scripts/run-proof.sh <name> <command> [args...]
# Optional: PROOF_DIR (default: <repo>/proof), PROOF_TIMEOUT in seconds (default: 900).
set -u

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <name> <command> [args...]" >&2
  exit 2
fi

name=$1
shift
if [[ ! $name =~ ^[A-Za-z0-9][A-Za-z0-9_-]*$ ]]; then
  echo "Invalid proof name: $name" >&2
  exit 2
fi

root=$(cd -- "$(dirname -- "$0")/.." && pwd)
dir=$(printenv PROOF_DIR || true)
if [[ -z $dir ]]; then dir="$root/proof"; fi
limit=$(printenv PROOF_TIMEOUT || true)
if [[ -z $limit ]]; then limit=900; fi
mkdir -p "$dir" || exit 2

shopt -s nullglob
existing=("$dir"/[0-9][0-9]-"$name".log)
if [[ $name =~ ^[0-9][0-9]- ]]; then
  log="$dir/$name.log"
elif (( ${#existing[@]} > 0 )); then
  log=${existing[0]}
else
  max=0
  for file in "$dir"/[0-9][0-9]-*.log; do
    base=$(basename -- "$file")
    number=$((10#${base:0:2}))
    if (( number > max )); then max=$number; fi
  done
  printf -v prefix '%02d' $((max + 1))
  log="$dir/$prefix-$name.log"
fi

cd "$root" || exit 2

timeout --kill-after=10s "$limit" "$@" 2>&1 | tee "$log"
codes=("${PIPESTATUS[@]}")
code=${codes[0]}
if [[ $code -eq 0 && ${codes[1]} -ne 0 ]]; then
  code=${codes[1]}
fi

if [[ -s $log && -n $(tail -c 1 "$log") ]]; then
  printf '\n' >> "$log"
fi
printf 'EXIT=%s\n' "$code" >> "$log"
printf 'EXIT=%s\n' "$code"
exit "$code"
