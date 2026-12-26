export const PACKAGE_NAME = "pozoo";
export const PACKAGE_VERSION = "1.4.3";

export const SUPPORTED_CLIENTS = ["codex", "claude", "cursor"];

/**
 * Single unified Pozoo remote MCP server & Skill identity.
 * All Pozoo capabilities converge behind this single brand entry point.
 */
export const POZOO_SERVER = {
  serverName: "pozoo",
  legacyServerNames: ["pozoo-sourcing"],
  skillName: "pozoo",
  legacySkillNames: ["pozoo-sourcing", "pozoo-growth"],
  registryId: "io.github.pozoo-org/pozoo",
  mcpUrl: "https://pozhuai.com/mcp",
  websiteUrl: "https://pozhuai.com/integrations/",
  title: "Pozoo",
  summary: "Dual-sided global B2B trade MCP: free OEM/ODM factory sourcing plus overseas buyer, creator, and customs growth",
  loginHint: "codex mcp login pozoo",
};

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
