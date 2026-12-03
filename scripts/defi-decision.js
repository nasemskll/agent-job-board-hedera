// Agent autonomous DeFi decision + execution (Smartest DeFi Agent fallback).
//   npx hardhat run scripts/defi-decision.js --network hederatestnet
//
// RULE (fixed, written before the run — the agent does not improvise):
//   Swap exactly 1 HBAR for SAUCE on SaucerSwap V1 when ALL hold:
//     1. deployer HBAR balance > 2.5 HBAR (keep a gas reserve);
//     2. quoted output for 1 HBAR >= 50 SAUCE (pool sanity floor);
//     3. quoted output within 1% of the pool mid-price (fee 0.3% + slippage).
//   Purpose: build a SAUCE reserve the agent can spend on its next input.
//   Caps: 1 HBAR per run, ONE attempt only — on failure, record and stop,
//   never retry in a loop (do not burn gas).
//   Route: V1 Router 0.0.19264, path [WHBAR 0.0.15058, SAUCE 0.0.1183558].
//   (V1 WHBAR/USDC pair does not exist on testnet — verified 2026-12-03 via
//   Factory getPair = 0x0; V2 has no WHBAR/USDC pool either. USDC token
//   0.0.429274 itself is real, it just has no SaucerSwap pool to swap into.)
//
// Every run appends one JSON record to ledger.jsonl (repo root), whether it
// trades or not: rule, quote, mid price, decision, reason, tx hash.
// Keys: deployer key lives ONLY in work/deployer-hedera.json (chmod 600,
// OUTSIDE the git repo). NEVER paste a private key into code/README/reports.
// NEVER run with the user's MetaMask key (prize-payout address).
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

const WORK = path.join(__dirname, "..", "..");
const LEDGER = path.join(__dirname, "..", "ledger.jsonl");

// Hedera numeric id -> long-zero EVM address (computed, never hand-counted).
function hederaEvm(id) {
  return ethers.getAddress("0x" + BigInt(id).toString(16).padStart(40, "0"));
}

const ROUTER_ID = 19264; // SaucerSwap V1 Router V3
const WHBAR_ID = 15058; // WHBAR HTS token ("Wrapped Hbar", 8dp)
const SAUCE_ID = 1183558; // SAUCE HTS token (6dp)
const PAIR = "0xfE7CC3cEb7b1128bfC3889184E2d5561BF74bfb3"; // V1 WHBAR/SAUCE pair

const SWAP_HBAR = "1";
const MIN_BALANCE_HBAR = 2.5;
const MIN_OUT_SAUCE = 50;
const MAX_DEVIATION = 0.01; // 1% vs mid price
const SLIPPAGE = 0.01; // amountOutMin = quote * (1 - 1%)

const ROUTER_ABI = [
  "function getAmountsOut(uint amountIn, address[] memory path) external view returns (uint[] memory amounts)",
  "function swapExactETHForTokens(uint amountOutMin, address[] calldata path, address to, uint deadline) external payable returns (uint[] memory amounts)",
];
const PAIR_ABI = [
  "function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)",
  "function token0() external view returns (address)",
  "function token1() external view returns (address)",
];

function record(entry) {
  fs.appendFileSync(LEDGER, JSON.stringify(entry) + "\n");
}

async function main() {
  const chainId = (await hre.ethers.provider.getNetwork()).chainId;
  if (Number(chainId) !== 296) {
    throw new Error(`Refusing: chainId ${chainId} is not Hedera Testnet (296).`);
  }
  const router = hederaEvm(ROUTER_ID);
  const whbar = hederaEvm(WHBAR_ID);
  const sauce = hederaEvm(SAUCE_ID);
  const deployerKey = JSON.parse(
    fs.readFileSync(path.join(WORK, "deployer-hedera.json"), "utf8")
  ).privateKey;
  const deployer = new hre.ethers.Wallet(deployerKey, hre.ethers.provider);
  console.log("Agent account:", deployer.address);

  const ts = new Date().toISOString();
  const base = {
    timestamp: ts,
    kind: "defi_decision",
    rule: `swap ${SWAP_HBAR} HBAR -> SAUCE on SaucerSwap V1 if balance > ${MIN_BALANCE_HBAR} HBAR and quote >= ${MIN_OUT_SAUCE} SAUCE and deviation from mid <= ${MAX_DEVIATION * 100}%`,
    route: `V1 Router 0.0.${ROUTER_ID} path [WHBAR 0.0.${WHBAR_ID}, SAUCE 0.0.${SAUCE_ID}]`,
    reason: "Build a SAUCE reserve for the agent's next input purchase (Smartest DeFi Agent: autonomous decision + execution on Hedera testnet).",
  };

  // 1. Balance guard.
  const bal = await hre.ethers.provider.getBalance(deployer.address);
  const balHbar = Number(ethers.formatEther(bal));
  console.log("Deployer HBAR:", balHbar);
  if (balHbar <= MIN_BALANCE_HBAR) {
    const rec = { ...base, decision: "NO_TRADE", decisionReason: `balance ${balHbar} HBAR <= ${MIN_BALANCE_HBAR} HBAR floor` };
    record(rec);
    console.log("Decision: NO_TRADE —", rec.decisionReason);
    return;
  }

  // 2. Pool mid-price.
  const pair = new ethers.Contract(PAIR, PAIR_ABI, hre.ethers.provider);
  const t0 = await pair.token0();
  const [r0, r1] = await pair.getReserves();
  const whbarReserve = t0.toLowerCase() === whbar.toLowerCase() ? r0 : r1;
  const sauceReserve = t0.toLowerCase() === whbar.toLowerCase() ? r1 : r0;
  const mid = Number(sauceReserve) / 1e6 / (Number(whbarReserve) / 1e8); // SAUCE per HBAR
  console.log("Pool mid price SAUCE/HBAR:", mid.toFixed(4));

  // 3. Quote for exactly 1 HBAR (WHBAR has 8 decimals).
  const routerC = new ethers.Contract(router, ROUTER_ABI, hre.ethers.provider);
  const amountIn = ethers.parseUnits(SWAP_HBAR, 8);
  const amounts = await routerC.getAmountsOut(amountIn, [whbar, sauce]);
  const quotedSauce = Number(amounts[1]) / 1e6;
  const deviation = 1 - quotedSauce / mid;
  console.log(`Quote: ${SWAP_HBAR} HBAR -> ${quotedSauce.toFixed(4)} SAUCE (deviation ${(deviation * 100).toFixed(2)}%)`);

  // 4. Decide.
  if (quotedSauce < MIN_OUT_SAUCE) {
    const rec = { ...base, balanceHbar: balHbar, midPriceSaucePerHbar: mid, quotedSauce, decision: "NO_TRADE", decisionReason: `quote ${quotedSauce.toFixed(4)} SAUCE < ${MIN_OUT_SAUCE} SAUCE floor` };
    record(rec);
    console.log("Decision: NO_TRADE —", rec.decisionReason);
    return;
  }
  if (deviation > MAX_DEVIATION) {
    const rec = { ...base, balanceHbar: balHbar, midPriceSaucePerHbar: mid, quotedSauce, decision: "NO_TRADE", decisionReason: `deviation ${(deviation * 100).toFixed(2)}% > ${MAX_DEVIATION * 100}%` };
    record(rec);
    console.log("Decision: NO_TRADE —", rec.decisionReason);
    return;
  }

  // 5. Execute (one attempt only).
  // Gas economics (measured 2026-12-03): relay gasPrice ~1830 gwei and the
  // swap estimates ~929k gas, so the default maxFeePerGas (3480 gwei) makes
  // value + gas exceed a 3 HBAR balance ("Insufficient funds for transfer"
  // on the first attempt — no tx was sent, no gas burned). Fix: top the
  // deployer up from the worker (2 HBAR, tx 0xac5baff4…) and cap the fee
  // explicitly. Record a send failure in the ledger instead of retrying.
  const amountOutMin = BigInt(Math.floor(Number(amounts[1]) * (1 - SLIPPAGE)));
  const deadline = Math.floor(Date.now() / 1000) + 600;
  console.log("Decision: TRADE — amountOutMin:", amountOutMin.toString(), "SAUCE base units, deadline +600s");
  const routerSigner = new ethers.Contract(router, ROUTER_ABI, deployer);
  let tx;
  try {
    const feeData = await hre.ethers.provider.getFeeData();
    const maxFee = feeData.gasPrice ?? ethers.parseUnits("2000", "gwei");
    const estGas = await routerSigner.swapExactETHForTokens.estimateGas(amountOutMin, [whbar, sauce], deployer.address, deadline, { value: ethers.parseEther(SWAP_HBAR) });
    const gasLimit = (estGas * 110n) / 100n;
    console.log("estGas:", estGas.toString(), "gasLimit:", gasLimit.toString(), "maxFeePerGas (gwei):", ethers.formatUnits(maxFee, "gwei"));
    tx = await routerSigner.swapExactETHForTokens(amountOutMin, [whbar, sauce], deployer.address, deadline, {
      value: ethers.parseEther(SWAP_HBAR),
      gasLimit,
      maxFeePerGas: maxFee,
      maxPriorityFeePerGas: ethers.parseUnits("100", "gwei"),
    });
  } catch (sendErr) {
    const rec = { ...base, balanceHbar: balHbar, midPriceSaucePerHbar: mid, quotedSauce, decision: "TRADE_SEND_FAILED", decisionReason: sendErr.message.slice(0, 300) };
    record(rec);
    throw new Error(`Swap send failed (recorded, NOT retried): ${sendErr.message.slice(0, 300)}`);
  }
  console.log("Swap tx sent:", tx.hash);
  const receipt = await tx.wait(1);
  if (receipt.status !== 1) {
    const rec = { ...base, balanceHbar: balHbar, midPriceSaucePerHbar: mid, quotedSauce, decision: "TRADE_FAILED", txHash: tx.hash, hashscanUrl: `https://hashscan.io/testnet/transaction/${tx.hash}` };
    record(rec);
    throw new Error(`Swap tx reverted: ${tx.hash} (recorded, NOT retried)`);
  }
  const rec = {
    ...base,
    balanceHbar: balHbar,
    midPriceSaucePerHbar: mid,
    quotedSauce,
    amountOutMinSauce: Number(amountOutMin) / 1e6,
    decision: "TRADED",
    decisionReason: "all rule conditions met",
    txHash: tx.hash,
    hashscanUrl: `https://hashscan.io/testnet/transaction/${tx.hash}`,
  };
  record(rec);
  console.log("Decision: TRADED —", tx.hash);
  console.log("HashScan:", rec.hashscanUrl);
}

main().catch((e) => {
  console.error("FAILED:", e.message.slice(0, 800));
  process.exit(1);
});
