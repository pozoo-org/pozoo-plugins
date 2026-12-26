# Pozoo (`pozoo`)

**Official MCP installer, per-product Agent Skills, and Official MCP Registry distribution for Pozoo.**

> [中文文档](./README.zh.md) · [Official MCP Registry (`io.github.pozoo-org/pozoo`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo/versions/latest) · [Buyer Sourcing](https://sourcing.pozhuai.com/mcp-setup) · [Export Growth](https://pozhuai.com/integrations/)

- **One package, isolated product surfaces**: Install only the capability you need — `sourcing` (audited OEM/ODM factory matching), `growth` (overseas B2B buyer, creator & customs discovery), or `all` (unified dual-sided workspace). Multiple products coexist cleanly on the same machine.
- **Centralized passwordless OAuth 2.1 + PKCE (`S256`)**: Sign in once with a 6-digit Email OTP on `https://pozhuai.com/v1/oauth/authorize` — no passwords, no API keys to copy.
- **Dedicated Agent Skills**: Each product ships its own clean, zero-crosstalk `SKILL.md` (`pozoo-sourcing`, `pozoo-growth`, or `pozoo`).

---

## Products & Endpoints

| Product Flag | MCP Server Name | Remote Endpoint | Skill Name | Best For |
|---|---|---|---|---|
| `--product sourcing` | `pozoo-sourcing` | `https://sourcing.pozhuai.com/mcp` | `pozoo-sourcing` | Overseas buyers sourcing audited OEM/ODM factories (always free) |
| `--product growth` | `pozoo-growth` | `https://pozhuai.com/mcp/growth` | `pozoo-growth` | Export teams finding overseas B2B buyers, creators, customs importers & outreach |
| `--product all` *(default)* | `pozoo` | `https://pozhuai.com/mcp` | `pozoo` | Unified dual-sided workspace |

---

## Quick Start

### Option 1: One-Line CLI Installer (Codex / Claude Code / Cursor)

```bash
# Install isolated Buyer Factory Sourcing MCP & Skill
npx -y pozoo setup --product sourcing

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
| [`mcp-registry/server.json`](./mcp-registry/server.json) | Official MCP Registry `2025-12-11` manifest (`io.github.pozoo-org/pozoo`) |

## Validation & Tests

```bash
npm test
npm run pack:check
```

## License

MIT © Pozoo
