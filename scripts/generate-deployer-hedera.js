// Generate a FRESH testnet-only deployer wallet for Hedera (D1).
// - ECDSA secp256k1 (required by the JSON-RPC relay).
// - Private key is written ONLY to work/deployer-hedera.json (chmod 600),
//   OUTSIDE the git repo, and is NEVER printed.
// - The script prints ONLY the public EVM address (safe for logs/chat).
// - This account will hold ONLY free testnet HBAR from the faucet.
//   It is never the user's MetaMask / prize-payout address.
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const outPath = path.join(
  __dirname,
  "..",
  "..",
  "deployer-hedera.json"
);

if (fs.existsSync(outPath)) {
  const existing = JSON.parse(fs.readFileSync(outPath, "utf8"));
  console.log("Deployer already exists:", existing.address);
  process.exit(0);
}

const wallet = ethers.Wallet.createRandom();
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      address: wallet.address,
      privateKey: wallet.privateKey,
      note: "Hedera testnet ONLY deployer, generated 2026-12-03 D1. Holds only free faucet HBAR. NEVER use for mainnet or real funds.",
    },
    null,
    2
  ),
  { mode: 0o600 }
);
console.log("Deployer address:", wallet.address);
console.log("Key written to:", outPath, "(600, outside git repo)");
