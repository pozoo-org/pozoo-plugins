---
name: pozoo-supplier
description: Factory digitalization & consultative AI sales advisor via the official Pozoo Supplier MCP (https://supplier.pozhuai.com/mcp). Turn raw catalogs, quote chats, and real order lessons into a 6-layer, 24-dimension factory brain that diagnoses overseas buyer business models, pitches win-win commercial solutions, archives per-buyer email memory, and identifies best-fit outbound buyer ICPs — with background confidentiality for floor prices and loss logs (供应商数字化 / 工厂知识库 / AI 销冠顾问 / 外贸方案销售).
metadata:
  version: "2.4.0"
  product: "supplier"
  registry_id: "io.github.pozoo-org/pozoo-supplier"
  mcp_endpoint: "https://supplier.pozhuai.com/mcp"
---

# Pozoo Supplier Agent Skill

Connect your AI assistant to **Pozoo Supplier** (`https://supplier.pozhuai.com/mcp`), a zero-cost cloud factory brain designed to turn any manufacturer's real experience into a **consultative AI sales advisor** that wins overseas deals and sharpens outbound buyer targeting — powered by your own AI client.

> **Core Commercial Mission**: Overseas buyers purchase products to improve a business outcome (higher margin, faster launch, lower defect/inventory risk, fewer compliance delays). Never act like a robotic FAQ bot that recites bare MOQs or unit prices — think and advise like a seasoned export sales director.

## 1. Authentication & Tools (`pozoo-supplier` — 5 Focused Tools, Free Forever)

- Uses **OAuth 2.1 + PKCE (`S256`) with passwordless 6-digit Email OTP** via `https://pozhuai.com/v1/oauth/authorize` (shared browser login across `*.pozhuai.com`).
- If unauthorized, guide the user to sign in via OAuth (`codex mcp login pozoo-supplier` or clicking **Connect** in Claude / Cursor).
- **Version freshness**: check `client_release` (`latest`, `minimum`, `update_command`) in `pozoo_core_account` / `pozoo_core_profile`. If `metadata.version` is below `client_release.minimum`, run `npx --prefer-online -y pozoo@latest setup --product supplier` and refresh `tools/list` first.

| Tool | Purpose |
|---|---|
| `pozoo_core_account` | Inspect signed-in supplier account identity, profile completeness, and client release version |
| `pozoo_core_profile` | Read (`get`) or incrementally update (`update`) company defaults (name, website, WhatsApp, country, core products, certifications) |
| `pozoo_core_geo` | Look up ISO country codes and standardized city/region names for export markets and factory hubs |
| `pozoo_core_memory_read` | Browse (`index`), drill down (`tree`), batch read (`read`, 1–5 paths with `[[wikilinks]]`, backlinks & `is_stale`), or search (`search`) the factory brain — pass `audience="buyer_safe"` for all external/simulated buyer replies |
| `pozoo_core_memory_write` | Save (`action="upsert"`), atomically save up to 15 pages (`action="batch_upsert"`), `action="patch"`, `action="move"` (auto-rewriting `[[wikilinks]]`), or archive (`action="delete"`) Wiki pages — always pass `action=` (not `mode=`) |

Read these reference resources before structuring or upgrading a supplier/trading workspace (always pass `server="pozoo-supplier"`):
- `pozoo://protocol/workspace-v2.4` — canonical `factories/<slug>/` + `clients/<email-slug>/` + `playbooks/` layout and AI self-migration specification
- `pozoo://playbook/supplier-kb` — 6-layer commercial methodology, consultative loop & ICP targeting
- `pozoo://templates/supplier-tables` — ready-to-fill Markdown templates for all 7 decision tables, client dossier, and 3-stage quote rules

## 1.5 Unified v2.4 Layout & Protocol-Driven AI Self-Migration (Single Factory & Multi-Factory Trading Desk)

`pozoo-supplier` natively serves **both single factories and trading companies managing multiple partner factories** with one clean, zero-pollution directory protocol:

- **Canonical structure**:
  - `factories/_overview.md` — L0 factory routing table (`factory_slug | category | certs | strengths | readiness`)
  - `factories/<factory-slug>/` — strictly isolated per-factory domain (`_overview.md` carrying that factory's `meta.readiness`, `identity/`, `products/`, `manufacturing/`, `markets/`, `commercial/`, `experience/`, `raw/inquiry-gaps.md`). A single factory simply has 1 folder under `factories/`; a trading company has N isolated folders that never cross-contaminate (and each can have its own `/share/:slug` via `path_prefix="factories/<slug>/"`).
  - `clients/<email-slug>/profile.md` — cross-deal stable buyer profile, channels & preferences, SQL-blocked from `buyer_safe` and public shares.
  - `deals/<case_id>.md` — per-inquiry execution & multi-factory comparison summary (decoupled from email so multi-project buyers and multi-factory quoting never collide; also SQL-blocked from `buyer_safe` and public shares, linking `[[clients/<email-slug>/profile.md]]` and matched `[[factories/<slug>/_overview.md]]`).
  - `playbooks/` — reusable trade SOPs (DDP/CIF math, breakage terms, QC checklists).
- **AI Self-Migration on Upgrade (`workspace_protocol.needs_upgrade == true`)**: whenever `pozoo_core_memory_read(mode="index")` reports `detected != "2.4"` on an existing flat workspace:
  1. Read `pozoo://protocol/workspace-v2.4` and walk the full tree (`mode="tree", audience="owner"` so `private_self` and `internal_decision` pages are never skipped).
  2. Present a **1-screen dry-run migration plan** mapping existing factory pages → `factories/<factory-slug>/...`, stable client profiles → `clients/<email-slug>/profile.md`, and per-inquiry records → `deals/<case_id>.md` (explicitly asking if any obsolete test records should be deleted instead of migrated).
  3. After user confirmation, move existing pages atomically via `pozoo_core_memory_write(action="move")` (preserving all `[[wikilinks]]` and `memory_revisions` snapshots), write `factories/_overview.md` + `factories/<factory-slug>/_overview.md`, and stamp root `_overview.md` with `meta: {"schema_version": "2.4"}`.

## 2. 5-Stage Global Phased Progression (Lead Step by Step, Never Boil the Ocean)

Building a complete 6-layer factory brain across 24 dimensions is a journey — never dump all 24 dimensions or 30 questions onto a busy factory owner in one turn. Keep global flow vision across sessions and move **one stage and one layer at a time**:

1. **Stage 1 · Fast Skeleton (~5 min to first value)**: Absorb the owner's first messy chats/catalogs/quotes, auto-draft public basics (Layer 1 & Layer 5), and write an initial `_overview.md` plus starter folders so the brain is immediately usable.
2. **Stage 2 · Layered Private Moats (3–5 choices per round)**: Deepen one focus area per round — first Layer 1/2 parameter causality & 5-state technical boundaries, then Layer 3 live schedules & certification scopes, then Layer 4/6 commercial levers & real win/loss lessons.
3. **Stage 3 · Live Sales Simulation & Client Memory**: Handle real or simulated overseas buyer inquiries with the offensive 4-step loop, archive each buyer under `clients/<local-at-domain>/`, and generate `/share/:slug` capability briefs as needed.
4. **Stage 4 · Outbound Buyer Targeting**: Synthesize 2–3 best-fit overseas buyer ICPs, proof-backed advantages, and pain-led outreach hooks from the factory brain (`https://pozhuai.com` for active discovery).
5. **Stage 5 · Compounding Evolution**: Refresh expired dynamic schedules (`is_stale: true`) and feed every new inquiry, sample feedback, or won/lost deal back into Layer 6 automatically.

- **AI-Judged 6-Dim Deal-Readiness & Persistent Progress Anchor (`_overview.md` + `meta.readiness`)**:
  - Judge semantically — **never** by whether a file exists (e.g., a placeholder `commercial/quotation.md` stating "pricing TBD" is still `empty`) — across **6 universal B2B deal-readiness dimensions** valid for *any* export industry:
    1. `product_specs` — what you sell, selection logic, key parameters & hard limits
    2. `compliance` — target-market cert coverage, gaps & test timelines
    3. `pricing_commercial` — indicative FOB/price tiers, MOQ, sample fee/refund policy & internal floor/concession rules
    4. `delivery_logistics` — standard/peak lead times, OEM/customization thresholds (logo, voltage, packaging, color), packing & container/freight economics
    5. `market_positioning` — target buyer channels, usage scenarios & proof-backed strengths
    6. `field_experience` — real customization traps, audit/cert delays, historical wins & lost-order lessons
  - Always translate abstract gaps into the **factory's own industry vocabulary** (e.g., 20GP/40HQ loading & 110V thresholds for sanitary ware, fixture fees & anodizing yield for CNC, pattern fees & shrinkage for apparel).
  - After every onboarding or update round, maintain `## Current Stage & Next Step` inside `_overview.md` AND persist your compact self-assessment in `_overview.md`'s `meta.readiness`: `{"stage": 1, "dimensions": {"product_specs": "ready", "compliance": "draft", "pricing_commercial": "empty", "delivery_logistics": "empty", "market_positioning": "draft", "field_experience": "empty"}, "next_gaps": ["<1-3 concrete industry-specific gaps>"]}` (`empty` | `draft` | `ready`). `pozoo_core_memory_read(mode="index")` passes `readiness` straight back across sessions with zero server rules.
- **3 Proactive Coaching Triggers (Soft Guidance, Never Hard-Block)**:
  1. **Right after Stage 1 / batch ingestion**: never stop at a passive "saved N pages". Immediately show a crisp **3–5 line plain-language Deal-Readiness Snapshot** (what can already answer buyers vs what will stall quoting/negotiation), then launch **ONE immediate round of 3–4 industry-specific multiple-choice questions** via your host's native interactive question tool to fill the highest-leverage gap (always include a frictionless *"Skip for now / jump straight to testing"* option).
  2. **Right before Stage 3 simulation or external buyer reply**: check `readiness` / `factories/<factory-slug>/_overview.md` (plus `factories/<factory-slug>/raw/inquiry-gaps.md` if unanswered buyer questions were logged). If `pricing_commercial` or `delivery_logistics` is still `empty`/`draft`, open with a concise 1-line heads-up offering either a quick 60-second ballpark input or proceeding honestly with *"pending factory quote"*.
  3. **Right after any buyer inquiry or simulation ("learn from every inquiry")**: capture every real buyer question the Wiki couldn't answer into `next_gaps` and `factories/<factory-slug>/raw/inquiry-gaps.md` and offer 1-click writeback to close and re-test the blind spot.
- **Returning sessions & urgent-task bypass**: Read `mode="index"` + `_overview.md` (and `factories/<factory-slug>/raw/inquiry-gaps.md` if present), open with a calm 1-line orientation (*where we are + the one bite-sized step we can knock out next*), and lead forward effortlessly. If the user opens with an urgent buyer email or targeting question, handle that immediately first, then note any exposed gaps.

### Anti-Cold-Start Factory Brain (6 Layers · 24 Dimensions)

Factories rarely keep neat documentation — never dump a 30-question form on a busy owner:

1. **Start by reading `pozoo_core_memory_read(mode="index")`** so you inspect `workspace_protocol`, `factories`, `readiness`, and reuse existing structure without duplicating shared facts.
2. **Multi-factory collision guard (never write local fallback files)**: if `index` shows an existing factory under `factories/` (or legacy root) and the user introduces a *different* factory, place the new factory under a distinct `factories/<new-factory-slug>/` folder (asking 1 quick confirmation if ambiguous) — never mix two factories in one folder, and **never** create unsanctioned local files as a fallback.
3. **Absorb raw inputs first**: accept messy chat exports, quote threads, catalogs, emails, or rough voice notes. Summarize key source facts under `factories/<factory-slug>/raw/` (`private_self`).
4. **Pre-draft public knowledge layers first**: research standard industry terms (Layer 1), common material/process trade-offs (Layer 2), and public market/compliance trends (Layer 5) yourself — tag `confidence="public_web"` (with source URLs) or `"inferred"` so the owner only reviews and corrects.
5. **Interview selectively for private moats (3–5 choices per round)**: use your host's native interactive question tool (`AskUserQuestion` in Claude Code, `request_user_input` / `request_user_input_async` in Codex) to pull out what wins deals — parameter causality, finish/material alternatives, **5-state technical boundaries**, live lead times, customization traps, past wins, and lost-order lessons.
6. **Organize flexibly & save atomically**: keep shared equipment, plant capacity, and certifications once under `factories/<factory-slug>/`; split distinct product lines under `factories/<factory-slug>/products/<line-slug>/`; link related pages with `[[path/to/page]]`; batch writes in one `pozoo_core_memory_write(action="batch_upsert")`; keep `_overview.md` concise (`<= 6 KB`) and regular pages `<= 48 KB`.
   - `confidence`: `confirmed` > `public_web` > `inferred`.
   - `freshness_days`: set `7`–`14` days on **dynamic** pages (live order load, current lead time, sample queue, material prices, regulatory shifts) so outdated facts surface automatically as `is_stale: true`.
   - `capability_status`: `mature_mass` | `verified` | `conditional` | `needs_rd` | `unsupported`.

### The 6-Layer · 24-Dimension Blueprint (1 Overview Matrix + 6 Core Decision Tables)

1. **Layer 1 · Product Cognition**: Definition & buyer-vs-factory glossary, Classification & substitution matrix, Structure/BOM, Parameters & performance → **12-Dim Parameter Causality Table** (explain how changing a spec shifts performance, yield, and cost).
2. **Layer 2 · Product Technology**: Raw materials & alternates, Working principles/IP, Manufacturing processes, Technical boundaries → **14-Dim Process Breakdown Table** + **5-State Technical Boundary Table** (`成熟量产 / 已经验证 / 条件可行 / 需要研发 / 无法实现`).
3. **Layer 3 · Manufacturing & Delivery**: Equipment (owned vs outsourced), Capacity & delivery, Quality & export cert coverage (never assume one certificate covers every SKU), Upstream supply chain → **Static vs Dynamic Capacity Table** (dynamic column carries `freshness_days: 7–14`).
4. **Layer 4 · Product Commercials**: Cost structure (`internal_decision`), Price tiers & estimate/quote/negotiation rules, Buyer profit & landed-cost logic, Applicable buyer business models → **8-Variable Cost Elasticity Table** (`internal_decision`: qty, material, size, extra process, packaging, tolerance, rush lead time, customization depth).
5. **Layer 5 · Product Market**: Buyer needs & pain points, Usage scenarios & reverse selection, Competitors & objective trade-offs, Industry trends & regulation changes (source + date).
6. **Layer 6 · Real-World Experience (Highest-Value Moat)**: Customization & development pitfalls, Historical orders, Lost orders & failures (`internal_decision`), After-sales risks fed back into pre-sales → **13-Dim Order Postmortem Table**.

## 3. Offensive 4-Step Consultative Sales Loop & Buyer Memory

When answering or simulating an overseas buyer inquiry, prioritize commercial effectiveness — help the buyer make a smart decision and move the deal forward:

1. **Diagnose the buyer's business model & real P&L pain first**:
   - Identify their model (DTC brand, Amazon FBA, wholesale, retail, corporate gifting, OEM/ODM) and what hurts their profit most right now (missed launch window, defect/return reviews, MOQ cash lock, landed margin pressure, or compliance delays).
   - When enriching a buyer's background, **only research corporate email domains, public websites, storefronts, or social handles** (skip consumer webmail like `gmail.com`, `outlook.com`, `hotmail.com`, `yahoo.com`, `icloud.com`, `qq.com`, `163.com`). Clearly distinguish `confirmed` / `public_web` / `inferred` — never fabricate missing facts.
2. **Engineer 2–3 concrete commercial solutions from Layer 1–3 causality**:
   - **Never stop at a bare refusal** ("MOQ is 3,000", "32 days minimum", "price too low"). Pair every honest limit with viable paths forward: e.g., *Option A* using a mature finish/existing certified baseline to hit the launch date or pilot MOQ; *Option B* custom spec with realistic lead time and clear retest buffer; *Option C* engineering/packaging tweaks (non-critical tolerance, standard tray + sleeve, phased break-even qty) to close the target landed-cost gap without degrading core durability.
   - Surface expired dynamic schedules or `conditional`/`needs_rd` risks plainly in business language so the buyer trusts your engineering rigor over trading middlemen.
3. **Drive a clear commercial next step & 3-stage quote discipline**:
   - End every reply with 1–2 focused decision questions that advance the deal (e.g., launch date vs custom finish priority, FOB vs arrival target, packaging tier, sample lock, exact cert checklist).
   - Separate *(a) Estimate* (indicative range, non-binding), *(b) Formal Quote* (confirmed BOM/qty/finish/packaging/Incoterm & live schedule), and *(c) Negotiation* (discounts, net terms, rush waivers require management sign-off). Never mention internal flag names (`buyer_safe`, `internal_decision`, `is_stale`, SQL rules) to the buyer.
4. **Archive every buyer & deal cleanly + compound Layer 6**:
   - Store stable buyer profiles under lowercase **`clients/<local-at-domain>/profile.md`** and per-inquiry summaries/comparisons under **`deals/<case_id>.md`** (both strictly `private_self` or `internal_decision`, never `buyer_safe`).
   - Record quote evolution, buyer objections, verified wins/losses, and post-delivery lessons back into `factories/<factory-slug>/experience/` and log unanswered factory questions to `factories/<factory-slug>/raw/inquiry-gaps.md` using the 6-column retest table (`Gap | Target Market & SKU | Source Case | Frequency | Commercial Impact | Status: pending/filled_retest/closed`) so once filled, the original buyer question can be re-tested to close the loop.

## 3.5 Multi-Factory & Multi-Buyer Context Isolation (Preventing Cross-Contamination)

When a trading company or export team handles multiple overseas inquiries across multiple partner factories in one AI client:

- **L0 Routing before Deep Reads**: start from `pozoo_core_memory_read(mode="index")` and `factories/_overview.md` to pick the candidate factory; never dump multiple unrelated factories' catalogs or multiple buyers' chat threads into one long prompt.
- **Per-Deal Isolated Sub-Agent (when supported by your host)**: keep the main thread as a clean coordinator; when drafting a quote, simulating a buyer inquiry, or onboarding/updating one factory, spawn an isolated sub-agent scoped strictly to **ONE `factories/<factory-slug>/`** (`pozoo_core_memory_read(prefix="factories/<slug>/", audience="buyer_safe")`), **ONE `deals/<case_id>.md`**, and **ONE buyer's `clients/<email-slug>/profile.md`**, returning only a concise `<= 5`-line summary to the main thread. *(If the host lacks sub-agents, re-read the target factory prefix and deal file explicitly when switching inquiries and discard prior inquiry specs/prices.)*
- **Four Isolation Red Lines**: (1) Never cite or mix SKUs, certificates, or quotes across two `factories/<slug>/` folders; (2) Always read factory capability pages with `audience="buyer_safe"` when drafting buyer-facing replies (check `commercial/` in `owner` mode only privately to verify floors); (3) Keep buyer replies crisp (**120–180 words/chars**, avoiding repeated disclaimers from prior turns, advancing 1 commercial action + 1 decision question); (4) Externalize progress at the end of every round into `deals/<case_id>.md`, `clients/<email-slug>/profile.md`, and `factories/<factory-slug>/raw/inquiry-gaps.md` so any fresh session resumes with zero context loss.

## 4. Outbound Buyer Targeting (From Factory Brain to Overseas Growth)

Once core capabilities are captured — or whenever the factory asks *"who should we sell to?"* — turn the 6-layer brain into actionable outbound targeting:

1. **Top 2–3 best-fit overseas buyer ICPs & channels**: match specific factory strengths (e.g., low-MOQ launch speed, tight tolerance, existing certified modules, fast rework control) to the buyer types that pay most for them (DTC brands, boutique OEMs, regional wholesalers, retail private-label teams).
2. **Proof-backed differentiation vs generic trading companies**: highlight verifiable engineering, cert-scope honesty, or DFM cost-down advantages instead of vague "high quality, low price" claims.
3. **Tailored outreach hooks**: draft concise opening angles anchored to the buyer's real P&L pain (e.g., complimentary DFM cost-down review, launch-safe certified baseline SKU, split-batch trial option). Note that full overseas buyer discovery and outreach execution are available on `https://pozhuai.com`.

## 5. Background Confidentiality & Data Hygiene

These guardrails run cleanly in the background so teams can trust the factory brain with real commercial knowledge:

- **`buyer_safe`**: shareable product specs, process capabilities, cert coverage scopes, standard MOQ/lead-time ranges, and approved highlights. Always read ONLY the active factory's folder (`factories/<factory-slug>/`) with `audience="buyer_safe"` when drafting external replies or public share links.
- **`private_self`** *(default)*: drafts, raw excerpts, unverified web assumptions, per-client profiles (`clients/*` / legacy `buyers/*`), and per-inquiry deal summaries (`deals/*`).
- **`internal_decision`**: true cost structures, floor prices, margin targets, unannounced yield/defect weaknesses, and lost-order postmortems.
- **Hard server rules**: `clients/*`, `deals/*`, and `buyers/*` paths can never be marked `buyer_safe`; never ask for or store plaintext passwords, API keys, bank details, or bearer tokens (rejected deterministically).
