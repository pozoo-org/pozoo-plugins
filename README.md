# Pozoo · 破竹统一 MCP & AI Agent 插件库（`pozoo`）

**一个统一品牌包 [`pozoo`](./package.json)，按角色模块化承接海外买方直采与外贸卖方拓客两套远程 MCP 与 Agent Skill；后续新增能力继续按 `--profile` 扩展，不再为每个子业务拆分零散包名。**

> [English README](./README.en.md) · [下载三端离线插件包（Releases）](https://github.com/pozoo-org/pozoo-plugins/releases/latest) · [海外买方寻源 MCP（sourcing）](https://sourcing.pozhuai.com/mcp-setup) · [全球海关情报](https://pozhuai.com/customs/) · [免登录体验真实分享页（105 位美国机械键盘达人）](https://app.pozhuai.com/share/88932984-c60e-400e-8a37-3ea5bb17aa33) · [Web 工作台](https://app.pozhuai.com/new?mode=dual) · [Chrome 侧边栏插件（审核中）](https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn) · [官网文档](https://pozhuai.com/integrations/) · [国际站双路方案](https://pozhuai.com/alibaba/)

## 统一品牌包 `pozoo`（按角色按需启用，保持上下文干净）

| Profile (`--profile`) | 面向身份 | 远程 MCP 端点 | 内置 Skill | 工具规模与登录方式 |
|---|---|---|---|---|
| **`sourcing`（默认）** | 海外买方 / 采购 / 品牌方 | `https://sourcing.pozhuai.com/mcp` | `skills/pozoo-sourcing` | 6 个精简工具；OAuth 2.1 + 邮箱 6 位验证码免密登录，直连真实中国工厂 / OEM 报价 / WhatsApp 联系人 |
| **`growth`** | 外贸出口商 / 工厂 / 跨境卖家 | `https://api.pozhuai.com/mcp` | `skills/pozoo-growth` | 48 个扁平工具；OAuth 2.1 + 工作台账号体系，覆盖全球海关情报、海外 B2B 线下买家、六平台达人寻源与密码分享页 |
| **`all`** | 全栈用户 / 代理商 | 同时配置上述两个端点 | 同时安装两个 Skill | 一次写入，各自仍保持独立远程 MCP，按需开关，不污染单任务上下文 |

### 一行命令安装（支持 Codex / Claude Code / Cursor）

```bash
# 1. 默认：海外买方工厂直采（安装 pozoo-sourcing Skill + 写入远程 MCP 配置）
npx -y pozoo setup

# 2. 外贸出口商拓客 & 全球海关（安装 pozoo-growth Skill + 写入 api.pozhuai.com/mcp）
npx -y pozoo setup --profile growth

# 3. 同时启用两套角色能力
npx -y pozoo setup --profile all

# 4. 仅检测 OAuth 2.1 / 本地安装状态，或查看全部角色清单
npx -y pozoo status
npx -y pozoo profiles

# 5. 或通过开源 Skill 生态直接安装本仓全部 Skill
npx skills add pozoo-org/pozoo-plugins
```

> 写入配置后在对应宿主触发 OAuth 2.1 登录（例如 Codex 执行 `codex mcp login pozoo-sourcing` 或 `codex mcp login pozoo`）。所有配置均写入托管标记块或独立 server 键，不会覆盖你已有的其他 MCP 配置，随时可 `npx -y pozoo uninstall --profile all` 干净卸载。

---

## 外贸出口商拓客与多宿主接入详情（`growth`）

支持 **两种零门槛接入方式**，共用同一套 `https://api.pozhuai.com/mcp` 后端协议、同一账号与积分账本：

1. **原生远程 MCP（推荐）**：Claude、ChatGPT、Cursor、Codex、支持远程 MCP 的 WorkBuddy / 豆包工作等，只需填 `https://api.pozhuai.com/mcp`，走 OAuth 2.1 浏览器一键授权。
2. **离线即装插件包（阿里 Accio Work / WorkBuddy / 豆包工作）**：从 [GitHub Releases](https://github.com/pozoo-org/pozoo-plugins/releases/latest) 直接下载 `.zip` 导入宿主，内置零依赖 `pozoo-cli`（Node 20+ ESM）与 `pozoo-growth` Skill，首次调用自动拉起浏览器 OAuth 2.1 免密确认并直连云端 MCP。

- **OAuth 2.1 免重复输密码一键授权**：首次触发时自动跳到 `app.pozhuai.com/oauth/authorize`，已登录工作台点一次确认即可连通；随时可在工作台「账号设置 → 账号与设备」撤销。
- **48 项扁平工具 + 4 份只读指南**：零嵌套 `$ref`，覆盖全球海关与贸易情报（HS 找进口商、企业贸易档案与提单明细）、B2B 全球地图召回、官网 AI 核验、决策人调研、六平台达人寻源、八平台社媒探索、自有邮箱建联与密码分享交付。
- **按结果计费，免年费**：与 Web 工作台同账号、同任务、同价；新用户送 100 体验积分，不匹配企业/达人 0 积分，查余额/目录/导出/分享全部 0 积分。

---

## 桌面 AI 宿主离线插件包（阿里 Accio Work / WorkBuddy / 豆包工作）

前往 [GitHub Releases](https://github.com/pozoo-org/pozoo-plugins/releases/latest) 下载对应平台 `.zip`（附 `checksums.sha256` 校验文件）：

| 目标宿主 | 发行包文件名 | 导入方式与说明 |
|---|---|---|
| **阿里 Accio Work** | `pozoo-accio-v*.zip` | 在 Accio Work 插件中心选择本地 `.zip` 导入；注册 `pozoo-cli` 与 `pozoo-growth` Skill，详情见 [`adapters/accio/README.md`](./adapters/accio/README.md) |
| **WorkBuddy** | `pozoo-workbuddy-v*.zip` | 导入为本地 Skill 包（内置 `SKILL.md` + `scripts/pozoo.mjs`）；如宿主支持远程 MCP 也可直连 [`adapters/workbuddy/`](./adapters/workbuddy/README.md) |
| **豆包工作** | `pozoo-doubaowork-v*.zip` | 导入为本地 Skill 包（内置 `SKILL.md` + `scripts/pozoo.mjs`）；支持远程 MCP 的环境也可参考 [`adapters/doubao/`](./adapters/doubao/README.md) |

导入后在对话里让 AI 先跑一次 0 积分检查：

> 「先用 `pozoo-cli doctor` 检查连通状态，没登录就执行 `pozoo-cli auth login` 拉起浏览器授权，然后告诉我可用积分。」

本地自建三端 `.zip` 包（无需额外依赖，Node.js 20+）：

```bash
npm run build:packages
# 产物输出至 dist/pozoo-{accio,workbuddy,doubaowork}-v*.zip 与 dist/checksums.sha256
```

---

## 原生远程 MCP 30 秒接入（任选 1 种）

### 方式 1：Claude Code 一行命令（推荐）

```bash
claude mcp add --transport http pozoo https://api.pozhuai.com/mcp
```

### 方式 2：Cursor / Claude Desktop / 通用 `mcp.json`（零密钥）

```json
{
  "mcpServers": {
    "pozoo": {
      "url": "https://api.pozhuai.com/mcp"
    }
  }
}
```

### 方式 3：Codex (`~/.codex/config.toml`)

```toml
[mcp_servers.pozoo]
url = "https://api.pozhuai.com/mcp"
```

### 方式 4：Claude.ai / ChatGPT / WorkBuddy / 豆包工作等图形客户端

新增远程 MCP / Custom Connector → 填入 `https://api.pozhuai.com/mcp` → 认证选 **OAuth** 并在浏览器一键确认。无头脚本或不支持 OAuth 的客户端，可在工作台「API Key」页签签发 `pz_live_*` 密钥并配置请求头 `Authorization: Bearer pz_live_...`（或环境变量 `POZOO_API_KEY`，切勿把密钥直接发进对话）。

---

## 3 个真实 I/O 场景样例（含耗时、积分与边界）

| 场景 | 你给 AI 的输入 | AI 调用链路与输出 | 预计耗时 / 积分参考 |
|---|---|---|---|
| **1. 连通与单价自检** | 「先调用 `pozoo_account_status` 查看我的账号与可用积分，再停下来等我指示。」 | 返回真实账号邮箱、可用积分与动作实时单价，零风险确认通道已打通 | `< 3 秒` · **0 积分** |
| **2. 阿里国际站单品双路拓客** | 「这是我的高速负离子吹风机卖点（支持 110V/INMETRO/OEM），帮我同步在巴西找 20 家线下沙龙批发商 + 15 位 TikTok/IG/YouTube 美发测评达人，先给我确认方向。」 | 并行创建 `pozoo_job_create` + `pozoo_creator_job_create`；先停在 `confirmation` 展示方向让你拍板，确认后自动核验官网、实样校准达人受众 | 方向 `~1 分钟`（先扣 **10 分**）；确认后跑满约 `5–10 分钟`、最高约 **80 积分**（新用户 100 体验分刚好跑通） |
| **3. 一键交付密码门禁分享页** | 「把刚跑完的达人任务生成一份带密码和前 20 条免密预览的公开分享页。」 | 调用 `pozoo_share_manage`，直接返回可直接发微信给老板或客户的 `share_url` 与密码（附带双表 Excel 导出与留资跟进） | `< 3 秒` · **0 积分** |

> **诚实边界**：Pozoo 不支持无差别冷邮件群发，也不对社媒达人执行自动私信触达（仅归集公开商务联系与作品/受众证据）；若你的产品偏重工业原料或非标加工，AI 会按 [`skills/pozoo-growth/SKILL.md`](./skills/pozoo-growth/SKILL.md) 主动建议优先只开 B2B 线下买家路线省积分。

---

## 仓库目录与多端适配包

| 路径 | 适用宿主 / 用途 |
|---|---|
| [`bin/pozoo.mjs`](./bin/pozoo.mjs) · [`src/`](./src/constants.mjs) | 统一品牌 `pozoo` 薄安装器（`setup` / `prepare` / `status` / `uninstall` / `profiles`）与角色注册表，零外部依赖 |
| [`cli/pozoo.mjs`](./cli/pozoo.mjs) | 零依赖单文件 Node 20+ 薄 CLI（OAuth 2.1 DCR+PKCE、Refresh 轮换、直连远程 MCP、CSV 导出） |
| [`skills/pozoo-sourcing/SKILL.md`](./skills/pozoo-sourcing/SKILL.md) | 海外买方直采 Agent Skill（对接 `https://sourcing.pozhuai.com/mcp`，邮箱 6 位验证码 OAuth 2.1） |
| [`skills/pozoo-growth/SKILL.md`](./skills/pozoo-growth/SKILL.md) | 跨宿主外贸双路增长 Agent Skill（兼容原生 MCP 与 `pozoo-cli`，强制先查余额、先确认方向） |
| [`adapters/accio/`](./adapters/accio/README.md) | 阿里 Accio Work 插件清单（`plugin.json` / `clis.json` / 说明与安装指南） |
| [`adapters/workbuddy/`](./adapters/workbuddy/README.md) | WorkBuddy 远程 MCP 与离线 Skill 包指南 |
| [`adapters/doubao/`](./adapters/doubao/README.md) | 豆包工作 / 扣子 MCP 接入指引、离线 Skill 包与 3 组外贸双路剧本模板 |
| [`adapters/claude/`](./adapters/claude/README.md) · [`adapters/cursor/`](./adapters/cursor/README.md) · [`adapters/codex/`](./adapters/codex/README.md) | Claude / Cursor / OpenAI Codex 远程 MCP 配置 |
| [`scripts/build-packages.mjs`](./scripts/build-packages.mjs) | 零依赖纯 Node PKZIP 打包器，一键产出 Accio / WorkBuddy / 豆包工作三端 `.zip` |
| [`mcp-registry/sourcing-server.json`](./mcp-registry/sourcing-server.json) · [`mcp-registry/server.json`](./mcp-registry/server.json) | 官方 Model Context Protocol Registry 元数据清单（分别登记买方直采与外贸拓客远程 MCP） |

## 浏览器侧边栏插件（Chrome / Edge）

- **Chrome Web Store（审核中，过审自动上线）**：<https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn>（ID：`gpdddpfmmmdjenkklknnldhfpncgpcjn`）
- **用途与权限边界**：Manifest V3 侧边栏工作台插件，仅申请 `activeTab`、`scripting`、`sidePanel` 三项最小权限（零 `host_permissions`）；打开侧边栏即可直接使用完整 Pozoo 找客、决策人调研、达人寻源与单品双路拓客能力，点击读取按钮时仅在本地提取阿里国际站或外贸独立站当前页公开商品规格，零店铺密码与后台浏览采集，零远程代码（隐私政策见 [pozhuai.com/privacy](https://pozhuai.com/privacy/)）。

## 校验、打包与单测

```bash
npm test
```

## License

MIT © Shenzhen Pozhu Zhishi Technology Co., Ltd.
