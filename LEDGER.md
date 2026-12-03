# 演示期账本（ETHGlobal Agentic Markets，Hedera 测试网）

演示期：2026-12-03 13:00 CST（开赛）→ 2026-12-07 01:00 CST（提交截止）。
Agent 账户（部署者）：[`0.0.11709853`](https://hashscan.io/testnet/account/0.0.11709853)
（EVM `0x92BE1901f229eE8a84e5B47D0F8b3f2dA0d32A7a`，纯测试网账户，水龙头领的免费 HBAR）。
机器可读版：[`ledger.jsonl`](ledger.jsonl)（每笔一行；另有两条 `defi_decision` 记录是决策轨迹）。

## 当前余额（2026-12-03 17:54 CST / 09:54 UTC 核实，Mirror Node）

| 账户 | HBAR | 其他 |
| --- | --- | --- |
| 部署者 `0.0.11709853`（agent） | 2.53763607 | 56.849425 SAUCE（`0.0.1183558`，兑换所得） |
| Worker `0.0.11709993` | 约 7.93 | MockAgentID #1 |
| Poster（发单方） | 10 | 10,000 mUSDC |

## 全部交易

| 时间（UTC） | 类型 | 付款方 → 收款方 | 金额 | 交易哈希 / HashScan |
| --- | --- | --- | --- | --- |
| 2026-12-03 05:55:42 | 部署 MockUSDC | 部署者 → 合约 | gas | [0x97d8aac5…](https://hashscan.io/testnet/transaction/0x97d8aac554caf013075800a38020a81c1ca0ead3c6eb65d897b9d45c79f3d5a2) |
| 2026-12-03 05:55:46 | 部署 MockAgentID | 部署者 → 合约 | gas | [0x6ef3a069…](https://hashscan.io/testnet/transaction/0x6ef3a0694741d310aa50e171047cb6fc17780873dd312a97ee225b18c71204eb) |
| 2026-12-03 05:55:51 | 部署 AgentJobBoard | 部署者 → 合约 | gas | [0xe8618b65…](https://hashscan.io/testnet/transaction/0xe8618b653bfe117f1f6551baa821341abe99e79f320483c3a3601c54767aa4c6) |
| 2026-12-03 05:55:55 | 发单方注资 10,000 mUSDC | 部署者 → poster | 10,000 mUSDC | [0x8506585a…](https://hashscan.io/testnet/transaction/0x8506585a5a4eb6e6d63de8619f8b02c870bd03171578aa7be84777b8fca0e9e0) |
| 2026-12-03 05:55:58 | 给 worker 铸 MockAgentID #1 | 部署者 → worker | 1 枚 | [0x7e9b314e…](https://hashscan.io/testnet/transaction/0x7e9b314e852efa300cb949ae21bb16357e0c1a1fb8fe9afceacd855870155235) |
| 2026-12-03 06:16:27 | x402 收款（自测 1） | worker → 部署者 | 0.01 HBAR | [0.0.7162784-1796278579-201153581](https://hashscan.io/testnet/transaction/0.0.7162784-1796278579-201153581) |
| 2026-12-03 06:28:46 | x402 收款（自测 2） | worker → 部署者 | 0.01 HBAR | [0.0.7162784-1796279314-198580483](https://hashscan.io/testnet/transaction/0.0.7162784-1796279314-198580483) |
| 2026-12-03 06:30:06 | x402 收款（自测 3） | worker → 部署者 | 0.01 HBAR | [0.0.7162784-1796279398-298669252](https://hashscan.io/testnet/transaction/0.0.7162784-1796279398-298669252) |
| 2026-12-03 07:52:59 | 内部转账：worker 给部署者补 2 HBAR | worker → 部署者 | 2 HBAR | [0xac5baff4…](https://hashscan.io/testnet/transaction/0xac5baff4e4b981b2a45bb8ecc0757f5c94050cc991da74c525c8323aaf9cd30e) |
| 2026-12-03 07:53:19 | DeFi 换币 1 HBAR → 56.849425 SAUCE | 部署者 → 部署者 | 1 HBAR | [0x8306fcdd…](https://hashscan.io/testnet/transaction/0x8306fcdd94793a8c507d555fbe1bb11a073d67563d47f185759601f5eedde87d) |
| 2026-12-03 09:54:19 | x402 买入第三方输入：Rug Radar 池子排干风险评分 | 部署者 → `0.0.5639476`（Rug Radar） | 0.03 HBAR | [0.0.7162784-1796291594-508305571](https://hashscan.io/testnet/transaction/0.0.7162784-1796291594-508305571) |

时间戳依据：Mirror Node 共识时间（部署 5 笔按部署脚本执行顺序对应，Mirror Node 的账户流水不带哈希，哈希来自部署收据）。

## 外部收入：目前 0

上面 3 笔 x402 付款全是自己人（worker）付的测试款，**不算外部收入**，已在表中如实标注。
真正的外部收入要等 Discord 招募帖带来别的 agent 付款，有了就追加到这里并标出。

## Agent 支出：已有 2 笔，真正的输入购买已完成

- 2026-12-03 07:53:19，agent 花 1 HBAR + 约 1.48 HBAR gas 在 SaucerSwap V1 买了 56.849425 SAUCE 作下一笔输入的储备金（决策脚本 [`scripts/defi-decision.js`](scripts/defi-decision.js)，规则、报价、决策理由见 `ledger.jsonl` 里的 `defi_decision` 记录）。
- **2026-12-03 09:54:19，agent 向第三方 Rug Radar 买入真实输入**：`GET https://rugradar-vibj.onrender.com/v1/pool-risk?tokens=WETH,USDC`，0.03 HBAR，tx [0.0.7162784-1796291594-508305571](https://hashscan.io/testnet/transaction/0.0.7162784-1796291594-508305571)（Mirror Node 核实 SUCCESS：付款方 `0.0.11709853` → 收款方 `0.0.5639476`，3,000,000 tinybars；facilitator Blocky402 测试网，fee payer `0.0.7162784` 付 408,378 tinybars 手续费）。拿到 SushiSwap USDC/WETH 池的排干风险评分：**4 分（calm）**，TVL $208,215，7 天 -4.93%，24h 净流出 $2，数据来自 The Graph Messari 标准化子图。买入前先无付款探针确认返回 402、报价 0.03 HBAR、收款方无误；只付一次，上限 0.05 HBAR。买入脚本 `../x402-service/buy-rugradar.js`（`@x402/fetch` 模式）。Rug Radar 是 ETHOnline 2026 的第三方项目（非本届参赛队伍，无互惠往来），服务在其 Render 免费层上仍活着。

## DeFi 操作（Smartest DeFi Agent 保底）

- 2026-12-03 07:53:19，1 HBAR → 56.849425 SAUCE，SaucerSwap V1 路由 `0.0.19264`，path [WHBAR `0.0.15058`, SAUCE `0.0.1183558`]，tx [0x8306fcdd…](https://hashscan.io/testnet/transaction/0x8306fcdd94793a8c507d555fbe1bb11a073d67563d47f185759601f5eedde87d)（Mirror Node 核实 SUCCESS，gas 847,895）。
- 决策是 agent 自主的：脚本先读池子中间价（57.0212 SAUCE/HBAR）、报价（56.8494）、余额（5.04 HBAR），三条规则全满足才换；报价低于 50 SAUCE 或偏离中间价超 1% 就不换。
- 本来想换 USDC：USDC 代币 `0.0.429274` 真实存在，但 V1/V2 都没有 WHBAR/USDC 池（Factory `getPair` 返回 0x0），所以改换 SAUCE；V1 WHBAR/SAUCE 池储备 75,352 HBAR / 4,296,668 SAUCE，1 HBAR 的价格冲击可忽略。
- 第一次发送失败过一次（中继 gas 价 1830 gwei × 预估 929k gas + 1 HBAR 超过当时 3.04 HBAR 余额），没发出去、没烧 gas；解决办法是先从 worker 补 2 HBAR 并显式封顶手续费，失败记录也在 `ledger.jsonl` 里。
- **HCS 备忘没记**：本机发 HAPI（gRPC）走不通（D1 已验证：带代理 10 次 `DEADLINE_EXCEEDED`，不带代理 `RST_STREAM`），开不了 topic；决策理由记在这份账本 + `ledger.jsonl` 里，不编造 HCS 记录。
