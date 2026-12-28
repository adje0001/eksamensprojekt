#!/usr/bin/env bash
# Checks a production deploy (docker-compose.prod.yml). See docs/deploy.md.
#
# From your own computer:          scripts/verify-prod.sh <server-address>
# On the server, in the repo folder: sudo scripts/verify-prod.sh --on-server
#
# Prints OK or FAIL per check and exits with 1 if any check failed.
set -uo pipefail

failures=0

# check "<description>" <command...>: OK if the command succeeds
check() {
  local description=$1
  shift
  if "$@" >/dev/null 2>&1; then
    echo "OK    $description"
  else
    echo "FAIL  $description"
    failures=$((failures + 1))
  fi
}

# Succeeds if nothing answers on <host> <port> within 3 seconds.
# UFW drops the packets (no reply), so nc must give up on the connection itself.
# macOS nc ignores -w while connecting and would wait about 75 seconds: it needs -G.
port_closed() {
  local timeout=(-w 3)
  [ "$(uname)" = "Darwin" ] && timeout=(-G 3)
  ! nc -z "${timeout[@]}" "$1" "$2"
}

# Succeeds if http:// answers with a redirect to the same address on https://
redirects_to_https() {
  local location
  location=$(curl -s -o /dev/null --max-time 10 -w '%{redirect_url}' "http://$1/login")
  [ "$location" = "https://$1/login" ]
}

from_outside() {
  local host=$1
  echo "Checks from outside the server"
  # curl checks the certificate by default (no -k), so these fail on a self-signed one
  check "web app answers on https://<server>/login with a valid certificate" \
    curl -sf -o /dev/null --max-time 10 "https://$host/login"
  check "API answers on https://<server>/api/health" \
    curl -sf -o /dev/null --max-time 10 "https://$host/api/health"
  check "http:// redirects to https://" redirects_to_https "$host"
  check "Postgres (5432) is not reachable from outside" port_closed "$host" 5432
  check "API and web (3000) are not reachable from outside" port_closed "$host" 3000
}

on_server() {
  cd "$(dirname "$0")/.." || exit 1
  local compose=(docker compose -f docker-compose.prod.yml)

  # psql as <role> inside the db container. Prints only the value (-tA).
  sql() {
    "${compose[@]}" exec -T db psql -U "$1" -d chatapp -v ON_ERROR_STOP=1 -tA -c "$2"
  }
  # Succeeds only if chat_app is refused because it does not own the table.
  # Any other error (e.g. the table is missing) does not count as a pass.
  drop_is_denied() {
    local output
    output=$(sql chat_app "DROP TABLE messages" 2>&1)
    [[ $output == *"must be owner of table messages"* ]]
  }
  # The query must succeed too: empty output from a failed query proves nothing
  no_claude_ro() {
    local out
    out=$(sql postgres "SELECT 1 FROM pg_roles WHERE rolname = 'claude_ro'") && [ -z "$out" ]
  }
  # Succeeds if the service's container has no ports published on the host at all
  no_published_ports() {
    local id
    id=$("${compose[@]}" ps -q "$1") && [ -n "$id" ] &&
      [ "$(docker inspect --format '{{len .HostConfig.PortBindings}}' "$id")" = "0" ]
  }
  all_running() {
    [ "$("${compose[@]}" ps --status running --services | sort | tr '\n' ' ')" = "api caddy db web " ]
  }
  # Succeeds if the only ports published on the host are caddy's 80 and 443
  only_caddy_ports() {
    local id ports
    id=$("${compose[@]}" ps -q caddy) && [ -n "$id" ] || return 1
    # One port per line, sorted: docker inspect does not promise an order
    ports=$(docker inspect --format '{{range $port, $_ := .HostConfig.PortBindings}}{{$port}}{{"\n"}}{{end}}' "$id" |
      sort | xargs)
    [ "$ports" = "443/tcp 80/tcp" ]
  }

  echo "Checks on the server"
  check "db, api, web and caddy are running" all_running
  check "web reaches the API over the Docker network" \
    "${compose[@]}" exec -T web wget -qO- http://api:3000/health
  check "chat_app can read data" sql chat_app "SELECT count(*) FROM users"
  check "chat_app cannot drop a table (least privilege)" drop_is_denied
  check "dev-only role claude_ro does not exist" no_claude_ro
  check "db publishes no ports" no_published_ports db
  check "api publishes no ports" no_published_ports api
  check "web publishes no ports" no_published_ports web
  check "caddy publishes only 80 and 443" only_caddy_ports
}

case "${1:-}" in
  "") echo "Usage: $0 <server-address> | --on-server" >&2; exit 2 ;;
  --on-server) on_server ;;
  *) from_outside "$1" ;;
esac

echo
if [ "$failures" -eq 0 ]; then
  echo "All checks passed"
else
  echo "$failures check(s) failed"
  exit 1
fi
