# Pozoo · 破竹 MCP & AI Agent 插件库

**把一件出口商品（或阿里国际站主推品）丢给你的 AI，几分钟同时拿到「经过官网核验的海外 B2B 线下买家 + 六平台社媒垂直测评达人」以及可直接转发给老板/客户的密码门禁分享页。**

> [English README](./README.en.md) · [免登录体验真实分享页（105 位美国机械键盘达人）](https://app.pozhuai.com/share/88932984-c60e-400e-8a37-3ea5bb17aa33) · [Web 工作台](https://app.pozhuai.com/new?mode=dual) · [Chrome 伴侣插件（审核中）](https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn) · [官网文档](https://pozhuai.com/integrations/) · [国际站双路方案](https://pozhuai.com/alibaba/)

无需安装本地桥接脚本，所有支持远程 **Streamable HTTP MCP** 的 AI 客户端（Claude、ChatGPT、Cursor、Codex、WorkBuddy、豆包工作等）只需填一个地址：

```text
https://api.pozhuai.com/mcp
```

- **OAuth 2.1 免重复输密码一键授权**：填完地址首次触发时自动跳到 `app.pozhuai.com/oauth/authorize`，已登录工作台点一次确认即可连通；随时可在工作台「账号设置 → 账号与设备」撤销。
- **44 项扁平工具 + 3 份只读指南**：零嵌套 `$ref`，覆盖 B2B 全球地图召回、官网 AI 核验、决策人调研、六平台达人寻源、八平台社媒探索、自有邮箱建联与密码分享交付。
- **按结果计费，免年费**：与 Web 工作台同账号、同任务、同价；新用户送 100 体验积分，不匹配企业/达人 0 积分，查余额/目录/导出/分享全部 0 积分。

---

## 30 秒快速接入（任选 1 种）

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

新增远程 MCP / Custom Connector → 填入 `https://api.pozhuai.com/mcp` → 认证选 **OAuth** 并在浏览器一键确认。无头脚本或不支持 OAuth 的客户端，可在工作台「API Key」页签签发 `pz_live_*` 密钥并配置请求头 `Authorization: Bearer pz_live_...`（切勿把密钥直接发进对话）。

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
| [`skills/pozoo-growth/SKILL.md`](./skills/pozoo-growth/SKILL.md) | 跨宿主外贸双路增长 Agent Skill（教 AI 先查余额、先确认方向、合规交付分享页） |
| [`mcp-registry/server.json`](./mcp-registry/server.json) | 官方 Model Context Protocol Registry 元数据清单 |
| [`adapters/claude/`](./adapters/claude/README.md) | Claude Code / Claude Desktop / Claude.ai 配置指引 |
| [`adapters/cursor/`](./adapters/cursor/README.md) | Cursor `.cursor/mcp.json` 配置 |
| [`adapters/codex/`](./adapters/codex/README.md) | OpenAI Codex `config.toml` 配置 |
| [`adapters/workbuddy/`](./adapters/workbuddy/README.md) | WorkBuddy 远程 MCP 与 Skill 导入模板 |
| [`adapters/doubao/`](./adapters/doubao/README.md) | 豆包工作 / 扣子 MCP 接入指引与 3 组外贸双路剧本模板 |

## 浏览器伴侣插件（Chrome / Edge）

- **Chrome Web Store（审核中，过审自动上线）**：<https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn>（ID：`gpdddpfmmmdjenkklknnldhfpncgpcjn`）
- **用途与权限边界**：Manifest V3 轻量伴侣插件，仅申请 `activeTab`、`scripting`、`storage` 最小本地权限；仅在用户主动点击插件图标时于本地读取阿里国际站或外贸独立站当前页公开商品规格，通过本地 URL Hash 一键预填到 [Pozoo 双路工作台](https://app.pozhuai.com/new?mode=dual)，零店铺密码与 Cookie 接触，零远程代码（隐私政策见 [pozhuai.com/privacy](https://pozhuai.com/privacy/)）。

## 校验

```bash
npm test
```

## License

MIT © Shenzhen Pozhu Zhishi Technology Co., Ltd.
