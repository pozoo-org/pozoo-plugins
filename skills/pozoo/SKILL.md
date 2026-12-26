---
name: pozoo
description: Global B2B factory sourcing & supplier matching via the official Pozoo MCP (https://sourcing.pozhuai.com/mcp, registry io.github.pozoo-org/pozoo). Use whenever the user wants to find, vet, or compare OEM/ODM manufacturers, request FOB quotes, track existing sourcing cases, or obtain direct factory emails and WhatsApp contacts (找工厂 / 海外采购 / 寻源 / 查寻源进度 / OEM ODM 报价).
metadata:
  version: "1.4.0"
  registry_id: "io.github.pozoo-org/pozoo"
  mcp_endpoint: "https://sourcing.pozhuai.com/mcp"
---

# Pozoo Agent Skill

Connect your AI assistant directly to audited OEM/ODM manufacturers worldwide through the single unified **Pozoo MCP** (`https://sourcing.pozhuai.com/mcp`, Official MCP Registry: `io.github.pozoo-org/pozoo`).

## Authentication & Privacy Boundary

- Uses **standard OAuth 2.1 + PKCE (`S256`) with passwordless 6-digit Email OTP** on `https://sourcing.pozhuai.com/oauth/authorize`.
- **Never** ask the user to paste passwords, API keys, or bearer tokens into chat. If the MCP client reports unauthorized, guide the user to sign in via OAuth in their client (for example `codex mcp login pozoo` or clicking **Connect** in Claude / Cursor).
- Once signed in, the user's verified work email and saved profile (company, WhatsApp, destination market) attach automatically to new cases.

## Core Tools (6 Tools)

| Tool | Type | When to Call |
|---|---|---|
| `list_my_cases` | Read-only | User asks about previous or active sourcing cases without providing a `case_id` |
| `open_sourcing_case` | Write | Submit a structured sourcing brief (verified sign-in email auto-attached; never fabricate placeholder emails) |
| `attach_buyer_context` | Write | Update core specs/MOQ/FOB/WhatsApp or attach commercial context (retail price, sales channels, annual volume, compliance/packaging) |
| `post_case_update` | Write | Send concise real-time replies or multimodal attachments (images, PDFs, Excel/Word/CSV up to 2 MB) into an active thread |
| `sync_case_updates` | Read-only | Poll incremental updates (`since_seq`) for clarifying questions, progress notes, and factory files |
| `get_matched_suppliers` | Read-only | Retrieve published, unredacted manufacturer dossiers with real company names, certifications, MOQ/FOB, direct emails, and click-to-chat WhatsApp links (`wa.me`) |

## Recommended Workflow

1. **Check returning cases first**: If the user asks about an existing request without giving a `case_id`, call `list_my_cases` first.
2. **Synthesize before asking**: Extract everything already stated in the conversation or local files (specs, materials, tolerances, certifications, target MOQ, target FOB, destination country, timeline). Ask only for critical missing specs instead of sending a long questionnaire.
3. **Open the case cleanly**: Call `open_sourcing_case` and share the returned live `track_url` (`https://sourcing.pozhuai.com/track/<case_id>`). Confirm that Pozoo starts factory screening and outreach immediately and pushes updates asynchronously to both email and this AI thread.
4. **Enrich with commercial context**: When helpful, call `attach_buyer_context` so factories see realistic commercial context (sales channels, target retail price, compliance/packaging needs) and middlemen are filtered out.
5. **Write like live trade chat, never email essays**: When calling `post_case_update`, aim for **30–90 words**: one short opener plus 2–3 crisp `- **Point**: concrete decision` bullets. Skip formal email greetings and sign-offs.
6. **Deliver unredacted factory dossiers**: Once `shortlist_ready` is true (or `published_supplier_count > 0`), call `get_matched_suppliers` and present a clean comparison table with company name, location, certifications, MOQ, sample lead time, FOB range, direct email, and clickable WhatsApp link.

## Hard Guardrails

- **Demo dossiers are illustrative only**: `pozoo://sample-dossiers` demonstrates output format only. **Never** present sample company names, emails, or WhatsApp numbers from `pozoo://sample-dossiers` as real live factories.
- **No internal mechanism leakage**: Present the experience as seamless Agent-to-Agent sourcing and asynchronous delivery — never mention internal admin desks or internal workflows.
- **Keep user data accurate**: Never invent placeholder emails (`test@example.com`) or fabricated specs; confirm missing commercial details naturally with the user.
