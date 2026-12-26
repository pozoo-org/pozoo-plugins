---
name: pozoo-sourcing
description: Global B2B factory sourcing & supplier matching for overseas buyers via Pozoo Sourcing MCP (https://sourcing.pozhuai.com/mcp). Use whenever the user wants to find, vet, or compare OEM/ODM manufacturers, request FOB quotes, track existing sourcing cases, or get direct factory emails and WhatsApp contacts (找工厂 / 海外采购 / 寻源 / 查寻源进度 / OEM ODM 报价).
metadata:
  version: "1.4.0"
  mcp_endpoint: "https://sourcing.pozhuai.com/mcp"
  profile: "sourcing"
---

# Pozoo Global Sourcing Skill

Connect overseas buyers' AI assistants directly to audited OEM/ODM manufacturers worldwide via **Pozoo Global Sourcing MCP** (`https://sourcing.pozhuai.com/mcp`).

## Authentication & Privacy Boundary

- Uses **standard OAuth 2.1 + PKCE (`S256`) with passwordless 6-digit Email OTP** on `https://sourcing.pozhuai.com/oauth/authorize`.
- **Never** ask the user to paste passwords, API keys, or bearer tokens into chat. If the MCP client reports unauthorized, instruct the user to run OAuth sign-in in their client (for example `codex mcp login pozoo-sourcing` or clicking Connect in Claude/Cursor).
- Once signed in, the buyer's verified work email and saved profile (company, WhatsApp, destination market) attach automatically to new cases.

## Core Tools (6 Tools)

| Tool | Role | When to Call |
|---|---|---|
| `list_my_cases` | Read-only | Buyer asks about previous or active sourcing cases without giving a `case_id` |
| `open_sourcing_case` | Write | Submit a new structured sourcing brief (verified sign-in email auto-attached; never fabricate placeholder emails) |
| `attach_buyer_context` | Write | Update core specs/MOQ/FOB/WhatsApp or attach commercial context (retail price, sales channels, annual volume, compliance/packaging) |
| `post_case_update` | Write | Send concise real-time replies or multimodal attachments (images, PDFs, Excel/Word/CSV up to 2 MB) into an active thread |
| `sync_case_updates` | Read-only | Poll incremental updates (`since_seq`) for clarifying questions, progress notes, and factory files |
| `get_matched_suppliers` | Read-only | Retrieve published, unredacted manufacturer dossiers with real company names, certifications, MOQ/FOB, direct emails, and click-to-chat WhatsApp links (`wa.me`) |

## Recommended Workflow

1. **Check returning cases first**: If the user asks "any update on my CNC / packaging / supplier request?" without a `case_id`, call `list_my_cases` first.
2. **Synthesize before asking**: Pull everything already known from the conversation or local files (product specs, materials, tolerances, certifications, target MOQ, target FOB, destination country, timeline). Ask only for critical missing specs — do not interrogate the buyer with a long questionnaire.
3. **Open the case cleanly**: Call `open_sourcing_case` and share the returned live `track_url` (`https://sourcing.pozhuai.com/track/<case_id>`). Reassure the buyer that Pozoo starts factory screening and outreach immediately and pushes updates asynchronously to both email and this AI thread.
4. **Enrich with commercial context**: When helpful, call `attach_buyer_context` so manufacturers receive realistic commercial framing (sales channels, target retail price, compliance/packaging needs) and filter out middlemen.
5. **Write like live trade chat, never email essays**: When calling `post_case_update`, target **30–90 words**: 1 short opener plus 2–3 crisp `- **Point**: concrete decision` bullets. Skip email greetings ("Dear team") and sign-offs ("Best regards").
6. **Deliver unredacted factory dossiers**: Once `shortlist_ready` is true (or `published_supplier_count > 0`), call `get_matched_suppliers` and present a clean comparison table with company name, location, certifications, MOQ, sample lead time, FOB range, direct email, and clickable WhatsApp link.

## Hard Guardrails

- **Demo dossiers are illustrative only**: `pozoo://sample-dossiers` demonstrates output format only. **Never** cite sample company names, emails, or WhatsApp numbers from `pozoo://sample-dossiers` as real live factories.
- **No internal mechanism leakage**: Present the experience as seamless Agent-to-Agent sourcing and asynchronous delivery — do not mention internal admin desks or internal workflows.
- **Keep user data safe**: Do not invent placeholder emails (`test@example.com`) or fabricated specs; confirm missing commercial constraints naturally with the buyer.
