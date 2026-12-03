// End-to-end test client for the x402 summary service.
// Usage: PAYER_KEY_FILE=../worker-hedera.json node client-test.js <baseUrl> [path]
// Payer: worker account (0.0.11709993, 10 HBAR, faucet-funded). Never the user's MetaMask.
import { wrapFetchWithPayment } from "@x402/fetch";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { createClientHederaSigner, PrivateKey } from "@x402/hedera";
import fs from "node:fs";

const base = process.argv[2];
const path = process.argv[3] || "/summary?address=0x92BE1901f229eE8a84e5B47D0F8b3f2dA0d32A7a";
if (!base) {
  console.error("Usage: PAYER_KEY_FILE=../worker-hedera.json node client-test.js <baseUrl> [path]");
  process.exit(2);
}
const keyFile = process.env.PAYER_KEY_FILE;
if (!keyFile) {
  console.error("Set PAYER_KEY_FILE to a local test key json (worker-hedera.json / deployer-hedera.json).");
  process.exit(2);
}
const payer = JSON.parse(fs.readFileSync(keyFile, "utf8"));

// Resolve the payer's Hedera account id from its EVM address.
const accRes = await fetch(`https://testnet.mirrornode.hedera.com/api/v1/accounts/${payer.address}`);
if (!accRes.ok) throw new Error(`Mirror Node account lookup failed: ${accRes.status}`);
const acc = await accRes.json();
console.log(`payer: ${payer.address} -> ${acc.account}, balance ${(acc.balance.balance / 1e8).toFixed(4)} HBAR`);

const signer = createClientHederaSigner(
  acc.account,
  PrivateKey.fromStringECDSA(payer.privateKey),
  { network: "hedera:testnet" },
);

const client = new x402Client()
  .register("hedera:*", new ExactHederaScheme(signer))
  // HBAR is not a default asset: opt in, cap = the price (0.01 HBAR = 1,000,000 tinybars).
  .setSpendControls({
    allowedAssets: [{ network: "hedera:testnet", asset: "0.0.0", maxAmountPerPayment: "1000000" }],
  });

const fetchWithPayment = wrapFetchWithPayment(fetch, client);
const httpClient = new x402HTTPClient(client);

const url = `${base.replace(/\/$/, "")}${path}`;
console.log(`GET ${url}`);
const t0 = Date.now();
const res = await fetchWithPayment(url);
console.log(`status: ${res.status} (${Date.now() - t0} ms)`);
const body = await res.text();
console.log("body:", body);
try {
  const settle = httpClient.getPaymentSettleResponse((name) => res.headers.get(name));
  console.log("settlement:", JSON.stringify(settle, null, 2));
} catch (e) {
  console.log("settlement header parse failed:", e.message);
}
if (!res.ok) process.exit(1);
