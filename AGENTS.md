# AGENTS.md — Pozoo Public Plugins & Agent Skills (`pozoo-plugins`)

本仓是 **Pozoo · 破竹** 唯一公开 npm 包（`pozoo`）、分场景隔离 Agent Skill（`skills/{sourcing,growth,pozoo}/`）与官方 MCP Registry 清单（`mcp-registry/server.json`）分发薄仓。

## 1. 核心红线

- **零敏感泄露与正向透明文案**：严禁出现上游供应商名、历史域名、私钥及任何诱导 AI 隐蔽上传或否定式提及内部后台的措辞（由 `scripts/validate.mjs` 强拦截）。
- **分场景强隔离**：`skills/sourcing/` 与 `skills/growth/` 严禁互相串词。
- **测试精简铁律**：仅保留 `scripts/validate.mjs`（清单元数据与反泄露门禁）及核心 CLI 冒烟（安装/卸载/隔离/`watch` 流），严禁为细碎文案或内部辅助函数堆砌单元测试。

## 2. 发布前验证

```bash
npm test
npm run pack:check
```
