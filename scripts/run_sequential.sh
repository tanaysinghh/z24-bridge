#!/usr/bin/env bash
cd "$(dirname "$0")/.."
MIN_FREE_MB=${MIN_FREE_MB:-3072}

free_mb() {
  powershell -NoProfile -Command "[math]::Floor((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)" | tr -d '\r'
}

wait_for_ram() {
  while true; do
    mb=$(free_mb)
    if [ "$mb" -ge "$MIN_FREE_MB" ]; then return; fi
    echo "$(date +%H:%M:%S) waiting: ${mb} MB free"
    sleep 60
  done
}

for queue in "$@"; do
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    [ -z "$line" ] && continue
    set -- $line
    model=$1; name=$2; shift 2
    if [ -f "docs/results/${name}.json" ]; then echo "skip $name"; continue; fi
    wait_for_ram
    log="logs/${name//\//_}.log"
    echo "$(date +%H:%M:%S) start $name ($(free_mb) MB free)"
    .venv/Scripts/python.exe -m src.train.train_${model} --run-name "$name" "$@" > "$log" 2>&1
    if [ -f "docs/results/${name}.json" ]; then echo "$(date +%H:%M:%S) done $name"; else echo "$(date +%H:%M:%S) FAILED $name: $(tail -1 "$log")"; fi
  done < "$queue"
done
