#!/usr/bin/env bash
# Run on the Pi after the services are up. Walks the main paths; audio should actually play.
# Usage: scripts/smoke_test.sh [base_url] [token]
set -u
BASE="${1:-http://localhost:8000}/api"
AUTH=()
[ -n "${2:-}" ] && AUTH=(-H "Authorization: Bearer $2")

call() { # method path [json]
  echo; echo "== $1 $2"
  if [ -n "${3:-}" ]; then
    curl -sS -X "$1" "${AUTH[@]}" -H 'Content-Type: application/json' -d "$3" "$BASE$2"
  else
    curl -sS -X "$1" "${AUTH[@]}" "$BASE$2"
  fi
  echo
}

call GET  /now-playing
call GET  /speakers
call GET  "/search?q=lofi+hip+hop&limit=3"
ID=$(curl -sS "${AUTH[@]}" "$BASE/search?q=lofi+hip+hop&limit=1" | python3 -c 'import sys,json; print(json.load(sys.stdin)["results"][0]["id"])')
echo "using video id: $ID"
call POST /play/$ID
sleep 5
call GET  /now-playing
call POST /pause
call POST /resume
call POST /seek-relative/10
call POST /volume '{"level": 40}'
call POST /repeat '{"mode": "one"}'
call POST /repeat '{"mode": "off"}'
call PUT  /favorites/$ID "{\"track\": {\"id\": \"$ID\", \"title\": \"smoke\"}}"
call POST /tracks/$ID/tags '{"position": 30, "description": "smoke tag"}'
call GET  /favorites
call POST /stop
