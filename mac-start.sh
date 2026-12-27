#!/usr/bin/env bash

# MainFrame macOS launcher

export PATH="$HOME/.nvm/versions/node/v20.17.0/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

BASE_DIR="$HOME/Documents/Projects/mainframe"

PIDS=()
NAMES=()
CLEANING=0

echo "======================================"
echo "       Starting MainFrame"
echo "======================================"

# Verify dependencies
for cmd in node npm curl pgrep; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
        echo "ERROR: Required command not found: $cmd"
        exit 1
    fi
done

echo "Node: $(node -v)"
echo "npm:  $(npm -v)"

# Verify project directories
for dir in "$BASE_DIR/api" "$BASE_DIR/setup"; do
    if [[ ! -d "$dir" ]]; then
        echo "ERROR: Directory not found: $dir"
        exit 1
    fi
done

# Recursively terminate a process and its descendants
kill_tree() {
    local pid="$1"
    local signal="$2"
    local child

    for child in $(pgrep -P "$pid" 2>/dev/null); do
        kill_tree "$child" "$signal"
    done

    kill -"$signal" "$pid" 2>/dev/null || true
}

# Cleanup all services
cleanup() {
    [[ "$CLEANING" -eq 1 ]] && return
    CLEANING=1

    trap - EXIT INT TERM

    echo
    echo "Shutting down MainFrame..."

    # Graceful shutdown
    for pid in "${PIDS[@]}"; do
        if kill -0 "$pid" 2>/dev/null; then
            kill_tree "$pid" TERM
        fi
    done

    sleep 2

    # Force-kill anything remaining
    for pid in "${PIDS[@]}"; do
        if kill -0 "$pid" 2>/dev/null; then
            kill_tree "$pid" KILL
        fi
    done

    wait 2>/dev/null || true

    echo "All MainFrame services stopped."
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Check whether all running services are healthy
check_services() {
    for i in "${!PIDS[@]}"; do
        if ! kill -0 "${PIDS[$i]}" 2>/dev/null; then
            echo "ERROR: ${NAMES[$i]} process has stopped!"
            return 1
        fi
    done

    return 0
}

# ======================================
# 1. START API
# ======================================

echo
echo "[1/3] Starting API on port 3000..."

(
    cd "$BASE_DIR/api" || exit 1
    exec npm run dev
) &

API_PID=$!
PIDS+=("$API_PID")
NAMES+=("API")

# ======================================
# 2. WAIT FOR API
# ======================================

echo "Waiting for API health check..."

API_READY=0

for ((i=1; i<=30; i++)); do

    if ! kill -0 "$API_PID" 2>/dev/null; then
        echo "ERROR: API process exited unexpectedly."
        exit 1
    fi

    if curl -fsS http://127.0.0.1:3000/api/v1/health >/dev/null 2>&1; then
        API_READY=1
        break
    fi

    echo "API not ready yet ($i/30)..."
    sleep 1
done

if [[ "$API_READY" -ne 1 ]]; then
    echo "ERROR: API failed to become ready within 30 seconds."
    exit 1
fi

echo "API is ready!"

# ======================================
# 3. START SETUP SERVER
# ======================================

echo
echo "[2/3] Starting Setup server on port 4000..."

(
    cd "$BASE_DIR/setup" || exit 1
    exec npm run dev
) &

SETUP_PID=$!
PIDS+=("$SETUP_PID")
NAMES+=("Setup")

# Wait for Setup server process
echo "Waiting for Setup server..."

sleep 2

if ! kill -0 "$SETUP_PID" 2>/dev/null; then
    echo "ERROR: Setup server exited unexpectedly."
    exit 1
fi

# ======================================
# ALL SERVICES RUNNING
# ======================================

echo
echo "======================================"
echo "       MainFrame is running!"
echo "======================================"
echo "API:       http://localhost:3000"
echo "Setup:     http://localhost:4000"
echo "======================================"
echo "Press Ctrl+C to stop all services."

# ======================================
# MONITOR SERVICES
# ======================================

while true; do
    check_services || exit 1
    sleep 1
done