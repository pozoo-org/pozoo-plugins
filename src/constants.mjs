export const PACKAGE_NAME = "pozoo";
export const PACKAGE_VERSION = "1.4.0";

export const SUPPORTED_CLIENTS = ["codex", "claude", "cursor"];

/**
 * Unified Pozoo capability profiles.
 * One brand npm package (`pozoo`) serves all user roles while keeping each
 * remote MCP server lean and purpose-built so AI context stays clean.
 */
export const PROFILES = {
  sourcing: {
    id: "sourcing",
    serverName: "pozoo-sourcing",
    skillName: "pozoo-sourcing",
    mcpUrl: "https://sourcing.pozhuai.com/mcp",
    websiteUrl: "https://sourcing.pozhuai.com/mcp-setup",
    role: "Overseas buyers",
    title: "Pozoo Global Sourcing",
    summary: "Find audited OEM/ODM factories, FOB quotes, and direct WhatsApp contacts (6 MCP tools)",
    loginHint: "codex mcp login pozoo-sourcing",
  },
  growth: {
    id: "growth",
    serverName: "pozoo",
    skillName: "pozoo-growth",
    mcpUrl: "https://api.pozhuai.com/mcp",
    websiteUrl: "https://pozhuai.com/integrations/",
    role: "Exporters & B2B sellers",
    title: "Pozoo B2B Growth & Customs",
    summary: "Discover overseas B2B buyers, 6-platform creators, and global customs records (48 MCP tools)",
    loginHint: "codex mcp login pozoo",
  },
};

export const PROFILE_IDS = Object.keys(PROFILES);
export const DEFAULT_PROFILE = "sourcing";

export function resolveProfiles(raw) {
  const input = (raw ?? DEFAULT_PROFILE).trim().toLowerCase();
  if (!input) return [PROFILES[DEFAULT_PROFILE]];
  if (input === "all") return PROFILE_IDS.map((id) => PROFILES[id]);

  const parts = input
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const part of parts) {
    const profile = PROFILES[part];
    if (!profile) {
      throw new Error(
        `Unknown profile "${part}". Supported profiles: ${PROFILE_IDS.join(", ")}, all`,
      );
    }
    if (!seen.has(profile.id)) {
      seen.add(profile.id);
      out.push(profile);
    }
  }
  return out;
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
