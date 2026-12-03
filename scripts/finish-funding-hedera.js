// One-off completion for the D1 Hedera deploy (2026-12-03).
// The main deploy script deployed all three contracts, funded the poster and
// minted the AgentID, then failed on the 0.5 HBAR gas transfers:
// the relay's gas estimate was too low for hollow-account creation and the
// Hedera tx failed with INSUFFICIENT_GAS. This script retries those two
// transfers with an explicit gasLimit and writes deployment-hedera.json.
// Run: npx hardhat run scripts/finish-funding-hedera.js --network hederatestnet
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const hre = require("hardhat");

const WORK = path.join(__dirname, "..", "..");

function loadJson(name) {
  return JSON.parse(fs.readFileSync(path.join(WORK, name), "utf8"));
}

async function main() {
  const chainId = (await hre.ethers.provider.getNetwork()).chainId;
  if (Number(chainId) !== 296) {
    throw new Error(`Refusing: chainId ${chainId} is not Hedera Testnet (296).`);
  }

  const deployerKey = loadJson("deployer-hedera.json").privateKey;
  const posterAddr = loadJson("poster-hedera.json").address;
  const workerAddr = loadJson("worker-hedera.json").address;
  const provider = hre.ethers.provider;
  const deployer = new hre.ethers.Wallet(deployerKey, provider);

  const bal = await provider.getBalance(deployer.address);
  console.log("Deployer:", deployer.address, "HBAR:", ethers.formatEther(bal));

  const fundingTxs = {};
  for (const [label, to] of [["poster", posterAddr], ["worker", workerAddr]]) {
    const tx = await deployer.sendTransaction({
      to,
      value: ethers.parseEther("0.5"),
      gasLimit: 600000,
    });
    const receipt = await tx.wait();
    if (receipt.status !== 1) {
      throw new Error(`Funding ${label} failed, tx ${tx.hash} status ${receipt.status}`);
    }
    console.log(`Sent 0.5 HBAR gas to ${label} ${to} tx:`, tx.hash);
    fundingTxs[label] = tx.hash;
  }

  const deployment = {
    network: "Hedera Testnet",
    chainId: 296,
    rpc: "https://testnet.hashio.io/api",
    explorer: "https://hashscan.io/testnet",
    deployer: deployer.address,
    poster: posterAddr,
    worker: workerAddr,
    contracts: {
      MockUSDC: "0x1631BdEc1E3eaD6f85e28d84F8ca5f7DbBc54895",
      MockAgentID: "0xf26745286e1586dA581746e8E8ee6ddC975637a5",
      AgentJobBoard: "0xE1Ca26C98F80e25A767f417f3Ad91B92d431b68d",
    },
    txs: {
      MockUSDC: "0x97d8aac554caf013075800a38020a81c1ca0ead3c6eb65d897b9d45c79f3d5a2",
      MockAgentID: "0x6ef3a0694741d310aa50e171047cb6fc17780873dd312a97ee225b18c71204eb",
      AgentJobBoard: "0xe8618b653bfe117f1f6551baa821341abe99e79f320483c3a3601c54767aa4c6",
      fundPoster10kMUSDC: "0x8506585a5a4eb6e6d63de8619f8b02c870bd03171578aa7be84777b8fca0e9e0",
      mintAgentID1: "0x7e9b314e852efa300cb949ae21bb16357e0c1a1fb8fe9afceacd855870155235",
      fundPosterGas: fundingTxs.poster,
      fundWorkerGas: fundingTxs.worker,
    },
    notes:
      "MockUSDC/MockAgentID are testnet-only stand-ins. Deployer/poster/worker are fresh testnet-only wallets; keys live outside the repo (work/*.json, 600). First gas-transfer attempt failed with Hedera INSUFFICIENT_GAS (relay gas estimate too low for hollow-account creation); retried with explicit gasLimit 600000.",
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(__dirname, "..", "deployment-hedera.json"),
    JSON.stringify(deployment, null, 2)
  );
  console.log("Wrote deployment-hedera.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
