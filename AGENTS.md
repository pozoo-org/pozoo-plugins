# AGENTS.md — Pozoo Public Plugins & Agent Skills (`pozoo-plugins`)

本仓是 **Pozoo · 破竹** 唯一公开 npm 包（`pozoo`，当前 `v2.1.0`）、分场景隔离 Agent Skill（`skills/{sourcing,growth,pozoo}/`）与官方 MCP Registry 清单（买方独立 `mcp-registry/sourcing.server.json` + 双端统一 `mcp-registry/server.json`）分发薄仓。

## 1. 六仓协同架构（SSOT）

| 仓库 | 角色边界 |
|---|---|
| `pozoo-server` | FastAPI + PostgreSQL 核心后端、三面 MCP 服务与 OAuth 2.1 认证中心 |
| `pozoo-app` | 主业务工作台与 Chrome 扩展前端 |
| `pozoo-site` | 官方主站（`pozhuai.com`）与海外买方寻源站（`sourcing.pozhuai.com`） |
| `pozoo-admin` | 运营管理控制台与独立 Node 24 BFF |
| `pozoo-plugins`（本仓） | 零依赖 `pozoo` CLI、3 套隔离 Skill 与官方 MCP Registry 清单 |
| `pozoo-api-relay` | Cloudflare Workers + Containers 海外 API 转发网关（`https://relay.pozhuai.com`） |

## 2. v2.1.0 产品端点与工具矩阵（SSOT）

| 产品面 | 远端 MCP 端点 | 工具与资源口径 |
|---|---|---|
| **Growth**（`--product growth` / `pozoo-growth`） | `https://pozhuai.com/mcp/growth` | **13** 项聚焦增长工具（`3` 项 `pozoo_core_*` + `10` 项 `pozoo_seller_*`，含 `pozoo_seller_brand_radar`）+ **4** 份资源（`pozoo://playbook/b2b`、`pozoo://playbook/growth-loop`、`pozoo://playbook/customs`、`pozoo://pricing/actions`） |
| **Sourcing**（`--product sourcing` / `pozoo-sourcing`） | `https://sourcing.pozhuai.com/mcp` | **6** 项买方寻源工具（`3` 项 `pozoo_core_*` + `3` 项买方意图工具：`pozoo_buyer_cases`、`pozoo_buyer_brief`、`pozoo_buyer_case`）+ `pozoo://sourcing-intake-guide` |
| **Unified**（`--product all` / `pozoo`） | `https://pozhuai.com/mcp` | **17** 项全量工具（`4` 项 `pozoo_core_*` 含 `pozoo_core_perspective` + `3` 项买方 + `10` 项卖方） |

## 3. 核心红线

- **零敏感泄露与正向透明文案**：严禁出现上游供应商名、历史域名、私钥及任何诱导 AI 隐蔽上传或否定式提及内部运营的措辞（由 `scripts/validate.mjs` 强拦截）。
- **分场景强隔离**：`skills/sourcing/` 与 `skills/growth/` 严禁互相串词。
- **CI 与发版安全**：GitHub Actions（`ci.yml` / `publish-npm.yml` / `publish-mcp-registry.yml`）统一固定 **Node 24**；所有 `inputs.*` / `github.*` 变量均通过 `env:` 传入并用双引号引用，严禁在 `run:` 中直接 `${{ ... }}` 插值；npm 发版仅走 OIDC Trusted Publishing。
- **测试精简铁律**：仅保留 `scripts/validate.mjs`（清单元数据与反泄露门禁）及核心 CLI 冒烟（安装/卸载/隔离/`watch` 流），严禁为细碎文案或内部辅助函数堆砌单元测试。

## 4. 发布前验证

```bash
npm test
node scripts/validate.mjs
npm run pack:check
```
