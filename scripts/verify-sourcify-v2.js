// Verify the three D1 Hedera testnet contracts on Sourcify via API v2.
// hardhat-verify only speaks Sourcify API v1 (removed 2026-07), so this posts
// the solc standard-json from artifacts/build-info directly to v2, mirroring
// the scaffold's scripts/verifySourcify.ts. Run: node scripts/verify-sourcify-v2.js
const fs = require("fs");
const path = require("path");

const SOURCIFY_API = "https://sourcify.dev/server/v2";
const CHAIN_ID = 296;
const UA = "agent-job-board-hedera/1.0 (ETHGlobal Agentic Markets hackathon)";

const CONTRACTS = {
  MockUSDC: "0x1631BdEc1E3eaD6f85e28d84F8ca5f7DbBc54895",
  MockAgentID: "0xf26745286e1586dA581746e8E8ee6ddC975637a5",
  AgentJobBoard: "0xE1Ca26C98F80e25A767f417f3Ad91B92d431b68d",
};

async function verifyOne(contractName, address) {
  const buildInfoDir = path.join(__dirname, "..", "artifacts", "build-info");
  const candidates = fs
    .readdirSync(buildInfoDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ file: f, mtime: fs.statSync(path.join(buildInfoDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
    .map(({ file }) => {
      const info = JSON.parse(fs.readFileSync(path.join(buildInfoDir, file), "utf8"));
      const sourcePath = Object.keys(info.output.contracts).find(
        (p) => contractName in info.output.contracts[p]
      );
      return sourcePath ? { info, sourcePath } : null;
    })
    .filter(Boolean);

  if (!candidates.length) {
    console.error(`  No build-info contains ${contractName}`);
    return false;
  }

  for (const { info, sourcePath } of candidates) {
    const { language, sources, settings } = info.input;
    const res = await fetch(`${SOURCIFY_API}/verify/${CHAIN_ID}/${address}`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": UA },
      body: JSON.stringify({
        stdJsonInput: { language, sources, settings },
        compilerVersion: info.solcLongVersion,
        contractIdentifier: `${sourcePath}:${contractName}`,
      }),
    });
    if (!res.ok) {
      console.log(`  candidate ${sourcePath} rejected (${res.status})`);
      continue;
    }
    const { verificationId } = await res.json();
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 3000));
      const job = await (
        await fetch(`${SOURCIFY_API}/verify/${verificationId}`, {
          headers: { "user-agent": UA },
        })
      ).json();
      if (!job.isJobCompleted) continue;
      if (job.contract?.match) {
        console.log(`  OK ${contractName} match=${job.contract.match}`);
        console.log(`  HashScan: https://hashscan.io/testnet/contract/${address}`);
        return true;
      }
      if (job.error?.customCode === "already_verified") {
        console.log(`  OK ${contractName} already_verified`);
        console.log(`  HashScan: https://hashscan.io/testnet/contract/${address}`);
        return true;
      }
      console.log(`  no match for ${sourcePath}:`, JSON.stringify(job.error || job.contract));
      break;
    }
  }
  console.error(`  FAIL ${contractName} at ${address}`);
  return false;
}

async function main() {
  let allOk = true;
  for (const [name, addr] of Object.entries(CONTRACTS)) {
    console.log(`Verifying ${name} at ${addr} on chain ${CHAIN_ID} via Sourcify v2...`);
    const ok = await verifyOne(name, addr);
    allOk = allOk && ok;
  }
  process.exit(allOk ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
