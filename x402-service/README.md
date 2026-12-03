# x402 HashScan summary service (Hedera testnet)

Pay-per-call service built for ETHGlobal Agentic Markets (D1 afternoon).
Give it a Hedera testnet address or transaction hash, it returns a short
HashScan summary + link. **0.01 HBAR per call, via x402** (exact scheme,
`hedera:testnet`, asset `0.0.0` HBAR). Facilitator: hosted Blocky402 testnet
(`https://api.testnet.blocky402.com`, fee payer `0.0.7162784`, x402 v2).

- Public URL (Pinggy free tunnel, **expires 60 min after start, new URL on
  every restart — see `pinggy.log`**):
  - https://idmtb-2606-54c1-1-6f--4fa-e.run.pinggy-free.link
  - https://jaews-2606-54c1-1-6f--4fa-e.free.pinggy.net
  - (restarted 2026-12-03 ~16:03 CST: the 15:36 VM restart killed the service + tunnel and the link was dead ~25 min before anyone noticed; tunnel expires ~17:02 — re-run `start.sh` after any VM restart, and verify the public URL yourself before reporting it live)
- Price: 0.01 HBAR = 1,000,000 tinybars per call.
- Payee (receives the payments): deployer account `0.0.11709853`
  (EVM `0x92BE1901f229eE8a84e5B47D0F8b3f2dA0d32A7a`).
- Endpoints: `GET /` (service info), `GET /health` (free),
  `GET /demo` (free — a real summary of the deployer account, no payment),
  `GET /summary?address=0x...` or `?address=0.0.x` or `?tx=0x...` (paid).

## How it works

Express + `@x402/express` `paymentMiddleware`. No payment header → 402 with
`PAYMENT-REQUIRED`. With a `PAYMENT-SIGNATURE` header the middleware calls
Blocky402 `/verify` then `/settle`; only on success does the handler run and
return the summary. The resource server holds no keys. Summaries come from
the Hedera testnet Mirror Node. Every paid call is appended to
`payments.jsonl` with the settlement receipt (`PAYMENT-RESPONSE`).

## Verified end-to-end (2026-12-03)

Payer: worker account `0.0.11709993` (faucet-funded, 10 HBAR).

1. Localhost test: `GET /summary?address=0x92BE…` → 200, summary of the
   deployer account. Settlement tx
   `0.0.7162784-1796278579-201153581` (SUCCESS, worker −0.01 HBAR,
   deployer +0.01 HBAR, fee paid by facilitator `0.0.7162784`).
2. Public-tunnel test: `GET /summary?tx=0xe8618b65…` (AgentJobBoard deploy
   tx) → 200, summary returned. Settlement tx
   `0.0.7162784-1796279314-198580483` (SUCCESS, same amounts).
   HashScan: https://hashscan.io/testnet/transaction/0.0.7162784-1796279314-198580483

Deployer balance after both tests: ~3.033 HBAR (3.013 + 0.01 + 0.01).

## Known gotchas (learned the hard way)

- **Payer must be a completed (non-hollow) account.** The worker was funded
  by the faucet as a hollow account (`key: null`); Blocky402 `/verify`
  rejected its first payment with
  `invalid_exact_hedera_payload_signature_invalid` because there was no
  on-ledger key to check the signature against. Fix: one tiny relay
  transfer FROM the worker (0.001 HBAR to the deployer, tx
  `0xe51d3b1e7ff5830b66b6eaf5460d12893e0eb80b6281cac90619eb02fe2042c7`)
  completed the account (Mirror Node then showed an ECDSA_SECP256K1 key).
  After that, x402 payments verify fine. Any future payer funded only by
  the faucet needs the same one-time completion transfer first.
- **Do NOT fund fresh addresses via the hashio relay.** Transfers to new
  EVM addresses fail with `INSUFFICIENT_GAS` and burn ~0.5–1 HBAR each
  (D1 deploy lesson). Faucet claims are the way to fund new accounts.
- **Blocky402 `/verify` once took 26 s** (first call, likely cold start);
  normally ~1 s. The middleware's 90 s verify timeout is fine.
- **Pinggy needs a PTY to print its URLs.** Plain `ssh -N` connects the
  tunnel but never prints the public URL. Run it under `script -qec`
  (see `start.sh`) so the banner lands in `pinggy.log`. Correct host is
  `free.pinggy.io` (not `a.pinggy.io`), user `qr`, key auth (throwaway key
  `~/.ssh/pinggy_key`). The egress proxy resets direct SSH; the tunnel
  must go through it via `socat` ProxyCommand (see `start.sh`).
- **cloudflared quick tunnel does not work here**: its TLS handshake to
  `api.trycloudflare.com` fails through the egress proxy
  (`tls: first record does not look like a TLS handshake`).
- **localtunnel hangs silently** here (no URL printed in 60 s+).
- The `PAYMENT-RESPONSE` header is set by the middleware *after* the
  handler runs (it buffers the response, then settles), so the ledger
  record is written in a `res.on("finish")` handler, not in the route.

## Run / restart

```bash
./start.sh   # starts server (port 4021) + Pinggy tunnel, prints new URLs
```

`start.sh` kills any previous server/tunnel, restarts both, waits for the
Pinggy banner, and prints the fresh public URLs. The URLs change on every
restart — update the Discord outreach post with the current one. The
tunnel expires 60 minutes after start (Pinggy free tier); the VM also
restarts roughly every 2 hours, which kills both processes.

## Files

- `server.js` — the service (Express + @x402/express + Blocky402).
- `client-test.js` — paid end-to-end test client. Usage:
  `PAYER_KEY_FILE=../worker-hedera.json node client-test.js <baseUrl> [path]`
  (payer key JSON lives in `work/*.json`, never in the repo).
- `complete-worker.js` — one-off: completes a faucet-funded hollow account
  with a tiny relay transfer (see gotchas above).
- `payments.jsonl` — append-only ledger of paid calls (local only).
- `start.sh` — (re)start server + tunnel, print fresh URLs.
- `server.log`, `pinggy.log`, `cloudflared.log`, `localtunnel.log` — runtime logs.
  ⚠️ `pinggy.log` contains the egress-proxy credential in its `script`
  header line (the `proxyauth=` value) — local only, never share or commit it.

No private keys in this directory or in the repo. Keys live in
`work/deployer-hedera.json`, `work/poster-hedera.json`,
`work/worker-hedera.json` (mode 600, outside the repo).
