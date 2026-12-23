# WorkBuddy 接入 Pozoo MCP 与 Skill 指南

WorkBuddy 支持挂载标准远程 **Streamable HTTP MCP** 服务与通用 **Agent Skill**，无需额外本地桥接脚本即可直接调用 Pozoo 破竹全部 44 项外贸获客与达人寻源工具。

## 1. 添加远程 MCP 服务

将同目录下的 [`mcp-connector.json`](./mcp-connector.json) 导入或填入 WorkBuddy 的 MCP 设置：

- **名称**：`pozoo`
- **传输协议**：`Streamable HTTP`
- **服务端 URL**：`https://api.pozhuai.com/mcp`
- **鉴权方式**：
  - 优先选 **OAuth 2.1**（已登录 `app.pozhuai.com` 时浏览器一键确认，无需填密钥）；
  - 若当前版本仅支持静态请求头，则在工作台「API Key」页签签发 `pz_live_*` 密钥，填入 `Authorization: Bearer pz_live_...`。

## 2. 挂载外贸增长 Skill（或一键导入离线 ZIP 包）

- **方式 A（已接入远程 MCP）**：将仓库中的 [`../../skills/pozoo-growth/SKILL.md`](../../skills/pozoo-growth/SKILL.md) 导入 WorkBuddy 技能库。
- **方式 B（一键离线 ZIP 包，免手动配 MCP）**：从 [GitHub Releases](https://github.com/pozoo-org/pozoo-plugins/releases/latest) 下载 `pozoo-workbuddy-v*.zip` 直接导入；包内自带 `pozoo-growth/SKILL.md` 与零依赖 `scripts/pozoo.mjs`，首次触发自动走浏览器 OAuth 2.1 免密授权。

开启后即可用自然语言直接触发：

- 「帮我查一下破竹账号余额和当前单价（0 积分）」
- 「这是我阿里国际站的高速吹风机资料，帮我同步在巴西找 20 家线下批发商和 15 位 TikTok/YouTube 美发测评达人，先给我确认方向」
- 「把刚跑完的任务生成一份带密码和前 5 条免密预览的公开分享页发给老板」
