# Pozoo（`pozoo`）

**Pozoo（破竹）官方统一 MCP 安装器、分场景独立 Agent Skill 与官方 MCP Registry 分发仓库。**

> [English README](./README.md) · [买方独立 Registry (`io.github.pozoo-org/pozoo-sourcing`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo-sourcing/versions/latest) · [双端统一 Registry (`io.github.pozoo-org/pozoo`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo/versions/latest) · [海外买方寻源](https://sourcing.pozhuai.com/mcp-setup) · [外贸获客接入](https://pozhuai.com/integrations/)

- **单包多场景硬隔离**：仅需一个 `pozoo` npm 包，通过 `--product sourcing`（买方找核验 OEM/ODM 工厂）、`--product growth`（外贸出海获客 / 品牌雷达 / 达人 / 海关）或默认 `--product all` 安装对应隔离 MCP 与独立 Skill；同一台机器可和平共存多个场景。
- **统一中心化免密 OAuth 2.1 + PKCE（`S256`）**：在 `https://pozhuai.com/v1/oauth/authorize` 通过 6 位邮箱验证码登录授权，全站 `.pozhuai.com` 共享登录态，零密码、零手动复制 API Key。
- **分场景独立 Skill，零跨场景串台**：买方场景仅暴露寻源工具与指南，卖方获客场景仅暴露海外买家、达人、海关与建联工具。

---

## 场景产品、远端端点与能力矩阵（`v2.2.0`）

| 产品参数 | MCP 服务名 | 远端 MCP 端点 | 安装 Skill 名 | 工具与资源口径 | 适用场景 |
|---|---|---|---|---|---|
| `--product sourcing` | `pozoo-sourcing` | `https://sourcing.pozhuai.com/mcp` | `pozoo-sourcing` | **8** 项工具（`5` 项 `pozoo_core_*` 含买方云端 Wiki 记忆 + `3` 项买方意图工具） | 海外买方对接核验 OEM/ODM 工厂（永久免费） |
| `--product supplier` | `pozoo-supplier` | `https://supplier.pozhuai.com/mcp` | `pozoo-supplier` | **5** 项工具（`5` 项 `pozoo_core_*` 含供应商能力 Wiki 记忆）+ `pozoo://playbook/supplier-kb` | 供应商/工厂 6 层 24 维能力数字化、机密隔离与 `buyer_safe` AI 销售模拟（永久免费） |
| `--product growth` | `pozoo-growth` | `https://pozhuai.com/mcp/growth` | `pozoo-growth` | **15** 项工具（`5` 项 `pozoo_core_*` + `10` 项 `pozoo_seller_*`，含 `pozoo_seller_brand_radar`）+ **4** 份资源 | 中国外贸企业海外 B2B 买家、本土品牌雷达、达人、海关与建联获客 |
| `--product all` *(默认)* | `pozoo` | `https://pozhuai.com/mcp` | `pozoo` | **19** 项工具（`6` 项 `pozoo_core_*` + `3` 项买方 + `10` 项卖方） | 双端全能入口 |

- **供应商数字化 Supplier（`https://supplier.pozhuai.com/mcp`）**：**5** 项永久免费工具，支持任意品类与多产品线自由组织、数据库级 `buyer_safe` / `internal_decision` 权限防火墙与按买家邮箱归档。

- **外贸获客 Growth（`https://pozhuai.com/mcp/growth`）**：**13** 项聚焦增长工具（`3` 项核心 `pozoo_core_*` + `10` 项卖方 `pozoo_seller_*`，含 `pozoo_seller_brand_radar` 社媒反挖本土品牌雷达）+ **4** 份按需指南与定价资源（`pozoo://playbook/b2b`、`pozoo://playbook/growth-loop`、`pozoo://playbook/customs`、`pozoo://pricing/actions`）。
- **买方寻源 Sourcing（`https://sourcing.pozhuai.com/mcp`）**：**6** 项买方专用工具（`3` 项核心 `pozoo_core_*` + `3` 项买方意图工具：`pozoo_buyer_cases`、`pozoo_buyer_brief`、`pozoo_buyer_case`）+ `pozoo://sourcing-intake-guide`。
- **双端统一入口 Unified（`https://pozhuai.com/mcp`）**：**17** 项工具（`4` 项核心含 `pozoo_core_perspective` + `3` 项买方 + `10` 项卖方），支持在同一账号下按需切换视角。

---

## 快速开始

### 方式 1：一行命令行安装（Codex / Claude Code / Cursor）

```bash
# 安装外贸获客专用 MCP 与 Skill（pozoo-growth）
npx -y pozoo setup --product growth

# 安装供应商数字化知识库专用 MCP 与 Skill（pozoo-supplier）
npx -y pozoo setup --product supplier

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
| [`mcp-registry/sourcing.server.json`](./mcp-registry/sourcing.server.json) | 海外买方专用官方 MCP Registry `2025-12-11` 清单（`io.github.pozoo-org/pozoo-sourcing` → `https://sourcing.pozhuai.com/mcp`） |
| [`mcp-registry/server.json`](./mcp-registry/server.json) | 双端统一官方 MCP Registry `2025-12-11` 清单（`io.github.pozoo-org/pozoo` → `https://pozhuai.com/mcp`） |

## 平台六仓架构

`pozoo-plugins` 属于 Pozoo 六仓体系中的公开 CLI、Agent Skill 与官方 MCP Registry 分发层：

- `pozoo-server`：核心后端 API、三面 MCP 服务与 OAuth 2.1 认证中心
- `pozoo-app`：Web 工作台与浏览器扩展
- `pozoo-site`：官方主站（`pozhuai.com`）与海外买方寻源站（`sourcing.pozhuai.com`）
- `pozoo-admin`：运营管理控制台
- `pozoo-plugins`：公开 `pozoo` npm CLI、独立 Skill 与 MCP Registry 清单（本仓）
- `pozoo-api-relay`：海外 API 独立中继网关

## 校验与测试

```bash
npm test
node scripts/validate.mjs
npm run pack:check
```

## License

MIT © Pozoo
