// x402 pay-per-call HashScan summary service — Hedera testnet
// ETHGlobal Agentic Markets, D1 afternoon.
// Service: give it a Hedera testnet address (0x... or 0.0.x) or a tx hash,
// it returns a short HashScan summary + link. 0.01 HBAR per call via x402.
// Payee: deployer account 0.0.11709853. Facilitator: hosted Blocky402 testnet.
// No keys in this service: the resource server never signs anything.
import express from "express";
import fs from "node:fs";
import { paymentMiddleware } from "@x402/express";
import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { ExactHederaScheme } from "@x402/hedera/exact/server";

const PAY_TO = "0.0.11709853"; // deployer Hedera account (EVM 0x92BE1901f229eE8a84e5B47D0F8b3f2dA0d32A7a)
const PRICE_TINYBARS = "1000000"; // 0.01 HBAR
const FACILITATOR_URL = "https://api.testnet.blocky402.com";
const MIRROR = "https://testnet.mirrornode.hedera.com/api/v1";
const HASHSCAN = "https://hashscan.io/testnet";
const PORT = Number(process.env.PORT || 4021);
const LEDGER = new URL("./payments.jsonl", import.meta.url);

const facilitator = new HTTPFacilitatorClient({ url: FACILITATOR_URL });
const server = new x402ResourceServer(facilitator).register(
  "hedera:*",
  new ExactHederaScheme(),
);

const app = express();
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    service: "Agent Job Board — HashScan summary (Hedera testnet)",
    price: "0.01 HBAR per call, via x402 (exact scheme, hedera:testnet, asset 0.0.0)",
    payTo: PAY_TO,
    usage: "GET /summary?address=0x... (or 0.0.x) — or — GET /summary?tx=0x... (tx hash)",
    example: "/summary?address=0x92BE1901f229eE8a84e5B47D0F8b3f2dA0d32A7a",
    health: "/health",
    repo: "https://github.com/nasemskll/agent-job-board-hedera",
    note: "Testnet only. Every payment settles on-chain; verify on HashScan.",
  });
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, network: "hedera:testnet", priceTinybars: PRICE_TINYBARS, payTo: PAY_TO });
});

// Paid endpoint. The middleware answers 402, then verify + settle via Blocky402.
app.use(
  paymentMiddleware(
    {
      "GET /summary": {
        accepts: {
          scheme: "exact",
          network: "hedera:testnet",
          payTo: PAY_TO,
          price: { amount: PRICE_TINYBARS, asset: "0.0.0" },
        },
        description: "Short HashScan summary for a Hedera testnet address or transaction. 0.01 HBAR per call.",
      },
    },
    server,
  ),
);

function hbar(tinybars) {
  return (Number(tinybars) / 1e8).toFixed(8).replace(/\.?0+$/, "");
}

async function mirror(path) {
  const r = await fetch(`${MIRROR}${path}`, { headers: { accept: "application/json" } });
  if (!r.ok) return null;
  return r.json();
}

async function buildSummary(input) {
  const isTxHash = /^0x[0-9a-fA-F]{64}$/.test(input);
  const isTxId = /^\d+\.\d+\.\d+-\d+-\d+$/.test(input);
  const isAddress = /^0x[0-9a-fA-F]{40}$/.test(input) || /^0\.0\.\d+$/.test(input);

  if (isTxHash || isTxId) {
    // EVM hash -> contract result; consensus tx id -> transaction record
    const result = isTxHash
      ? await mirror(`/contracts/results/${input}`)
      : await mirror(`/transactions/${input}`);
    if (!result) {
      return { type: "transaction", found: false, summary: `Transaction ${input} not found on Hedera testnet Mirror Node (yet).`, hashscanUrl: null };
    }
    const txId = result.transaction_id || result.hash || input;
    const status = result.result || result.status || (result.failed === false ? "SUCCESS" : result.failed ? "FAILED" : "unknown");
    const contractId = result.contract_id || result.entity_id || null;
    const gasUsed = result.gas_used ?? null;
    const created = result.created_contract_ids?.length ? result.created_contract_ids : null;
    const lines = [
      `Transaction ${txId} on Hedera testnet: ${status}.`,
      contractId ? `Contract: ${contractId}.` : "",
      gasUsed !== null ? `Gas used: ${gasUsed}.` : "",
      created ? `Created contracts: ${created.join(", ")}.` : "",
      result.function_parameters ? "" : "",
    ].filter(Boolean);
    return {
      type: "transaction",
      found: true,
      txId,
      status,
      contractId,
      gasUsed,
      summary: lines.join(" "),
      hashscanUrl: `${HASHSCAN}/transaction/${txId}`,
    };
  }

  if (isAddress) {
    const acct = await mirror(`/accounts/${input}`);
    if (!acct) {
      return { type: "account", found: false, summary: `Account ${input} not found on Hedera testnet Mirror Node (yet).`, hashscanUrl: null };
    }
    const recent = await mirror(`/transactions?account.id=${acct.account}&limit=3&order=desc`);
    const n = recent?.transactions?.length ?? 0;
    const last = n ? recent.transactions[0] : null;
    const created = acct.created_timestamp ? new Date(Number(acct.created_timestamp.split(".")[0]) * 1000).toISOString().slice(0, 10) : "unknown";
    const lines = [
      `Account ${acct.account} (EVM ${acct.evm_address}) on Hedera testnet: balance ${hbar(acct.balance?.balance ?? 0)} HBAR, created ${created}.`,
      n ? `Most recent transaction: ${last.transaction_id} (${last.result}, ${last.name}).` : "No transactions recorded yet.",
    ];
    return {
      type: "account",
      found: true,
      accountId: acct.account,
      evmAddress: acct.evm_address,
      balanceHbar: hbar(acct.balance?.balance ?? 0),
      summary: lines.join(" "),
      hashscanUrl: `${HASHSCAN}/account/${acct.account}`,
    };
  }

  return null; // not a recognized input
}

app.get("/summary", async (req, res) => {
  const input = String(req.query.address || req.query.tx || "").trim();
  if (!input) {
    return res.status(400).json({ error: "Pass ?address=0x... (or 0.0.x) or ?tx=0x... (transaction hash)." });
  }
  let out;
  try {
    out = await buildSummary(input);
  } catch (e) {
    console.error("summary error:", e);
    return res.status(502).json({ error: `Mirror Node lookup failed: ${e.message}` });
  }
  if (!out) {
    return res.status(400).json({ error: "Unrecognized input. Use a 0x address, a 0.0.x account id, or a 0x transaction hash." });
  }
  // The middleware settles AFTER this handler runs (it buffers the response
  // and calls processSettlement with the buffered body), so the
  // PAYMENT-RESPONSE header only exists once the response finishes.
  // Record the call then, with the settlement receipt attached.
  const record = {
    at: new Date().toISOString(),
    input,
    type: out.type,
    found: out.found,
    hashscanUrl: out.hashscanUrl,
  };
  res.on("finish", () => {
    try {
      const pr = res.getHeader("PAYMENT-RESPONSE") || res.getHeader("payment-response") || null;
      fs.appendFileSync(LEDGER, JSON.stringify({ ...record, paymentResponse: pr ? String(pr) : null }) + "\n");
    } catch (e) {
      console.error("ledger write failed:", e);
    }
  });
  res.json({ ...out, price: "0.01 HBAR", paidTo: PAY_TO });
});

await server.initialize(); // pulls fee-payer from Blocky402 /supported
app.listen(PORT, "0.0.0.0", () => {
  console.log(`x402 HashScan summary service listening on :${PORT}`);
  console.log(`payTo=${PAY_TO} price=0.01 HBAR network=hedera:testnet facilitator=${FACILITATOR_URL}`);
});
