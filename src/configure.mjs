import fs from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

import { POZOO_SERVER } from "./constants.mjs";

const LEGACY_CODEX_BEGIN = "# BEGIN pozoo managed MCP";
const LEGACY_CODEX_END = "# END pozoo managed MCP";

function codexBeginMarker(serverName) {
  return `# BEGIN pozoo managed MCP (${serverName})`;
}

function codexEndMarker(serverName) {
  return `# END pozoo managed MCP (${serverName})`;
}

async function atomicWriteText(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, content, "utf8");
  await fs.rename(tmpPath, filePath);
}

export function getClientConfigPath(client, home = homedir()) {
  if (client === "codex") return path.join(home, ".codex", "config.toml");
  if (client === "claude") return path.join(home, ".claude.json");
  if (client === "cursor") return path.join(home, ".cursor", "mcp.json");
  throw new Error(`Unsupported MCP client: ${client}`);
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseCodexSections(body) {
  const entries = new Map();
  const sectionRegex = /\[mcp_servers\.([A-Za-z0-9_-]+)\]\r?\n([\s\S]*?)(?=\r?\n\[mcp_servers\.|$)/g;
  let m;
  while ((m = sectionRegex.exec(body)) !== null) {
    const serverName = m[1];
    const urlMatch = m[2].match(/url\s*=\s*"([^"]+)"/);
    if (urlMatch && urlMatch[1]) {
      entries.set(serverName, urlMatch[1]);
    }
  }
  return entries;
}

function parseAllCodexManagedBlocks(raw) {
  const entries = new Map();
  // Scoped per-server managed blocks
  const scopedPattern = /# BEGIN pozoo managed MCP \(([A-Za-z0-9_-]+)\)\r?\n([\s\S]*?)# END pozoo managed MCP \(\1\)/g;
  let m;
  while ((m = scopedPattern.exec(raw)) !== null) {
    for (const [name, url] of parseCodexSections(m[2])) {
      entries.set(name, url);
    }
  }
  // Legacy unlabelled managed block
  const legacyPattern = new RegExp(
    `${escapeRegExp(LEGACY_CODEX_BEGIN)}\\r?\\n([\\s\\S]*?)${escapeRegExp(LEGACY_CODEX_END)}`,
    "g",
  );
  while ((m = legacyPattern.exec(raw)) !== null) {
    for (const [name, url] of parseCodexSections(m[1])) {
      if (!entries.has(name)) entries.set(name, url);
    }
  }
  return entries;
}

function renderCodexManagedBlock(serverName, mcpUrl) {
  return `${codexBeginMarker(serverName)}\n[mcp_servers.${serverName}]\nurl = "${mcpUrl}"\nenabled = true\n${codexEndMarker(serverName)}\n`;
}

function stripCodexManagedServer(raw, serverNamesToRemove) {
  const removeSet = new Set(serverNamesToRemove);
  let next = raw;

  // 1. Strip any scoped block matching the target server name(s)
  for (const name of removeSet) {
    const scopedPattern = new RegExp(
      `\\r?\\n?${escapeRegExp(codexBeginMarker(name))}[\\s\\S]*?${escapeRegExp(codexEndMarker(name))}\\r?\\n?`,
      "g",
    );
    next = next.replace(scopedPattern, "\n");
  }

  // 2. Migrate any legacy unmarked managed block: drop target server(s) and preserve sibling servers in scoped blocks
  const legacyPattern = new RegExp(
    `\\r?\\n?${escapeRegExp(LEGACY_CODEX_BEGIN)}\\r?\\n([\\s\\S]*?)${escapeRegExp(LEGACY_CODEX_END)}\\r?\\n?`,
    "g",
  );
  next = next.replace(legacyPattern, (_full, inner) => {
    const entries = parseCodexSections(inner);
    const preserved = [];
    for (const [name, url] of entries) {
      if (!removeSet.has(name)) {
        preserved.push(renderCodexManagedBlock(name, url).trimEnd());
      }
    }
    return preserved.length > 0 ? `\n\n${preserved.join("\n\n")}\n` : "\n";
  });

  return next.replace(/\n{3,}/g, "\n\n").trim();
}

async function readJsonSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (err && err.code === "ENOENT") return {};
    throw new Error(`Invalid JSON in ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function isPozooManagedUrl(url) {
  return typeof url === "string" && /^https:\/\/([a-z0-9-]+\.)?(pozhuai\.com|pozoo\.[a-z]+|shanechang\.workers\.dev)\//i.test(url);
}

export async function configureClients({ clients, home = homedir(), server = POZOO_SERVER }) {
  const results = [];

  for (const client of clients) {
    const configPath = getClientConfigPath(client, home);

    if (client === "codex") {
      let existing = "";
      try {
        existing = await fs.readFile(configPath, "utf8");
      } catch (err) {
        if (!err || err.code !== "ENOENT") throw err;
      }

      const removeTargets = [server.serverName, ...(server.legacyServerNames || [])];
      const stripped = stripCodexManagedServer(existing, removeTargets);
      const block = renderCodexManagedBlock(server.serverName, server.mcpUrl);
      const next = stripped ? `${stripped}\n\n${block}` : block;
      await atomicWriteText(configPath, next);
      results.push({
        client,
        path: configPath,
        server: { name: server.serverName, url: server.mcpUrl },
      });
      continue;
    }

    const doc = await readJsonSafe(configPath);
    if (!doc.mcpServers || typeof doc.mcpServers !== "object" || Array.isArray(doc.mcpServers)) {
      doc.mcpServers = {};
    }

    for (const legacyName of server.legacyServerNames || []) {
      const legacyEntry = doc.mcpServers[legacyName];
      if (legacyEntry && isPozooManagedUrl(legacyEntry.url)) {
        delete doc.mcpServers[legacyName];
      }
    }

    if (client === "claude") {
      doc.mcpServers[server.serverName] = {
        type: "http",
        url: server.mcpUrl,
      };
    } else {
      doc.mcpServers[server.serverName] = {
        url: server.mcpUrl,
      };
    }

    await atomicWriteText(configPath, `${JSON.stringify(doc, null, 2)}\n`);
    results.push({
      client,
      path: configPath,
      server: { name: server.serverName, url: server.mcpUrl },
    });
  }

  return results;
}

export async function uninstallClientConfigs({ clients, home = homedir(), server = POZOO_SERVER, servers = null }) {
  const targetServers = Array.isArray(servers) && servers.length > 0 ? servers : [server];
  const allNames = [...new Set(targetServers.flatMap((s) => [s.serverName, ...(s.legacyServerNames || [])]))];
  const results = [];

  for (const client of clients) {
    const configPath = getClientConfigPath(client, home);

    if (client === "codex") {
      let existing = "";
      try {
        existing = await fs.readFile(configPath, "utf8");
      } catch {
        results.push({ client, path: configPath, removed: [] });
        continue;
      }
      const managed = parseAllCodexManagedBlocks(existing);
      const removed = [];
      for (const name of allNames) {
        if (managed.has(name)) removed.push(name);
      }
      if (removed.length > 0) {
        const stripped = stripCodexManagedServer(existing, removed);
        const next = stripped ? `${stripped}\n` : "";
        await atomicWriteText(configPath, next);
      }
      results.push({ client, path: configPath, removed });
      continue;
    }

    let doc;
    try {
      doc = await readJsonSafe(configPath);
    } catch {
      results.push({ client, path: configPath, removed: [] });
      continue;
    }

    const removed = [];
    if (doc.mcpServers && typeof doc.mcpServers === "object") {
      for (const name of allNames) {
        if (Object.prototype.hasOwnProperty.call(doc.mcpServers, name)) {
          delete doc.mcpServers[name];
          removed.push(name);
        }
      }
    }
    if (removed.length > 0) {
      await atomicWriteText(configPath, `${JSON.stringify(doc, null, 2)}\n`);
    }
    results.push({ client, path: configPath, removed });
  }

  return results;
}

export async function inspectClientConfigs({ clients, home = homedir(), server = POZOO_SERVER }) {
  const out = {};

  for (const client of clients) {
    const configPath = getClientConfigPath(client, home);

    if (client === "codex") {
      let raw = "";
      try {
        raw = await fs.readFile(configPath, "utf8");
      } catch {
        raw = "";
      }
      const managed = parseAllCodexManagedBlocks(raw);
      const detectCodex = (name) => {
        if (managed.has(name)) return managed.get(name);
        const looseRegex = new RegExp(
          `\\[mcp_servers\\.${escapeRegExp(name)}\\][\\s\\S]*?url\\s*=\\s*"([^"]+)"`,
        );
        const m = raw.match(looseRegex);
        return m ? m[1] : null;
      };

      const url = detectCodex(server.serverName);
      const legacy = (server.legacyServerNames || [])
        .map((name) => ({ name, url: detectCodex(name) }))
        .filter((x) => Boolean(x.url));

      out[client] = {
        path: configPath,
        serverName: server.serverName,
        configured: Boolean(url),
        url,
        matchesCurrent: url === server.mcpUrl,
        legacyDetected: legacy,
      };
      continue;
    }

    let doc = {};
    try {
      doc = await readJsonSafe(configPath);
    } catch {
      doc = {};
    }

    const entry = doc.mcpServers?.[server.serverName];
    const url = entry && typeof entry.url === "string" ? entry.url : null;
    const legacy = (server.legacyServerNames || [])
      .map((name) => ({
        name,
        url: typeof doc.mcpServers?.[name]?.url === "string" ? doc.mcpServers[name].url : null,
      }))
      .filter((x) => Boolean(x.url));

    out[client] = {
      path: configPath,
      serverName: server.serverName,
      configured: Boolean(url),
      url,
      matchesCurrent: url === server.mcpUrl,
      legacyDetected: legacy,
    };
  }

  return out;
}
