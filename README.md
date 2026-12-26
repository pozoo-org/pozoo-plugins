# Pozoo (`pozoo`)

**Official MCP installer, Agent Skill, and Official MCP Registry distribution for Pozoo — a dual-sided AI global trade and factory sourcing platform.**

> [中文文档](./README.zh.md) · [Official MCP Registry (`io.github.pozoo-org/pozoo`)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.pozoo-org%2Fpozoo/versions/latest) · [Integration Guide](https://pozhuai.com/integrations/) · [Live Endpoint](https://pozhuai.com/mcp)

- **One brand, one endpoint**: Unified Streamable HTTP MCP at `https://pozhuai.com/mcp` (`io.github.pozoo-org/pozoo`).
- **Unified passwordless OAuth 2.1 + PKCE (`S256`)**: Sign in on `https://pozhuai.com/v1/oauth/authorize` with a 6-digit Email OTP — no passwords, no API keys to copy.
- **Progressive 3-namespace toolset**: `pozoo_core_*` (4 account/profile/perspective/geo tools, 0 credits), `pozoo_buyer_*` (6 factory sourcing tools, free forever), and `pozoo_seller_*` (9 overseas buyer, creator, customs & outreach tools) — switch perspectives anytime in chat.

---

## Quick Start

### Option 1: Copy One Prompt into Any AI (Recommended)

Paste this directly into Codex, Claude Code, Cursor, or any AI agent:

```text
Connect me to the official Pozoo MCP — a dual-sided AI platform for global B2B trade and factory sourcing (free OEM/ODM factory matching for buyers, plus overseas buyer, creator, and customs discovery for sellers).
Run `npx -y pozoo setup` in my current environment to install the MCP and Skill (or add the remote MCP URL `https://pozhuai.com/mcp` directly if no shell is available), then start the OAuth sign-in flow (for example `codex mcp login pozoo` in Codex) so I can verify with my email.
Once authorized, briefly tell me what you can help me with.
```

### Option 2: One-Line CLI Installer (Codex / Claude Code / Cursor)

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

### Option 3: Native Remote MCP Configuration

**Claude Code**

```bash
claude mcp add --transport http pozoo https://pozhuai.com/mcp
```

**Codex (`~/.codex/config.toml`)**

```toml
[mcp_servers.pozoo]
url = "https://pozhuai.com/mcp"
enabled = true
```

**Cursor / Claude Desktop (`mcp.json`)**

```json
{
  "mcpServers": {
    "pozoo": {
      "url": "https://pozhuai.com/mcp"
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
