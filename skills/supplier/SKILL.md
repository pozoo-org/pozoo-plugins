---
name: pozoo-supplier
description: Supplier & factory AI digitalization via the official Pozoo Supplier MCP (https://supplier.pozhuai.com/mcp). Turn raw catalogs, quotes, chat logs, and real production experience into a flexible 6-layer 24-dimension cloud Wiki with database-enforced confidentiality (buyer_safe vs internal_decision), stale-schedule TTL tracking, and per-buyer email memory archives for consultative AI sales simulation (供应商数字化 / 工厂知识库 / AI 销售顾问 / 能力档案).
metadata:
  version: "2.3.0"
  product: "supplier"
  registry_id: "io.github.pozoo-org/pozoo-supplier"
  mcp_endpoint: "https://supplier.pozhuai.com/mcp"
---

# Pozoo Supplier Agent Skill

Connect your AI assistant to **Pozoo Supplier** (`https://supplier.pozhuai.com/mcp`), a zero-cost cloud Markdown Wiki designed to turn any factory or supplier's real capabilities into a structured, searchable, permission-isolated long-term memory powered directly by your own AI.

## 1. Authentication & Privacy Boundary

- Uses **OAuth 2.1 + PKCE (`S256`) with passwordless 6-digit Email OTP** via `https://pozhuai.com/v1/oauth/authorize` (and shares browser login across `*.pozhuai.com`).
- **Never** ask the user to paste passwords, API keys, bank details, or bearer tokens into chat — and never save plaintext credentials into Wiki pages (rejected deterministically).
- If the MCP client reports unauthorized, guide the user to sign in via OAuth in their client (for example `codex mcp login pozoo-supplier` or clicking **Connect** in Claude / Cursor).
- **Version freshness**: `pozoo_core_account` and `pozoo_core_profile` include `client_release` (`latest`, `minimum`, `update_command`). If this installed Skill version (`metadata.version`) is below `client_release.minimum`, run `client_release.update_command` (`npx --prefer-online -y pozoo@latest setup --product supplier`) and refresh `tools/list` first before continuing.

## 2. Available Tools (`pozoo-supplier` — 5 Focused Tools, Free Forever)

| Tool | Purpose |
|---|---|
| `pozoo_core_account` | Inspect signed-in supplier account identity, profile completeness, and client release version |
| `pozoo_core_profile` | Read (`get`) or incrementally update (`update`) basic company contact defaults (company, website, WhatsApp, country, core products, certifications) |
| `pozoo_core_geo` | Look up ISO country codes and standardized city/region names for export markets and factory hubs |
| `pozoo_core_memory_read` | Browse (`index`), drill down (`tree`), batch read (`read`, 1–5 paths with `[[wikilinks]]`, backlinks & `is_stale`), or search (`search`) your supplier Wiki — pass `audience="buyer_safe"` for all external/simulated buyer replies |
| `pozoo_core_memory_write` | Save (`action="upsert"`), atomically save up to 15 pages (`action="batch_upsert"`), `action="patch"`, `action="move"` (auto-rewriting `[[wikilinks]]`), or archive (`action="delete"`) Wiki pages with optimistic revision checks — always pass `action=` (not `mode=`) |

Read both reference resources before structuring a new supplier workspace (always specify `server="pozoo-supplier"` when calling `read_mcp_resource`):
- `pozoo://playbook/supplier-kb` — 6-layer methodology & firewall discipline
- `pozoo://templates/supplier-tables` — ready-to-fill Markdown templates for all 7 decision tables, `buyers/` dossier, 3-stage quote rules, and onboarding checklist

## 3. Flexible Wiki Organization (Any Industry, 1 to N Product Lines)

You decide how to organize folders cleanly based on the supplier's actual business — no rigid product-specific database columns:

- **Start by reading `pozoo_core_memory_read(mode="index")`** so you reuse existing structure and never duplicate shared facts.
- **Shared facts once, differences in sub-folders**: keep company-wide equipment, plant capacity, and certifications once; split distinct product lines under `products/<line-slug>/`; link related pages with `[[path/to/page]]` wikilinks.
- **Size & clarity guardrails**: keep each `_overview.md` concise (`<= 6 KB`) and regular pages `<= 48 KB`. Give every page a sharp 1-line `summary` so directory trees stay fast to navigate.
- **Honest metadata (`meta`)**:
  - `confidence`: `confirmed` (explicitly confirmed by the supplier) > `public_web` (researched online, include URLs in `sources`) > `inferred` (preliminary estimate awaiting confirmation).
  - `freshness_days`: set short TTL (`7`–`14` days) on **dynamic** pages (live order load, current lead time, sample queue, raw-material prices, compliance updates) so outdated facts surface automatically as `is_stale: true`.
  - `capability_status`: `mature_mass` | `verified` | `conditional` | `needs_rd` | `unsupported`.

## 4. Confidentiality Firewall (`visibility`, Enforced in SQL)

Tag every page accurately so sensitive commercial knowledge stays protected by PostgreSQL:

- **`private_self`** *(default when omitted)*: working drafts, raw ingestion notes, unconfirmed public assumptions, prep checklists, and individual buyer dossiers (`buyers/*`).
- **`buyer_safe`**: customer-facing product definitions, process capabilities, certification coverage scopes, standard MOQ/lead-time ranges, and approved case highlights. Safe for external buyers, AI sales simulation, and read-only share links. **Hard rule: `buyers/*` paths are strictly forbidden from `buyer_safe` and rejected by the server — keep every buyer archive `private_self` or `internal_decision`.**
- **`internal_decision`**: **true cost structures, floor prices, margin targets, unannounced yield/defect weaknesses, lost-order postmortems, and internal buyer qualification notes.** Never visible when reading with `audience="buyer_safe"` or via public share links.

## 5. Anti-Cold-Start Ingestion Harness (Raw Materials → 6 Layers · 24 Dimensions)

Factories rarely have tidy documentation — never dump a 30-question form on a busy owner:

1. **Absorb raw inputs first**: accept messy chat exports, quote screenshots, catalogs, emails, or rough voice notes. Summarize key raw facts under `raw/` (`private_self`) without duplicating secrets.
2. **Pre-draft public knowledge layers first**: research standard industry terminology (Layer 1), common material/process principles (Layer 2), and public market/compliance trends (Layer 5) yourself — label them `confidence="public_web"` (with URLs) or `"inferred"` so the owner only reviews and corrects.
3. **Interview selectively for private moats (3–5 choices per round)**: use your host's native interactive question tool when available (`AskUserQuestion` in Claude Code, `request_user_input` / `request_user_input_async` in Codex) to pull out what only the factory knows — exact process limits, **5-state technical boundaries**, live capacity bottlenecks, true cost drivers, customization pitfalls, real wins, and lost-order lessons.
4. **Save atomically**: batch related pages in one `pozoo_core_memory_write(action="batch_upsert")` call and keep bucket `_overview.md` summaries sharp.

### The 6-Layer · 24-Dimension Blueprint (1 Overview Matrix + 6 Core Decision Tables = 7 Sheets)

1. **Layer 1 · Product Cognition**: Definition & buyer-vs-factory glossary, Classification & substitution matrix, Structure/BOM, Parameters & performance → **12-Dim Parameter Causality Table** (standard/adjustable/hard limits + performance & cost impact).
2. **Layer 2 · Product Technology**: Raw materials, Working principles/IP, Manufacturing processes, Technical boundaries → **14-Dim Process Breakdown Table** + **5-State Technical Boundary Table** (`成熟量产 / 已经验证 / 条件可行 / 需要研发 / 无法实现`, explicitly flagging items needing engineer sign-off).
3. **Layer 3 · Manufacturing & Delivery**: Equipment (owned vs outsourced), Capacity & delivery, Quality & export cert coverage (never assume one certificate covers every SKU), Upstream supply chain → **Static vs Dynamic Capacity Table** (dynamic column carries `freshness_days: 7–14`).
4. **Layer 4 · Product Commercials**: Cost structure (`internal_decision`), Price tiers & estimate/quote/negotiation rules, Buyer profit & landed-cost logic, Applicable buyer business models → **8-Variable Cost Elasticity Table** (`internal_decision`: qty, material, size, extra process, packaging, tolerance, rush lead time, customization depth).
5. **Layer 5 · Product Market**: Buyer needs & pain points, Usage scenarios & reverse selection, Competitors & objective trade-offs, Industry trends & regulation changes (attach source + date).
6. **Layer 6 · Real-World Experience (Top Priority Moat)**: Customization & development pitfalls, Historical orders, Lost orders & failures (`internal_decision`), After-sales risks fed back into pre-sales → **13-Dim Order Postmortem Table** (background, initial vs true need, solution, revisions, quotes, friction, win/loss reason, sampling, production issues, actual delivery, feedback, reorder).

## 6. Consultative AI Sales Simulation & Per-Buyer Email Archives

When responding to or simulating an incoming overseas buyer inquiry:

1. **Always enforce `audience="buyer_safe"`**: call `pozoo_core_memory_read(..., audience="buyer_safe")` so confidential costs, floor prices, and loss logs are strictly excluded by the database.
2. **Archive every buyer by email**: check/create `buyers/<email-slug>/` (`_overview.md` + profile/inquiry history, always tagged `private_self` or `internal_decision` — never `buyer_safe`). When enriching a buyer's background, **only use a corporate email domain** (never research consumer domains such as `gmail.com`, `outlook.com`, `hotmail.com`, `yahoo.com`, `icloud.com`, `qq.com`, or `163.com` as company websites). If a buyer provides a public website, storefront, or social handle, transparently research public context (`confirmed` / `public_web` / `inferred`). Never leak one buyer's details into another buyer's reply.
3. **3-stage quote discipline & natural phrasing**: separate *(a) Estimate* (indicative historical range, clearly non-binding), *(b) Formal Quote* (requires sales/PMC confirmation against live schedule & MOQ), and *(c) Negotiation* (discounts, net terms, rush waivers require management sign-off). In buyer-facing drafts, phrase risks and schedule checks naturally in plain business language — **never leak internal flag names** (`buyer_safe`, `internal_decision`, `is_stale`, SQL rules) to the buyer.
4. **Follow the 4-step consultative loop**: (1) Understand the buyer's business & real outcome goal → (2) Clarify product/market compliance & feasibility → (3) Recommend matching capabilities honestly (flagging `conditional`/`needs_rd` limits and expired dynamic lead times for human confirmation) → (4) Log verified deal/loss outcomes back into Layer 6 experience pages.
