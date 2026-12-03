#!/usr/bin/env bash
# (Re)start the x402 service + Pinggy tunnel. Prints the fresh public URLs.
# URLs change on every restart; the tunnel expires 60 min after start
# (Pinggy free tier). Re-run after any VM restart (which kills both).
set -e
cd "$(dirname "$0")"
export PATH="$HOME/workspace/tools/node-v22.23.5-linux-x64/bin:$PATH"

# stop previous instances
[ -f server.pid ] && kill "$(cat server.pid)" 2>/dev/null || true
[ -f pinggy.pid ] && kill "$(cat pinggy.pid)" 2>/dev/null || true
pkill -f "[s]sh -i $HOME/.ssh/pinggy_key" 2>/dev/null || true
sleep 1

# --- server ---
nohup node server.js > server.log 2>&1 &
echo $! > server.pid
for _ in $(seq 1 20); do
  curl -fs -m 5 http://localhost:4021/health >/dev/null 2>&1 && break
  sleep 1
done
curl -fs -m 5 http://localhost:4021/health >/dev/null || { echo "server failed to start"; tail -5 server.log; exit 1; }
echo "server up: http://localhost:4021"

# --- tunnel ---
# Pinggy only prints its URLs when the ssh session has a PTY, so run it
# under `script`. Correct free host is free.pinggy.io (user qr), key auth
# with the throwaway key ~/.ssh/pinggy_key. Direct SSH is reset by the
# egress proxy; go through it with a socat ProxyCommand.
proxy_auth=$(echo "$https_proxy" | sed -E 's#.*://([^@]+)@.*#\1#')
: > pinggy.log
TERM=xterm nohup script -qec "ssh -i $HOME/.ssh/pinggy_key -o ProxyCommand=\"socat - PROXY:hatch-egress-proxy:%h:%p,proxyport=3128,proxyauth=$proxy_auth\" -p 443 -R0:127.0.0.1:4021 -L4300:127.0.0.1:4300 -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -o ServerAliveCountMax=3 qr@free.pinggy.io" pinggy.log > /dev/null 2>&1 &
echo $! > pinggy.pid

for _ in $(seq 1 30); do
  grep -qo "https://[a-z0-9-]*\.run\.pinggy-free\.link" pinggy.log 2>/dev/null && break
  sleep 1
done
echo "public URLs:"
grep -o "https://[a-z0-9-]*\.run\.pinggy-free\.link" pinggy.log | sort -u
grep -o "https://[a-z0-9-]*\.free\.pinggy\.net" pinggy.log | sort -u
echo "tunnel expires 60 min after start; re-run ./start.sh to renew (URLs will change)."
