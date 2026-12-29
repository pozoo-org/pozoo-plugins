export const PACKAGE_NAME = "pozoo";
export const PACKAGE_VERSION = "2.3.0";

export const SUPPORTED_CLIENTS = ["codex", "claude", "cursor"];

/**
 * Product-scoped remote MCP servers & independent Agent Skills.
 * Single npm package (`pozoo`) distributing strictly isolated vertical surfaces
 * (`sourcing`, `growth`) alongside the unified dual-sided entry (`all`).
 */
export const PRODUCTS = {
  sourcing: {
    id: "sourcing",
    serverName: "pozoo-sourcing",
    legacyServerNames: [],
    skillName: "pozoo-sourcing",
    skillSourceDir: "sourcing",
    legacySkillNames: [],
    registryId: "io.github.pozoo-org/pozoo-sourcing",
    mcpUrl: "https://sourcing.pozhuai.com/mcp",
    websiteUrl: "https://sourcing.pozhuai.com/mcp-setup",
    title: "Pozoo Sourcing",
    summary: "Global B2B OEM/ODM factory sourcing MCP — match audited factories, FOB quotes, and direct WhatsApp contacts (free forever)",
    loginHint: "codex mcp login pozoo-sourcing",
  },
  growth: {
    id: "growth",
    serverName: "pozoo-growth",
    legacyServerNames: [],
    skillName: "pozoo-growth",
    skillSourceDir: "growth",
    legacySkillNames: [],
    registryId: "io.github.pozoo-org/pozoo",
    mcpUrl: "https://pozhuai.com/mcp/growth",
    websiteUrl: "https://pozhuai.com/integrations/",
    title: "Pozoo Growth",
    summary: "AI export growth MCP — overseas B2B buyer discovery, decision-maker research, 6-platform creator sourcing, customs intel & outreach",
    loginHint: "codex mcp login pozoo-growth",
  },
  supplier: {
    id: "supplier",
    serverName: "pozoo-supplier",
    legacyServerNames: [],
    skillName: "pozoo-supplier",
    skillSourceDir: "supplier",
    legacySkillNames: [],
    registryId: "io.github.pozoo-org/pozoo-supplier",
    mcpUrl: "https://supplier.pozhuai.com/mcp",
    websiteUrl: "https://supplier.pozhuai.com/mcp-setup",
    title: "Pozoo Supplier",
    summary: "Supplier & factory AI digitalization MCP — 6-layer capability Wiki, confidentiality isolation, and buyer-safe sales simulation (free)",
    loginHint: "codex mcp login pozoo-supplier",
  },
  all: {
    id: "all",
    serverName: "pozoo",
    legacyServerNames: [],
    skillName: "pozoo",
    skillSourceDir: "pozoo",
    legacySkillNames: [],
    registryId: "io.github.pozoo-org/pozoo",
    mcpUrl: "https://pozhuai.com/mcp",
    websiteUrl: "https://pozhuai.com/integrations/",
    title: "Pozoo",
    summary: "Dual-sided global B2B trade MCP: free OEM/ODM factory sourcing plus overseas buyer, creator, and customs growth",
    loginHint: "codex mcp login pozoo",
  },
};

export const SUPPORTED_PRODUCTS = Object.keys(PRODUCTS);

/** Default unified entry point (kept for backward-compatible library imports). */
export const POZOO_SERVER = PRODUCTS.all;

export function resolveProduct(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return PRODUCTS.all;
  }
  const key = String(raw).trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(PRODUCTS, key)) {
    throw new Error(
      `Unknown product "${raw}". Supported products: ${SUPPORTED_PRODUCTS.join(", ")}`,
    );
  }
  return PRODUCTS[key];
}

export function resolveClients(raw) {
  if (!raw || raw.trim().toLowerCase() === "all") {
    return [...SUPPORTED_CLIENTS];
  }
  const parts = raw
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const part of parts) {
    if (!SUPPORTED_CLIENTS.includes(part)) {
      throw new Error(
        `Unknown client "${part}". Supported clients: ${SUPPORTED_CLIENTS.join(", ")}`,
      );
    }
    if (!seen.has(part)) {
      seen.add(part);
      out.push(part);
    }
  }
  return out;
}
