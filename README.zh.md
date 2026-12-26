# Pozoo（`pozoo`）

**Pozoo（破竹）官方统一 MCP 安装器、分场景独立 Agent Skill 与官方 MCP Registry 分发仓库。**

> [English README](./README.md) · [官方 MCP Registry (`io.github.pozoo-org/pozoo`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo/versions/latest) · [海外买方寻源](https://sourcing.pozhuai.com/mcp-setup) · [外贸获客接入](https://pozhuai.com/integrations/)

- **单包多场景硬隔离**：仅需一个 `pozoo` npm 包，通过 `--product sourcing`（买方找核验 OEM/ODM 工厂）、`--product growth`（外贸出海获客/达人/海关）或默认 `--product all` 安装对应隔离 MCP 与独立 Skill；同一台机器可和平共存多个场景。
- **统一中心化免密 OAuth 2.1 + PKCE（`S256`）**：在 `https://pozhuai.com/v1/oauth/authorize` 通过 6 位邮箱验证码登录授权，全站 `.pozhuai.com` 共享登录态，零密码、零手动复制 API Key。
- **分场景独立 Skill，零跨场景串台**：买方场景仅暴露寻源工具与指南，卖方获客场景仅暴露海外买家、达人、海关与建联工具。

---

## 场景产品与远端 MCP 端点

| 产品参数 | MCP 服务名 | 远端 MCP 端点 | 安装 Skill 名 | 适用场景 |
|---|---|---|---|---|
| `--product sourcing` | `pozoo-sourcing` | `https://sourcing.pozhuai.com/mcp` | `pozoo-sourcing` | 海外买方对接核验 OEM/ODM 工厂（永久免费） |
| `--product growth` | `pozoo-growth` | `https://pozhuai.com/mcp/growth` | `pozoo-growth` | 中国外贸企业海外 B2B 买家、达人、海关与建联获客 |
| `--product all` *(默认)* | `pozoo` | `https://pozhuai.com/mcp` | `pozoo` | 双端全能入口 |

---

## 快速开始

### 方式 1：一行命令行安装（Codex / Claude Code / Cursor）

```bash
# 安装外贸获客专用 MCP 与 Skill（pozoo-growth）
npx -y pozoo setup --product growth

# 安装海外买方找工厂专用 MCP 与 Skill（pozoo-sourcing）
npx -y pozoo setup --product sourcing

# 或安装双端统一入口（pozoo）
npx -y pozoo setup

# 仅安装到指定客户端
npx -y pozoo setup --product growth --clients codex

# 实时监听买方寻源回复与工厂推荐清单（零轮询 SSE → NDJSON）
npx -y pozoo watch <case_id> --since-seq 1 --max-events 1

# 查看本地配置与远端 OAuth 2.1 健康状态
npx -y pozoo status --product growth

# 卸载单个场景（不影响其他场景），或不带 --product 卸载全部 Pozoo 配置
npx -y pozoo uninstall --product growth
npx -y pozoo uninstall
```

配置完成后在客户端完成 OAuth 登录（例如 `codex mcp login pozoo-growth`、`codex mcp login pozoo-sourcing`，或在 Claude / Cursor 中点击 **Connect**）。

### 方式 2：原生远端 MCP 手动配置

**外贸获客（`https://pozhuai.com/mcp/growth`）**

```bash
# Claude Code
claude mcp add --transport http pozoo-growth https://pozhuai.com/mcp/growth
```

**买方找工厂（`https://sourcing.pozhuai.com/mcp`）**

```bash
# Claude Code
claude mcp add --transport http pozoo-sourcing https://sourcing.pozhuai.com/mcp
```

**Codex (`~/.codex/config.toml`)**

```toml
[mcp_servers.pozoo-growth]
url = "https://pozhuai.com/mcp/growth"
enabled = true
```

---

## 仓库目录

| 路径 | 用途 |
|---|---|
| [`bin/pozoo.mjs`](./bin/pozoo.mjs) · [`src/`](./src/constants.mjs) | 零外部依赖 Node 20+ ESM 命令行工具（`setup` / `prepare` / `status` / `watch` / `uninstall`） |
| [`skills/sourcing/SKILL.md`](./skills/sourcing/SKILL.md) | 海外买方 OEM/ODM 工厂寻源独立 Skill（`pozoo-sourcing`） |
| [`skills/growth/SKILL.md`](./skills/growth/SKILL.md) | 外贸出海获客/达人/海关独立 Skill（`pozoo-growth`） |
| [`skills/pozoo/SKILL.md`](./skills/pozoo/SKILL.md) | 双端统一入口 Skill（`pozoo`） |
| [`mcp-registry/server.json`](./mcp-registry/server.json) | 官方 MCP Registry `2025-12-11` 清单（`io.github.pozoo-org/pozoo`） |

## 校验与测试

```bash
npm test
npm run pack:check
```

## License

MIT © Pozoo
