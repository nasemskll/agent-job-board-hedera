// Deploy to Hedera Testnet (chainId 296) ONLY.
//   npx hardhat run scripts/deploy-hedera.js --network hederatestnet
// Deploys MockUSDC + MockAgentID + AgentJobBoard, funds a fresh poster with
// 10,000 mUSDC, mints one MockAgentID to a fresh worker, and sends each
// 0.5 HBAR for gas. Writes deployment-hedera.json (addresses + tx hashes).
// Keys: deployer key lives ONLY in work/deployer-hedera.json (chmod 600,
// OUTSIDE the git repo). Poster/worker keys are fresh testnet-only wallets
// saved to work/poster-hedera.json / work/worker-hedera.json (600).
// NEVER paste a private key into code, README or reports.
// NEVER deploy with the user's MetaMask key (prize-payout address).
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const hre = require("hardhat");

const WORK = path.join(__dirname, "..", "..");

function loadJson(name) {
  return JSON.parse(fs.readFileSync(path.join(WORK, name), "utf8"));
}

function saveWallet(name, wallet) {
  const p = path.join(WORK, name);
  if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  fs.writeFileSync(
    p,
    JSON.stringify({ address: wallet.address, privateKey: wallet.privateKey }, null, 2),
    { mode: 0o600 }
  );
  return { address: wallet.address, privateKey: wallet.privateKey };
}

async function main() {
  const chainId = (await hre.ethers.provider.getNetwork()).chainId;
  if (Number(chainId) !== 296) {
    throw new Error(`Refusing to deploy: chainId ${chainId} is not Hedera Testnet (296).`);
  }

  const deployerKey = loadJson("deployer-hedera.json").privateKey;
  const provider = hre.ethers.provider;
  const deployer = new hre.ethers.Wallet(deployerKey, provider);
  const poster = new hre.ethers.Wallet(
    saveWallet("poster-hedera.json", ethers.Wallet.createRandom()).privateKey,
    provider
  );
  const worker = new hre.ethers.Wallet(
    saveWallet("worker-hedera.json", ethers.Wallet.createRandom()).privateKey,
    provider
  );

  const bal = await provider.getBalance(deployer.address);
  console.log("Deployer:", deployer.address, "HBAR:", ethers.formatEther(bal));
  if (bal === 0n) {
    throw new Error(
      "Deployer has 0 HBAR. Fund it first: faucet https://portal.hedera.com/faucet for this address, or transfer ~1 HBAR from the funded MetaMask account."
    );
  }

  console.log("Deploying MockUSDC...");
  const MockUSDC = await hre.ethers.getContractFactory("MockUSDC", deployer);
  const usdc = await MockUSDC.deploy();
  await usdc.waitForDeployment();
  const usdcAddr = await usdc.getAddress();
  console.log("MockUSDC:", usdcAddr, "tx:", usdc.deploymentTransaction().hash);

  console.log("Deploying MockAgentID...");
  const MockAgentID = await hre.ethers.getContractFactory("MockAgentID", deployer);
  const agentId = await MockAgentID.deploy();
  await agentId.waitForDeployment();
  const agentIdAddr = await agentId.getAddress();
  console.log("MockAgentID:", agentIdAddr, "tx:", agentId.deploymentTransaction().hash);

  console.log("Deploying AgentJobBoard...");
  const Board = await hre.ethers.getContractFactory("AgentJobBoard", deployer);
  const board = await Board.deploy(usdcAddr, agentIdAddr);
  await board.waitForDeployment();
  const boardAddr = await board.getAddress();
  console.log("AgentJobBoard:", boardAddr, "tx:", board.deploymentTransaction().hash);

  const fundTx = await usdc.transfer(poster.address, 10_000n * 10n ** 6n);
  await fundTx.wait();
  console.log("Funded poster with 10,000 mUSDC. tx:", fundTx.hash);

  const mintTx = await agentId.mint(worker.address);
  await mintTx.wait();
  console.log("Minted MockAgentID #1 to worker. tx:", mintTx.hash);

  for (const w of [poster, worker]) {
    const tx = await deployer.sendTransaction({
      to: w.address,
      value: ethers.parseEther("0.5"),
    });
    await tx.wait();
    console.log("Sent 0.5 HBAR gas to", w.address, "tx:", tx.hash);
  }

  const deployment = {
    network: "Hedera Testnet",
    chainId: 296,
    rpc: "https://testnet.hashio.io/api",
    explorer: "https://hashscan.io/testnet",
    deployer: deployer.address,
    poster: poster.address,
    worker: worker.address,
    contracts: {
      MockUSDC: usdcAddr,
      MockAgentID: agentIdAddr,
      AgentJobBoard: boardAddr,
    },
    txs: {
      MockUSDC: usdc.deploymentTransaction().hash,
      MockAgentID: agentId.deploymentTransaction().hash,
      AgentJobBoard: board.deploymentTransaction().hash,
    },
    notes:
      "MockUSDC/MockAgentID are testnet-only stand-ins. Deployer/poster/worker are fresh testnet-only wallets; keys live outside the repo (work/*.json, 600).",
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
