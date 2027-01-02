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
max=0
for file in "$dir"/[0-9][0-9]-*.log; do
  base=$(basename -- "$file")
  number=$((10#${base:0:2}))
  if (( number > max )); then max=$number; fi
done
printf -v prefix '%02d' $((max + 1))
if [[ $name =~ ^[0-9][0-9]- ]]; then
  stem=$name
else
  stem="$prefix-$name"
fi
timestamp=$(date -u +%Y%m%dT%H%M%SZ)
attempt=0
# Reserve the file exclusively so existing logs are never overwritten.
while true; do
  if (( attempt == 0 )); then
    log="$dir/$stem-$timestamp.log"
  else
    log="$dir/$stem-$timestamp-$attempt.log"
  fi
  if ( set -o noclobber; : > "$log" ) 2>/dev/null; then
    break
  fi
  if [[ ! -e $log ]]; then
    echo "Unable to create proof log: $log" >&2
    exit 2
  fi
  attempt=$((attempt + 1))
done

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
