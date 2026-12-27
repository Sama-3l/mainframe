#!/usr/bin/env bash

# Use nvm's Node 22 instead of the system Node (v12)
export PATH="/home/samael/.nvm/versions/node/v22.23.2/bin:$PATH"
echo "Using Node $(node -v)"

BASE_DIR="/home/samael/Documents/Projects/mainframe"
PIDS=()

cleanup() {
  trap - INT TERM EXIT
  echo
  echo "Shutting down all services..."

  for pid in "${PIDS[@]}"; do
    kill -- -"$pid" 2>/dev/null || kill "$pid" 2>/dev/null
  done

  wait 2>/dev/null
}

trap cleanup INT TERM EXIT

# Start API
echo "Starting API on port 3000..."
(cd "$BASE_DIR/api" && exec setsid npm run dev) &
PIDS+=("$!")

# Allow API to initialize before starting setup
sleep 3

# Start setup
echo "Starting setup on port 4000..."
(cd "$BASE_DIR/setup" && exec setsid npm run dev) &
PIDS+=("$!")

echo "All services started. Press Ctrl+C to stop everything."
wait