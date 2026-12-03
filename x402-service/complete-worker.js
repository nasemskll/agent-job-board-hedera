// One-time: complete the worker hollow account by sending a tiny HBAR
// transfer FROM it (as fee payer, signed with its ECDSA key) to the
// deployer. Hedera sets the account key from the signature, completing it.
// After this, the worker can be an x402 payer (facilitator can verify its
// signature against the on-ledger key).
import { ethers } from "ethers";
import fs from "node:fs";

const worker = JSON.parse(fs.readFileSync("../worker-hedera.json", "utf8"));
const provider = new ethers.JsonRpcProvider("https://testnet.hashio.io/api");
const wallet = new ethers.Wallet(worker.privateKey, provider);
console.log("from:", wallet.address);
console.log("balance HBAR:", ethers.formatEther(await provider.getBalance(wallet.address)));
const tx = await wallet.sendTransaction({
  to: "0x92BE1901f229eE8a84e5B47D0F8b3f2dA0d32A7a",
  value: ethers.parseEther("0.001"),
});
console.log("tx:", tx.hash);
const rc = await tx.wait();
console.log("status:", rc.status, "block:", rc.blockNumber);
