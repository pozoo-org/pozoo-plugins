import fs from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const CODEX_BEGIN = "# BEGIN pozoo managed MCP";
const CODEX_END = "# END pozoo managed MCP";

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

function parseCodexManagedBlock(raw) {
  const pattern = new RegExp(
    `${escapeRegExp(CODEX_BEGIN)}\\r?\\n([\\s\\S]*?)${escapeRegExp(CODEX_END)}`,
  );
  const match = raw.match(pattern);
  const entries = new Map();
  if (!match) return entries;
  const sectionRegex = /\[mcp_servers\.([A-Za-z0-9_-]+)\]\r?\n([\s\S]*?)(?=\r?\n\[mcp_servers\.|$)/g;
  let m;
  while ((m = sectionRegex.exec(match[1])) !== null) {
    const serverName = m[1];
    const urlMatch = m[2].match(/url\s*=\s*"([^"]+)"/);
    if (urlMatch && urlMatch[1]) {
      entries.set(serverName, urlMatch[1]);
    }
  }
  return entries;
}

function stripCodexManagedBlock(raw) {
  const pattern = new RegExp(
    `\\r?\\n?${escapeRegExp(CODEX_BEGIN)}[\\s\\S]*?${escapeRegExp(CODEX_END)}\\r?\\n?`,
    "g",
  );
  return raw.replace(pattern, "\n").replace(/\n{3,}/g, "\n\n").trimEnd();
}

function renderCodexManagedBlock(entriesMap) {
  if (entriesMap.size === 0) return "";
  const blocks = [];
  for (const [serverName, url] of entriesMap.entries()) {
    blocks.push(`[mcp_servers.${serverName}]\nurl = "${url}"\nenabled = true`);
  }
  return `${CODEX_BEGIN}\n${blocks.join("\n\n")}\n${CODEX_END}\n`;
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

export async function configureClients({ profiles, clients, home = homedir() }) {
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

      const entries = parseCodexManagedBlock(existing);
      for (const profile of profiles) {
        entries.set(profile.serverName, profile.mcpUrl);
      }

      const stripped = stripCodexManagedBlock(existing);
      const block = renderCodexManagedBlock(entries);
      const next = stripped ? `${stripped}\n\n${block}` : block;
      await atomicWriteText(configPath, next);
      results.push({
        client,
        path: configPath,
        servers: profiles.map((p) => ({ name: p.serverName, url: p.mcpUrl })),
      });
      continue;
    }

    const doc = await readJsonSafe(configPath);
    if (!doc.mcpServers || typeof doc.mcpServers !== "object" || Array.isArray(doc.mcpServers)) {
      doc.mcpServers = {};
    }
    for (const profile of profiles) {
      if (client === "claude") {
        doc.mcpServers[profile.serverName] = {
          type: "http",
          url: profile.mcpUrl,
        };
      } else {
        doc.mcpServers[profile.serverName] = {
          url: profile.mcpUrl,
        };
      }
    }
    await atomicWriteText(configPath, `${JSON.stringify(doc, null, 2)}\n`);
    results.push({
      client,
      path: configPath,
      servers: profiles.map((p) => ({ name: p.serverName, url: p.mcpUrl })),
    });
  }

  return results;
}

export async function uninstallClientConfigs({ profiles, clients, home = homedir() }) {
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
      const entries = parseCodexManagedBlock(existing);
      const removed = [];
      for (const profile of profiles) {
        if (entries.delete(profile.serverName)) {
          removed.push(profile.serverName);
        }
      }
      const stripped = stripCodexManagedBlock(existing);
      const block = renderCodexManagedBlock(entries);
      const next = block ? (stripped ? `${stripped}\n\n${block}` : block) : (stripped ? `${stripped}\n` : "");
      if (removed.length > 0) {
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
      for (const profile of profiles) {
        if (Object.prototype.hasOwnProperty.call(doc.mcpServers, profile.serverName)) {
          delete doc.mcpServers[profile.serverName];
          removed.push(profile.serverName);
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

export async function inspectClientConfigs({ profiles, clients, home = homedir() }) {
  const out = {};

  for (const client of clients) {
    const configPath = getClientConfigPath(client, home);
    const serverStatus = {};

    if (client === "codex") {
      let raw = "";
      try {
        raw = await fs.readFile(configPath, "utf8");
      } catch {
        raw = "";
      }
      const managed = parseCodexManagedBlock(raw);
      for (const profile of profiles) {
        const managedUrl = managed.get(profile.serverName);
        const looseRegex = new RegExp(
          `\\[mcp_servers\\.${escapeRegExp(profile.serverName)}\\][\\s\\S]*?url\\s*=\\s*"([^"]+)"`,
        );
        const looseMatch = raw.match(looseRegex);
        const detectedUrl = managedUrl || (looseMatch ? looseMatch[1] : null);
        serverStatus[profile.id] = {
          serverName: profile.serverName,
          configured: Boolean(detectedUrl),
          url: detectedUrl,
          matchesCurrent: detectedUrl === profile.mcpUrl,
        };
      }
      out[client] = { path: configPath, profiles: serverStatus };
      continue;
    }

    let doc = {};
    try {
      doc = await readJsonSafe(configPath);
    } catch {
      doc = {};
    }
    for (const profile of profiles) {
      const entry = doc.mcpServers?.[profile.serverName];
      const detectedUrl = entry && typeof entry.url === "string" ? entry.url : null;
      serverStatus[profile.id] = {
        serverName: profile.serverName,
        configured: Boolean(detectedUrl),
        url: detectedUrl,
        matchesCurrent: detectedUrl === profile.mcpUrl,
      };
    }
    out[client] = { path: configPath, profiles: serverStatus };
  }

  return out;
}
