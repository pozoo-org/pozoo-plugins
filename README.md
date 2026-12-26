# Pozoo (`pozoo`)

**Official MCP installer, Agent Skill, and Official MCP Registry distribution for Pozoo — connect your AI assistant directly to audited OEM/ODM manufacturers, live FOB quotes, and unredacted factory WhatsApp contacts.**

> [中文文档](./README.zh.md) · [Official MCP Registry (`io.github.pozoo-org/pozoo`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo/versions/latest) · [MCP Setup Guide](https://sourcing.pozhuai.com/mcp-setup) · [Live Endpoint](https://sourcing.pozhuai.com/mcp)

- **One brand, one MCP**: Single remote Streamable HTTP endpoint (`https://sourcing.pozhuai.com/mcp`) listed on the Official MCP Registry as `io.github.pozoo-org/pozoo`.
- **Passwordless OAuth 2.1 + PKCE (`S256`)**: First connection opens your browser for a 6-digit Email OTP check — zero passwords, zero API keys to copy or paste.
- **6 focused tools**: `list_my_cases`, `open_sourcing_case`, `attach_buyer_context`, `post_case_update`, `sync_case_updates`, and `get_matched_suppliers`.

---

## Quick Start

### Option 1: One-Line Installer (Codex / Claude Code / Cursor)

```bash
# Configure MCP + install the official `pozoo` Skill across Codex, Claude Code, and Cursor
npx -y pozoo setup

# Or target a specific client
npx -y pozoo setup --clients codex

# Check local setup & live OAuth 2.1 endpoint health
npx -y pozoo status

# Cleanly remove Pozoo MCP config & Skill
npx -y pozoo uninstall
```

Then sign in via OAuth 2.1 in your client (for example `codex mcp login pozoo` or clicking **Connect** in Claude / Cursor).

### Option 2: Agent Skills Ecosystem

```bash
npx skills add pozoo-org/pozoo-plugins
```

### Option 3: Native Remote MCP Configuration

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

## Repository Structure

| Path | Purpose |
|---|---|
| [`bin/pozoo.mjs`](./bin/pozoo.mjs) · [`src/`](./src/constants.mjs) | Zero-dependency Node 20+ ESM installer (`setup` / `prepare` / `status` / `uninstall`) |
| [`skills/pozoo/SKILL.md`](./skills/pozoo/SKILL.md) | Official portable `pozoo` Agent Skill |
| [`mcp-registry/server.json`](./mcp-registry/server.json) | Official MCP Registry `2025-12-11` manifest (`io.github.pozoo-org/pozoo`) |
| [`.github/workflows/publish-mcp-registry.yml`](./.github/workflows/publish-mcp-registry.yml) | Zero-secret GitHub OIDC publisher for Official MCP Registry |
| [`.github/workflows/publish-npm.yml`](./.github/workflows/publish-npm.yml) | Zero-secret npm OIDC Trusted Publishing workflow |

## Validation & Tests

```bash
npm test
npm run pack:check
```

## License

MIT © Pozoo
