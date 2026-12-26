import fs from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

import { POZOO_SERVER } from "./constants.mjs";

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

function renderCodexManagedBlock(server) {
  return `${CODEX_BEGIN}\n[mcp_servers.${server.serverName}]\nurl = "${server.mcpUrl}"\nenabled = true\n${CODEX_END}\n`;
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

      const stripped = stripCodexManagedBlock(existing);
      const block = renderCodexManagedBlock(server);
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

    // Migrate any legacy Pozoo-managed server keys cleanly to the single `pozoo` entry.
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

export async function uninstallClientConfigs({ clients, home = homedir(), server = POZOO_SERVER }) {
  const results = [];
  const allNames = [server.serverName, ...(server.legacyServerNames || [])];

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
      const managed = parseCodexManagedBlock(existing);
      const removed = [];
      for (const name of allNames) {
        if (managed.has(name)) removed.push(name);
      }
      if (removed.length > 0) {
        const stripped = stripCodexManagedBlock(existing);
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
      const managed = parseCodexManagedBlock(raw);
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
