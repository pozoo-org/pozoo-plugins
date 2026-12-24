# Pozoo MCP & AI Agent Plugins

**Give any AI agent one product brief (or Alibaba.com listing) and get both verified overseas B2B offline buyers and 6-platform product-demo creators — delivered as ready-to-share password-gated web pages in minutes.**

> [中文文档](./README.md) · [Offline Plugin ZIPs (Releases)](https://github.com/pozoo-org/pozoo-plugins/releases/latest) · [Global Customs Intelligence](https://pozhuai.com/customs/) · [Live Interactive Sample (105 US Mechanical Keyboard Creators, No Login)](https://app.pozhuai.com/share/88932984-c60e-400e-8a37-3ea5bb17aa33) · [Web Workbench](https://app.pozhuai.com/new?mode=dual) · [Chrome Side Panel Extension (In Review)](https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn) · [API & MCP Docs](https://pozhuai.com/integrations/) · [llms.txt](https://pozhuai.com/llms.txt)

Connect via **native remote Streamable HTTP MCP** or import a **zero-dependency offline `.zip` plugin package** (for Alibaba Accio Work, WorkBuddy, or Doubao Work) — both share the same `https://api.pozhuai.com/mcp` endpoint, account, and pay-for-results credit ledger.

```text
https://api.pozhuai.com/mcp
```

- **OAuth 2.1 + PKCE + Dynamic Client Registration**: Point your client at the URL above (or run `pozoo-cli auth login` in CLI-based desktop hosts). If you are already signed into `app.pozhuai.com`, approve in 1 click without re-entering your password. Revoke anytime in Account Settings -> Account & Devices.
- **48 flat tools + 4 read-only resources**: Zero nested `$ref`; covers global customs & trade intelligence (HS importer discovery, company trade profiles, bill-of-lading shipments), Google Maps recall, AI website verification, decision-maker research, 6-platform creator sourcing, 8-platform social exploration, own-mailbox outreach, lists/exclusions, and password-gated share delivery.
- **Pay-for-results credits, no annual contract**: Unified account, jobs, and pricing ledger with the web workbench. Unmatched companies/creators cost 0 credits; status checks, directory reads, CSV exports, and share pages are always 0 credits.

---

## Offline Plugin ZIPs (Alibaba Accio Work / WorkBuddy / Doubao Work)

Download the pre-packaged `.zip` for your desktop AI host from [GitHub Releases](https://github.com/pozoo-org/pozoo-plugins/releases/latest) (verified with `checksums.sha256`):

| Desktop AI Host | Release Archive | What's Inside |
|---|---|---|
| **Alibaba Accio Work** | `pozoo-accio-v*.zip` | `plugin.json`, `clis/clis.json`, `resources/pozoo.png`, `skills/pozoo-growth/SKILL.md`, `scripts/pozoo.mjs` ([install guide](./adapters/accio/README.md)) |
| **WorkBuddy** | `pozoo-workbuddy-v*.zip` | `pozoo-growth/SKILL.md` + zero-dep `pozoo-growth/scripts/pozoo.mjs` ([guide](./adapters/workbuddy/README.md)) |
| **Doubao Work** | `pozoo-doubaowork-v*.zip` | `SKILL.md` + zero-dep `scripts/pozoo.mjs` ([guide](./adapters/doubao/README.md)) |

Or build all 3 `.zip` archives locally with Node.js 20+ (zero external dependencies):

```bash
npm run build:packages
```

---

## 30-Second Remote MCP Quick Start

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

Generate a scoped `pz_live_*` Personal API Key (`read` / `tools` / `jobs`, optional daily & total credit caps) in the workbench and send `Authorization: Bearer pz_live_...` (or set `POZOO_API_KEY` for `pozoo-cli`). Never paste keys directly into chat prompts.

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

- [`cli/pozoo.mjs`](./cli/pozoo.mjs) — Zero-dependency single-file Node 20+ ESM thin MCP CLI with OAuth 2.1 DCR+PKCE, automatic token refresh, and CSV export.
- [`skills/pozoo-growth/SKILL.md`](./skills/pozoo-growth/SKILL.md) — Portable Agent Skill supporting both native MCP and `pozoo-cli`, enforcing 0-credit balance checks and direction confirmation before spend.
- [`adapters/accio/`](./adapters/accio/README.md) — Alibaba Accio Work plugin metadata (`plugin.json`, `clis.json`, description, and install guide).
- [`scripts/build-packages.mjs`](./scripts/build-packages.mjs) — Zero-dependency pure-Node PKZIP packager emitting Accio Work, WorkBuddy, and Doubao Work `.zip` releases.
- [`mcp-registry/server.json`](./mcp-registry/server.json) — Official MCP Registry manifest.
- [`adapters/claude/`](./adapters/claude/README.md) · [`adapters/cursor/`](./adapters/cursor/README.md) · [`adapters/codex/`](./adapters/codex/README.md) · [`adapters/workbuddy/`](./adapters/workbuddy/README.md) · [`adapters/doubao/`](./adapters/doubao/README.md) — Ready-to-use client connectors and workflow prompt packs.

## Browser Side Panel Extension (Chrome / Edge)

- **Chrome Web Store (pending review, auto-publishes upon approval)**: <https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn> (Extension ID: `gpdddpfmmmdjenkklknnldhfpncgpcjn`)
- **Minimal-permission Manifest V3 Side Panel workbench**: Requests only `activeTab`, `scripting`, and `sidePanel` (zero `host_permissions`). Provides full Pozoo B2B buyer discovery, decision-maker research, creator sourcing, and dual-channel prospecting inside the Chrome Side Panel, plus explicit-click local extraction of public product specs on Alibaba.com or export sites — zero account credentials, zero background tracking, and zero remote code ([Privacy Policy](https://pozhuai.com/en/privacy/)).

## Validation, Packaging & Tests

```bash
npm test
```

## License

MIT © Shenzhen Pozhu Zhishi Technology Co., Ltd.
