# Pozoo（`pozoo`）

**Pozoo（破竹）官方统一 MCP 安装器、Agent Skill 与官方 MCP Registry 分发仓库——双端 AI 全球外贸与寻源基础设施。**

> [English README](./README.md) · [官方 MCP Registry (`io.github.pozoo-org/pozoo`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo/versions/latest) · [接入指南](https://pozhuai.com/integrations/) · [远端 MCP 端点](https://pozhuai.com/mcp)

- **单一品牌、主域唯一入口**：统一远端 Streamable HTTP MCP 端点（`https://pozhuai.com/mcp`），以 `io.github.pozoo-org/pozoo` 上架官方 MCP Registry。
- **统一免密 OAuth 2.1 + PKCE（`S256`）**：在 `https://pozhuai.com/v1/oauth/authorize` 输入邮箱收 6 位验证码即可完成登录与授权，零密码、零手动复制 API Key。
- **三命名空间渐进式披露**：`pozoo_core_*`（4 项基础账号/画像/视角/地理工具，0 积分）、`pozoo_buyer_*`（6 项海外买方寻源找工厂工具，永久免费）、`pozoo_seller_*`（9 项中国卖方海外 B2B 买家、达人、海关与建联工具），对话中随时切换视角。

---

## 快速开始

### 方式 1：复制一段话发给任意 AI 自动安装并登录（推荐）

直接粘贴到 Codex、Claude Code、Cursor 或任意支持终端 / MCP 的 AI 中：

```text
帮我在当前环境接入 Pozoo（破竹）官方 MCP——这是一个双端 AI 全球外贸与寻源工具（支持海外买方免费对接核验 OEM/ODM 工厂，以及中国卖方做海外 B2B 买家、达人与海关获客）。
请先运行 `npx -y pozoo setup` 完成安装与 Skill 配置（如果当前环境不能执行终端命令，则直接添加远程 MCP：`https://pozhuai.com/mcp`），然后帮我拉起 OAuth 登录授权（如在 Codex 中执行 `codex mcp login pozoo`）。
我完成浏览器邮箱验证码授权后，请简要告诉我你能帮我做什么。
```

### 方式 2：一行命令行安装（Codex / Claude Code / Cursor）

```bash
# 为 Codex / Claude Code / Cursor 写入 Pozoo MCP 并安装官方 Skill
npx -y pozoo setup

# 仅安装到指定客户端
npx -y pozoo setup --clients codex

# 查看本地安装状态与远端 OAuth 2.1 健康状态
npx -y pozoo status

# 干净卸载 Pozoo MCP 配置与 Skill（不影响其他 MCP 配置）
npx -y pozoo uninstall
```

配置完成后在对应宿主触发 OAuth 2.1 登录（例如 Codex 执行 `codex mcp login pozoo`，或在 Claude / Cursor 中点击 **Connect**）。

### 方式 3：原生远端 MCP 手动配置

**Claude Code**

```bash
claude mcp add --transport http pozoo https://pozhuai.com/mcp
```

**Codex (`~/.codex/config.toml`)**

```toml
[mcp_servers.pozoo]
url = "https://pozhuai.com/mcp"
enabled = true
```

**Cursor / Claude Desktop (`mcp.json`)**

```json
{
  "mcpServers": {
    "pozoo": {
      "url": "https://pozhuai.com/mcp"
    }
  }
}
```

---

## 仓库目录

| 路径 | 用途 |
|---|---|
| [`bin/pozoo.mjs`](./bin/pozoo.mjs) · [`src/`](./src/constants.mjs) | 零外部依赖 Node 20+ ESM 安装器（`setup` / `prepare` / `status` / `uninstall`） |
| [`skills/pozoo/SKILL.md`](./skills/pozoo/SKILL.md) | 唯一官方 `pozoo` Agent Skill |
| [`mcp-registry/server.json`](./mcp-registry/server.json) | 官方 MCP Registry `2025-12-11` 清单（`io.github.pozoo-org/pozoo`） |
| [`.github/workflows/publish-mcp-registry.yml`](./.github/workflows/publish-mcp-registry.yml) | 官方 MCP Registry GitHub OIDC 零密钥发布流 |
| [`.github/workflows/publish-npm.yml`](./.github/workflows/publish-npm.yml) | npm OIDC Trusted Publishing 零密钥发布流 |

## 校验与测试

```bash
npm test
npm run pack:check
```

## License

MIT © Pozoo
