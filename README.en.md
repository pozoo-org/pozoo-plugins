# Pozoo MCP & AI Agent Plugins

**Give any AI agent one product brief (or Alibaba.com listing) and get both verified overseas B2B offline buyers and 6-platform product-demo creators — delivered as ready-to-share password-gated web pages in minutes.**

> [中文文档](./README.md) · [Live Interactive Sample (105 US Mechanical Keyboard Creators, No Login)](https://app.pozhuai.com/share/88932984-c60e-400e-8a37-3ea5bb17aa33) · [Web Workbench](https://app.pozhuai.com/new?mode=dual) · [Chrome Extension (In Review)](https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn) · [API & MCP Docs](https://pozhuai.com/integrations/) · [llms.txt](https://pozhuai.com/llms.txt)

No local bridge script required. Connect any **Streamable HTTP MCP** host (Claude, ChatGPT, Cursor, Codex, WorkBuddy, Doubao Work) to a single endpoint:

```text
https://api.pozhuai.com/mcp
```

- **OAuth 2.1 + PKCE + Dynamic Client Registration**: Point your client at the URL above. If you are already signed into `app.pozhuai.com`, approve in 1 click without re-entering your password. Revoke anytime in Account Settings -> Account & Devices.
- **44 flat tools + 3 read-only resources**: Zero nested `$ref`; covers Google Maps recall, AI website verification, decision-maker research, 6-platform creator sourcing, 8-platform social exploration, own-mailbox outreach, lists/exclusions, and password-gated share delivery.
- **Pay-for-results credits, no annual contract**: Unified account, jobs, and pricing ledger with the web workbench. Unmatched companies/creators cost 0 credits; status checks, directory reads, CSV exports, and share pages are always 0 credits.

---

## 30-Second Quick Start

### Option 1: Claude Code CLI (1 Line)

```bash
claude mcp add --transport http pozoo https://api.pozhuai.com/mcp
```

### Option 2: Cursor / Claude Desktop / Generic `mcp.json` (Zero Key)

```json
{
  "mcpServers": {
    "pozoo": {
      "url": "https://api.pozhuai.com/mcp"
    }
  }
}
```

### Option 3: OpenAI Codex (`~/.codex/config.toml`)

```toml
[mcp_servers.pozoo]
url = "https://api.pozhuai.com/mcp"
```

### Option 4: Headless Scripts / Non-OAuth Clients

Generate a scoped `pz_live_*` Personal API Key (`read` / `tools` / `jobs`, optional daily & total credit caps) in the workbench and send `Authorization: Bearer pz_live_...`. Never paste keys directly into chat prompts.

---

## 3 Concrete I/O Examples (Time, Cost & Guardrails)

| Workflow | Prompt to Your AI | Output | Typical Time / Credits |
|---|---|---|---|
| **1. Smoke Check** | "Call `pozoo_account_status` to check my account and available credits, then stop." | Account email, available credits, and live action pricing | `< 3s` · **0 credits** |
| **2. Single-Product Dual Prospecting** | "Here is my 110,000 RPM ionic hair dryer spec (OEM/INMETRO). Launch 20 offline wholesalers and 15 TikTok/IG/YouTube hairstylist creators in Brazil — pause for my direction approval first." | Creates both B2B & creator jobs, pauses at `confirmation` for your review, then delivers verified buyers + creators with calibrated audience charts | Planning `~1 min` (**10 credits**); full run `5–10 min`, **~80 credits max** (fits inside 100 signup bonus credits) |
| **3. Shareable Delivery** | "Turn this completed job into a password-gated share page with 20 free preview items." | Calls `pozoo_share_manage` and returns a clean `share_url` + password for stakeholders or clients | `< 3s` · **0 credits** |

> **Honest Limits**: Pozoo never sends unsolicited mass cold emails and never performs automated creator outreach (public business contact info only). For pure heavy industrial raw materials or CNC parts, the bundled [`skills/pozoo-growth/SKILL.md`](./skills/pozoo-growth/SKILL.md) advises running B2B offline buyers only to save credits.

---

## Repository Contents

- [`skills/pozoo-growth/SKILL.md`](./skills/pozoo-growth/SKILL.md) — Portable Agent Skill enforcing 0-credit balance checks, direction confirmation before spend, and share-link delivery.
- [`mcp-registry/server.json`](./mcp-registry/server.json) — Official MCP Registry manifest.
- [`adapters/claude/`](./adapters/claude/README.md) · [`adapters/cursor/`](./adapters/cursor/README.md) · [`adapters/codex/`](./adapters/codex/README.md) · [`adapters/workbuddy/`](./adapters/workbuddy/README.md) · [`adapters/doubao/`](./adapters/doubao/README.md) — Ready-to-use client connectors and workflow prompt packs.

## Browser Companion Extension (Chrome / Edge)

- **Chrome Web Store (pending review, auto-publishes upon approval)**: <https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn> (Extension ID: `gpdddpfmmmdjenkklknnldhfpncgpcjn`)
- **Minimal-permission Manifest V3 companion**: Requests only `activeTab`, `scripting`, and `storage`. On explicit click on any Alibaba.com or export product page, locally extracts public title, category, MOQ, price, and specs into [Pozoo Dual Workbench](https://app.pozhuai.com/new?mode=dual) via local URL hash — zero account credentials, zero background browsing tracking, and zero remote code ([Privacy Policy](https://pozhuai.com/en/privacy/)).
