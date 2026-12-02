#!/usr/bin/env bash
# Lowers the NVIDIA GPU power limit while a local agent (LM Studio) works, and puts the old limit back.
# usage: gpu-power.sh on|off|status
# GPU_POWER_LIMIT (whole watts) comes from the environment or from `.env` in the repository root; empty means no throttling.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
state="${XDG_STATE_HOME:-$HOME/.local/state}/node-webserver-gpu-power"

if [ -z "${GPU_POWER_LIMIT+x}" ] && [ -f "$root/.env" ]; then
  GPU_POWER_LIMIT="$(sed -n 's/^GPU_POWER_LIMIT=//p' "$root/.env" | tail -n 1 | tr -d "\"' ")"
fi
limit="${GPU_POWER_LIMIT:-}"

current() {
  nvidia-smi --query-gpu=power.limit --format=csv,noheader,nounits | head -n 1 | cut -d. -f1
}

set_limit() {
  # sudo gets the terminal, so it can ask for a password
  sudo nvidia-smi -pl "$1" >/dev/null
}

command -v nvidia-smi >/dev/null || { echo "nvidia-smi not found" >&2; exit 1; }

case "${1:-status}" in
  on)
    [ -n "$limit" ] || { echo "GPU_POWER_LIMIT is empty, not throttling"; exit 0; }
    [[ "$limit" =~ ^[1-9][0-9]*$ ]] || { echo "GPU_POWER_LIMIT must be a whole number of watts" >&2; exit 1; }
    # keep the first saved value, so a second `on` does not store the throttled limit as the original
    [ -f "$state" ] || { mkdir -p "$(dirname "$state")"; current > "$state"; }
    set_limit "$limit"
    echo "GPU power limit $(cat "$state") W -> $limit W, run \`gpu-power.sh off\` when the agent is done"
    ;;
  off)
    [ -f "$state" ] || { echo "nothing to restore"; exit 0; }
    set_limit "$(cat "$state")"
    echo "GPU power limit back to $(cat "$state") W"
    rm "$state"
    ;;
  status)
    echo "power limit $(current) W, configured GPU_POWER_LIMIT=${limit:-unset}, original $( [ -f "$state" ] && cat "$state" || echo "not saved")"
    ;;
  *)
    echo "usage: gpu-power.sh on|off|status" >&2
    exit 2
    ;;
esac
