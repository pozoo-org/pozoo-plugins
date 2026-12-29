# Pozoo (`pozoo`)

**Official MCP installer, per-product Agent Skills, and Official MCP Registry distribution for Pozoo.**

> [中文文档](./README.zh.md) · [Buyer Sourcing Registry (`io.github.pozoo-org/pozoo-sourcing`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo-sourcing/versions/latest) · [Unified Registry (`io.github.pozoo-org/pozoo`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo/versions/latest) · [Buyer Sourcing](https://sourcing.pozhuai.com/mcp-setup) · [Export Growth](https://pozhuai.com/integrations/)

- **One package, isolated product surfaces**: Install only the capability you need — `sourcing` (audited OEM/ODM factory matching), `growth` (overseas B2B buyer, Brand Radar, creator & customs discovery), or `all` (unified dual-sided workspace). Multiple products coexist cleanly on the same machine.
- **Centralized passwordless OAuth 2.1 + PKCE (`S256`)**: Sign in once with a 6-digit Email OTP on `https://pozhuai.com/v1/oauth/authorize` — no passwords, no API keys to copy.
- **Dedicated Agent Skills**: Each product ships its own clean, zero-crosstalk `SKILL.md` (`pozoo-sourcing`, `pozoo-growth`, or `pozoo`).

---

## Products, Endpoints & Capabilities (`v2.2.0`)

| Product Flag | MCP Server Name | Remote Endpoint | Skill Name | Tools & Resources | Best For |
|---|---|---|---|---|---|
| `--product sourcing` | `pozoo-sourcing` | `https://sourcing.pozhuai.com/mcp` | `pozoo-sourcing` | **8** tools (`5` `pozoo_core_*` incl. buyer Wiki memory + `3` buyer intent tools) | Overseas buyers sourcing audited OEM/ODM factories (always free) |
| `--product supplier` | `pozoo-supplier` | `https://supplier.pozhuai.com/mcp` | `pozoo-supplier` | **5** tools (`5` `pozoo_core_*` incl. supplier Wiki memory) + `pozoo://playbook/supplier-kb` | Factories & suppliers digitizing 6-layer capability Wikis and running buyer-safe AI sales simulation (free) |
| `--product growth` | `pozoo-growth` | `https://pozhuai.com/mcp/growth` | `pozoo-growth` | **15** tools (`5` `pozoo_core_*` + `10` `pozoo_seller_*`, incl. `pozoo_seller_brand_radar`) + **4** resources | Export teams finding overseas B2B buyers, high-traction brands, creators, customs importers & outreach |
| `--product all` *(default)* | `pozoo` | `https://pozhuai.com/mcp` | `pozoo` | **19** tools (`6` `pozoo_core_*` + `3` buyer + `10` seller) | Unified dual-sided workspace |

- **Supplier (`https://supplier.pozhuai.com/mcp`)**: **5** zero-credit tools powering flexible 6-layer 24-dimension supplier Wiki digitalization, database-enforced `buyer_safe` / `internal_decision` isolation, and per-buyer email archives.

- **Growth (`https://pozhuai.com/mcp/growth`)**: **13** focused growth tools (`3` core `pozoo_core_*` + `10` seller `pozoo_seller_*`, including `pozoo_seller_brand_radar` reverse social-to-market brand discovery) plus **4** on-demand playbook & pricing resources (`pozoo://playbook/b2b`, `pozoo://playbook/growth-loop`, `pozoo://playbook/customs`, `pozoo://pricing/actions`).
- **Sourcing (`https://sourcing.pozhuai.com/mcp`)**: **6** buyer-surface tools (`3` core `pozoo_core_*` + `3` buyer intent tools: `pozoo_buyer_cases`, `pozoo_buyer_brief`, `pozoo_buyer_case`) plus `pozoo://sourcing-intake-guide`.
- **Unified (`https://pozhuai.com/mcp`)**: **17** tools (`4` core including `pozoo_core_perspective` + `3` buyer + `10` seller) for switching between buyer, seller, or all tools on one account.

---

## Quick Start

### Option 1: One-Line CLI Installer (Codex / Claude Code / Cursor)

```bash
# Install isolated Buyer Factory Sourcing MCP & Skill
npx -y pozoo setup --product sourcing

# Install isolated Supplier Capability Wiki MCP & Skill
npx -y pozoo setup --product supplier

# Install isolated Export Growth MCP & Skill
npx -y pozoo setup --product growth

# Or install the unified dual-sided Pozoo MCP & Skill
npx -y pozoo setup

# Target a specific client
npx -y pozoo setup --product sourcing --clients codex

# Stream live buyer sourcing updates / factory shortlists as NDJSON (zero-polling SSE)
npx -y pozoo watch <case_id> --since-seq 1 --max-events 1

# Check local setup & live OAuth 2.1 endpoint health
npx -y pozoo status --product sourcing

# Remove a single product, or omit --product to remove all Pozoo configs & Skills
npx -y pozoo uninstall --product sourcing
npx -y pozoo uninstall
```

Then sign in via OAuth 2.1 in your client (for example `codex mcp login pozoo-sourcing`, `codex mcp login pozoo-growth`, or clicking **Connect** in Claude / Cursor).

### Option 2: Native Remote MCP Configuration

**Buyer Sourcing (`https://sourcing.pozhuai.com/mcp`)**

```bash
# Claude Code
claude mcp add --transport http pozoo-sourcing https://sourcing.pozhuai.com/mcp
```

**Export Growth (`https://pozhuai.com/mcp/growth`)**

```bash
# Claude Code
claude mcp add --transport http pozoo-growth https://pozhuai.com/mcp/growth
```

**Codex (`~/.codex/config.toml`)**

```toml
[mcp_servers.pozoo-sourcing]
url = "https://sourcing.pozhuai.com/mcp"
enabled = true
```

---

## Repository Structure

| Path | Purpose |
|---|---|
| [`bin/pozoo.mjs`](./bin/pozoo.mjs) · [`src/`](./src/constants.mjs) | Zero-dependency Node 20+ ESM CLI (`setup` / `prepare` / `status` / `watch` / `uninstall`) |
| [`skills/sourcing/SKILL.md`](./skills/sourcing/SKILL.md) | Dedicated buyer OEM/ODM factory sourcing Skill (`pozoo-sourcing`) |
| [`skills/growth/SKILL.md`](./skills/growth/SKILL.md) | Dedicated export growth & customs/creator Skill (`pozoo-growth`) |
| [`skills/pozoo/SKILL.md`](./skills/pozoo/SKILL.md) | Unified dual-sided Pozoo Skill (`pozoo`) |
| [`mcp-registry/sourcing.server.json`](./mcp-registry/sourcing.server.json) | Buyer-only Official MCP Registry `2025-12-11` manifest (`io.github.pozoo-org/pozoo-sourcing` → `https://sourcing.pozhuai.com/mcp`) |
| [`mcp-registry/server.json`](./mcp-registry/server.json) | Unified Official MCP Registry `2025-12-11` manifest (`io.github.pozoo-org/pozoo` → `https://pozhuai.com/mcp`) |

## Platform Architecture (6 Repositories)

`pozoo-plugins` is the public CLI, Agent Skill, and Official MCP Registry distribution layer within Pozoo's 6-repository architecture:

- `pozoo-server` — core API, MCP servers, and OAuth 2.1 authorization server
- `pozoo-app` — web workspace and browser extension
- `pozoo-site` — marketing site (`pozhuai.com`) and buyer sourcing portal (`sourcing.pozhuai.com`)
- `pozoo-admin` — operations console
- `pozoo-plugins` — public `pozoo` npm CLI, isolated Agent Skills, and MCP Registry manifest (this repo)
- `pozoo-api-relay` — dedicated overseas API relay gateway

## Validation & Tests

```bash
npm test
node scripts/validate.mjs
npm run pack:check
```

## License

MIT © Pozoo
