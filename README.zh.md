# Pozoo（`pozoo`）

**Pozoo 官方统一 MCP 安装器、Agent Skill 与官方 MCP Registry 分发仓库——让你的 AI 助手一键直连真实中国 OEM/ODM 工厂、参考 FOB 报价与不脱敏工厂 WhatsApp。**

> [English README](./README.md) · [官方 MCP Registry (`io.github.pozoo-org/pozoo`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo/versions/latest) · [MCP 接入页](https://sourcing.pozhuai.com/mcp-setup) · [远端 MCP 端点](https://sourcing.pozhuai.com/mcp)

- **单一品牌、唯一入口**：统一远端 Streamable HTTP MCP 端点（`https://sourcing.pozhuai.com/mcp`），已以主名 `io.github.pozoo-org/pozoo` 正式上架官方 MCP Registry。
- **OAuth 2.1 + PKCE（`S256`）免密邮箱登录**：首次连接在浏览器输入邮箱收 6 位验证码即可完成授权，零密码、零手动拷贝 API Key。
- **6 个精简核心工具**：`list_my_cases`、`open_sourcing_case`、`attach_buyer_context`、`post_case_update`、`sync_case_updates`、`get_matched_suppliers`。

---

## 快速开始

### 方式 1：一行命令安装（支持 Codex / Claude Code / Cursor）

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

### 方式 2：直接安装 Agent Skill

```bash
npx skills add pozoo-org/pozoo-plugins
```

### 方式 3：原生远端 MCP 手动配置

**Claude Code**

```bash
claude mcp add --transport http pozoo https://sourcing.pozhuai.com/mcp
```

**Codex (`~/.codex/config.toml`)**

```toml
[mcp_servers.pozoo]
url = "https://sourcing.pozhuai.com/mcp"
enabled = true
```

**Cursor / Claude Desktop (`mcp.json`)**

```json
{
  "mcpServers": {
    "pozoo": {
      "url": "https://sourcing.pozhuai.com/mcp"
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
