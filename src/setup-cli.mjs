import { execFile } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { configureClients, inspectClientConfigs, uninstallClientConfigs } from "./configure.mjs";
import {
  PACKAGE_NAME,
  PACKAGE_VERSION,
  POZOO_SERVER,
  PRODUCTS,
  resolveClients,
  resolveProduct,
} from "./constants.mjs";
import { compareSemver, inspectInstalledSkill, installSkill, uninstallSkill } from "./install-skill.mjs";
import { verifyRemoteMcpOAuth } from "./mcp-check.mjs";
import { formatPrettyEvent, watchSourcingCase } from "./watch.mjs";
import { runSalesWorker } from "./worker.mjs";

const execFileAsync = promisify(execFile);
const NPM_LATEST_URL = "https://registry.npmjs.org/pozoo/latest";

async function runCodexMcpListJson() {
  const opts = {
    timeout: 2500,
    windowsHide: true,
    maxBuffer: 2 * 1024 * 1024,
  };
  try {
    return await execFileAsync("codex", ["mcp", "list", "--json"], opts);
  } catch (err) {
    const code = err && typeof err === "object" ? err.code : "";
    if (process.platform === "win32" && (code === "ENOENT" || code === "EINVAL" || code === "EACCES")) {
      return await execFileAsync(
        process.env.ComSpec || "cmd.exe",
        ["/d", "/c", "codex.cmd", "mcp", "list", "--json"],
        opts,
      );
    }
    throw err;
  }
}

export async function detectCodexAuthStatus({ serverName, home = homedir() } = {}) {
  if (!serverName) return "unknown";
  if (path.resolve(String(home)) !== path.resolve(homedir())) {
    return "unknown";
  }
  try {
    const { stdout } = await runCodexMcpListJson();
    const parsed = JSON.parse(stdout);
    if (!Array.isArray(parsed)) return "unknown";
    const match = parsed.find((entry) => entry && entry.name === serverName);
    if (!match) return "not_logged_in";
    const raw = String(match.auth_status || "").trim().toLowerCase();
    if (raw === "o_auth" || raw === "bearer_token") return "authenticated";
    if (raw === "not_logged_in") return "not_logged_in";
    return "unknown";
  } catch {
    return "unknown";
  }
}

async function fetchLatestNpmVersion({ fetchImpl = globalThis.fetch, timeoutMs = 1800 } = {}) {
  if (typeof fetchImpl !== "function") return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetchImpl(NPM_LATEST_URL, {
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
    if (!resp || !resp.ok) return null;
    const data = await resp.json();
    const ver = typeof data?.version === "string" ? data.version.trim() : "";
    return /^\d+\.\d+\.\d+$/.test(ver) ? ver : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function buildUpdateCommand(server) {
  const id = server?.id || "all";
  return id === "all"
    ? "npx --prefer-online -y pozoo@latest setup"
    : `npx --prefer-online -y pozoo@latest setup --product ${id}`;
}

const VALUE_FLAGS = new Set([
  "product",
  "clients",
  "since-seq",
  "since-brief-revision",
  "max-events",
  "timeout",
  "role",
  "base-url",
  "api-origin",
  "mcp-url",
  "token",
  "workspace",
  "worker-id",
  "label",
  "codex-model",
  "wait-seconds",
]);

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("-")) {
      positionals.push(token);
      continue;
    }
    if (
      token === "--json" ||
      token === "--skip-verify" ||
      token === "--force" ||
      token === "--once" ||
      token === "--follow" ||
      token === "-f" ||
      token === "--pretty" ||
      token === "--quiet" ||
      token === "-q" ||
      token === "-h" ||
      token === "--help" ||
      token === "-v" ||
      token === "--version"
    ) {
      flags[token.replace(/^-+/, "")] = true;
      continue;
    }
    const eqIdx = token.indexOf("=");
    if (eqIdx > 0) {
      const key = token.slice(0, eqIdx).replace(/^-+/, "");
      const val = token.slice(eqIdx + 1);
      if (VALUE_FLAGS.has(key) && val.trim() === "") {
        throw new Error(`Flag --${key} requires a value.`);
      }
      flags[key] = val;
      continue;
    }
    const key = token.replace(/^-+/, "");
    const next = argv[i + 1];
    if (VALUE_FLAGS.has(key)) {
      if (next === undefined || next.startsWith("-") || next.trim() === "") {
        throw new Error(`Flag --${key} requires a value.`);
      }
      flags[key] = next;
      i += 1;
      continue;
    }
    if (next !== undefined && !next.startsWith("-")) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = true;
    }
  }
  return { positionals, flags };
}

function parseNonNegativeNumberFlag(flags, name, defaultValue, { integer = false } = {}) {
  if (flags[name] === undefined) return defaultValue;
  if (typeof flags[name] !== "string" || flags[name].trim() === "") {
    throw new Error(`Flag --${name} requires a numeric value.`);
  }
  const num = Number(flags[name].trim());
  if (!Number.isFinite(num) || num < 0 || (integer && !Number.isInteger(num))) {
    throw new Error(`Invalid --${name} value "${flags[name]}".`);
  }
  return num;
}

export function formatHelp() {
  return [
    `${PACKAGE_NAME} v${PACKAGE_VERSION} — Official Pozoo MCP & Agent Skill Installer`,
    "",
    "Usage:",
    "  pozoo setup [--product sourcing|supplier|growth|all] [--clients codex,claude,cursor] [--skip-verify] [--force] [--json]",
    "  pozoo prepare [--product sourcing|supplier|growth|all] [--clients codex,claude,cursor] [--force] [--json]",
    "  pozoo status [--product sourcing|supplier|growth|all] [--clients codex,claude,cursor] [--skip-verify] [--json]",
    "  pozoo watch <case_id> [--since-seq N] [--since-brief-revision N] [--max-events N | --follow] [--timeout SEC] [--role specialist|all] [--pretty] [--quiet]",
    "  pozoo worker [--api-origin URL] [--workspace SLUG] [--token KEY] [--codex-model MODEL] [--once] [--json]",
    "  pozoo uninstall [--product sourcing|supplier|growth|all] [--clients codex,claude,cursor] [--json]",
    "",
    "Products (strictly isolated remote MCP + dedicated Skill, coexist cleanly):",
    `  sourcing  ${PRODUCTS.sourcing.serverName.padEnd(15)} ${PRODUCTS.sourcing.mcpUrl}`,
    `  supplier  ${PRODUCTS.supplier.serverName.padEnd(15)} ${PRODUCTS.supplier.mcpUrl}`,
    `  growth    ${PRODUCTS.growth.serverName.padEnd(15)} ${PRODUCTS.growth.mcpUrl}`,
    `  all       ${PRODUCTS.all.serverName.padEnd(15)} ${PRODUCTS.all.mcpUrl}  (default)`,
    "",
    "Auth:",
    "  Centralized OAuth 2.1 + PKCE (S256) with passwordless 6-digit Email OTP on https://pozhuai.com",
    "",
    "Examples:",
    "  npx -y pozoo setup --product sourcing                        # Install isolated Buyer Factory Sourcing MCP & Skill",
    "  npx -y pozoo setup --product supplier                        # Install isolated Supplier Capability Wiki MCP & Skill",
    "  npx -y pozoo setup --product growth                          # Install isolated Export Growth MCP & Skill",
    "  npx -y pozoo setup                                           # Install unified Pozoo MCP & Skill",
    "  npx -y pozoo watch case_xxx --since-seq 1 --max-events 1     # Stream live sourcing replies/shortlists as NDJSON",
    "  npx -y pozoo status --product sourcing                       # Check local config & live OAuth 2.1 health",
    "  npx -y pozoo uninstall                                       # Remove all Pozoo MCP configs & Skills cleanly",
    "",
  ].join("\n");
}

export async function runPozooCli(
  argv,
  {
    home = homedir(),
    fetchImpl = globalThis.fetch,
    server = null,
    codexAuthDetector = detectCodexAuthStatus,
    writeStdout = null,
    writeStderr = null,
    signal = undefined,
    retryDelaysMs = undefined,
    serverChunkSec = undefined,
    workerExecutor = undefined,
  } = {},
) {
  const asJson = argv.includes("--json");

  try {
    const { positionals, flags } = parseArgs(argv);
    const cmd = positionals[0] || "";

    if (flags.version || flags.v) {
      return {
        exitCode: 0,
        text: asJson
          ? JSON.stringify({ name: PACKAGE_NAME, version: PACKAGE_VERSION }, null, 2)
          : `${PACKAGE_NAME} ${PACKAGE_VERSION}`,
      };
    }

    if (!cmd || cmd === "help" || flags.help || flags.h) {
      return { exitCode: 0, text: formatHelp() };
    }

    if (cmd === "worker") {
      const apiOrigin = typeof flags["api-origin"] === "string" ? flags["api-origin"] : undefined;
      const mcpUrl = typeof flags["mcp-url"] === "string" ? flags["mcp-url"] : undefined;
      const token =
        typeof flags.token === "string" && flags.token.trim()
          ? flags.token.trim()
          : String(process.env.POZOO_API_KEY || "").trim();
      const workspaceSlug = typeof flags.workspace === "string" ? flags.workspace.trim() : "";
      const workerId = typeof flags["worker-id"] === "string" ? flags["worker-id"].trim() : "";
      const label = typeof flags.label === "string" ? flags.label.trim() : "";
      const codexModel = typeof flags["codex-model"] === "string" ? flags["codex-model"].trim() : "";
      const waitSeconds = parseNonNegativeNumberFlag(flags, "wait-seconds", 20);
      const once = Boolean(flags.once);
      const buffered = [];
      const emit = (ev) => {
        const line = JSON.stringify(ev);
        if (writeStdout) writeStdout(line);
        else buffered.push(line);
      };
      const summary = await runSalesWorker({
        apiOrigin,
        mcpUrl,
        token,
        workspaceSlug,
        workerId,
        label,
        codexModel,
        waitSeconds,
        once,
        fetchImpl,
        ...(workerExecutor ? { executor: workerExecutor } : {}),
        signal,
        retryDelaysMs,
        onLog: emit,
      });
      if (asJson && !writeStdout) {
        return { exitCode: 0, text: JSON.stringify(summary, null, 2) };
      }
      return { exitCode: 0, text: buffered.join("\n") };
    }

    if (cmd === "watch") {
      const caseId = positionals[1] || "";
      if (!caseId) {
        return {
          exitCode: 1,
          text: asJson
            ? JSON.stringify({ ok: false, error: "case_id required: pozoo watch <case_id>" }, null, 2)
            : "Error: case_id required.\n\nUsage: pozoo watch <case_id> [--since-seq N] [--max-events 1 | --follow] [--timeout 1800]",
        };
      }
      const follow = Boolean(flags.follow || flags.f);
      const pretty = Boolean(flags.pretty);
      const quiet = Boolean(flags.quiet || flags.q);
      const sinceSeq = parseNonNegativeNumberFlag(flags, "since-seq", 0, { integer: true });
      const sinceBriefRevision = parseNonNegativeNumberFlag(flags, "since-brief-revision", 0, {
        integer: true,
      });
      const maxEvents = parseNonNegativeNumberFlag(flags, "max-events", follow ? 0 : 1, {
        integer: true,
      });
      const timeoutSec = parseNonNegativeNumberFlag(flags, "timeout", 1800);
      const role = typeof flags.role === "string" ? flags.role : "specialist";
      const baseUrl = typeof flags["base-url"] === "string" ? flags["base-url"] : undefined;

      const bufferedOut = [];
      const emitLine = (line) => {
        if (writeStdout) {
          writeStdout(line);
        } else {
          bufferedOut.push(line);
        }
      };

      await watchSourcingCase({
        caseId,
        sinceSeq,
        sinceBriefRevision,
        maxEvents,
        timeoutSec,
        role,
        baseUrl,
        fetchImpl,
        signal,
        retryDelaysMs,
        serverChunkSec,
        onEvent: (event) => {
          emitLine(pretty ? formatPrettyEvent(event) : JSON.stringify(event));
        },
        onStatus: (line) => {
          if (!quiet && writeStderr) {
            writeStderr(line);
          }
        },
      });
      return { exitCode: 0, text: bufferedOut.join("\n") };
    }

    const clients = resolveClients(typeof flags.clients === "string" ? flags.clients : undefined);
    const hasExplicitProduct = typeof flags.product === "string" && flags.product.trim().length > 0;
    const activeServer = server || resolveProduct(hasExplicitProduct ? flags.product : undefined);

    if (cmd === "setup") {
      let verification = null;
      if (!flags["skip-verify"]) {
        verification = await verifyRemoteMcpOAuth(activeServer.mcpUrl, { fetchImpl });
      }

      const configured = await configureClients({ clients, home, server: activeServer });
      const skill = await installSkill({
        clients,
        home,
        force: Boolean(flags.force),
        server: activeServer,
      });

      const authStatus = {};
      if (clients.includes("codex") && typeof codexAuthDetector === "function") {
        authStatus.codex = await codexAuthDetector({ serverName: activeServer.serverName, home });
      }
      if (clients.includes("claude")) authStatus.claude = "unknown";
      if (clients.includes("cursor")) authStatus.cursor = "unknown";

      const codexAuth = authStatus.codex || "unknown";
      const codexNextStep =
        codexAuth === "authenticated"
          ? "Already authenticated via OAuth (no re-login needed)."
          : activeServer.loginHint;

      const payload = {
        ok: true,
        command: "setup",
        product: activeServer.id || "all",
        serverName: activeServer.serverName,
        version: PACKAGE_VERSION,
        registryId: activeServer.registryId,
        mcpUrl: activeServer.mcpUrl,
        clients,
        verification,
        configured,
        skill,
        authStatus,
        nextSteps: {
          codex: codexNextStep,
          claudeOrCursor: `Open Claude / Cursor and click Connect for "${activeServer.serverName}" (${activeServer.mcpUrl})`,
        },
      };

      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }

      const lines = [
        `${activeServer.title} v${PACKAGE_VERSION} configured for: ${clients.join(", ")}`,
        "",
      ];
      for (const c of configured) {
        lines.push(`  [MCP]   ${c.client.padEnd(7)} -> ${c.server.name} (${c.server.url}) in ${c.path}`);
      }
      const skillVerNote =
        skill.action === "upgraded" && skill.previousVersion
          ? `v${skill.previousVersion} -> v${skill.version}`
          : `v${skill.version || skill.installedVersion}`;
      lines.push(`  [Skill] ${skill.skill.padEnd(14)} -> ${skill.action} (${skillVerNote})`);
      const needsCodexLogin = clients.includes("codex") && codexAuth !== "authenticated";
      const hasGuiClient = clients.includes("claude") || clients.includes("cursor");
      if (clients.includes("codex") && codexAuth === "authenticated") {
        lines.push("", "OAuth status:");
        lines.push(`  • Codex: already authenticated for "${activeServer.serverName}" (no re-login needed)`);
        if (hasGuiClient) {
          lines.push(`  • Claude / Cursor (if not yet connected): connect "${activeServer.serverName}" and approve in browser`);
        }
      } else if (needsCodexLogin || hasGuiClient) {
        const heading =
          codexAuth === "not_logged_in"
            ? "Next step — sign in via OAuth 2.1 (6-digit Email OTP):"
            : "Next step — sign in via OAuth 2.1 (if not already signed in):";
        lines.push("", heading);
        if (clients.includes("codex")) {
          lines.push(`  • Codex: ${activeServer.loginHint}`);
        }
        if (hasGuiClient) {
          lines.push(`  • Claude / Cursor: connect "${activeServer.serverName}" and approve in browser`);
        }
      }
      return { exitCode: 0, text: lines.join("\n") };
    }

    if (cmd === "prepare") {
      const skill = await installSkill({
        clients,
        home,
        force: Boolean(flags.force),
        server: activeServer,
      });
      const payload = {
        ok: true,
        command: "prepare",
        product: activeServer.id || "all",
        version: PACKAGE_VERSION,
        clients,
        skill,
      };
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }
      return {
        exitCode: 0,
        text: `[Skill] ${skill.skill}: ${skill.action} (v${skill.version || skill.installedVersion})`,
      };
    }

    if (cmd === "status") {
      let latestNpmVersion = null;
      let remote = null;
      if (!flags["skip-verify"]) {
        const [remoteOutcome, npmVer] = await Promise.all([
          verifyRemoteMcpOAuth(activeServer.mcpUrl, { fetchImpl }).catch((err) => ({
            mcpUrl: activeServer.mcpUrl,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          })),
          fetchLatestNpmVersion({ fetchImpl }),
        ]);
        remote = remoteOutcome;
        latestNpmVersion = npmVer;
      }

      const targetVersion =
        latestNpmVersion && compareSemver(latestNpmVersion, PACKAGE_VERSION) > 0
          ? latestNpmVersion
          : PACKAGE_VERSION;
      const clientConfigs = await inspectClientConfigs({ clients, home, server: activeServer });
      const installedSkill = await inspectInstalledSkill({
        clients,
        home,
        server: activeServer,
        targetVersion,
      });

      const cliOutdated = Boolean(latestNpmVersion && compareSemver(PACKAGE_VERSION, latestNpmVersion) < 0);
      const updateAvailable = Boolean(cliOutdated || installedSkill.outdated);
      const updateCommand = buildUpdateCommand(activeServer);

      const installedProducts = {};
      if (!hasExplicitProduct && !server) {
        for (const [pid, prod] of Object.entries(PRODUCTS)) {
          const cfgs = await inspectClientConfigs({ clients, home, server: prod });
          const sk = await inspectInstalledSkill({ clients, home, server: prod, targetVersion });
          const anyConfigured = Object.values(cfgs).some((c) => c.configured);
          const anySkill = Object.values(sk.clients).some((c) => c.installed);
          if (anyConfigured || anySkill) {
            installedProducts[pid] = {
              serverName: prod.serverName,
              mcpUrl: prod.mcpUrl,
              clients: cfgs,
              skill: sk,
            };
          }
        }
      }

      const authStatus = {};
      if (clients.includes("codex") && typeof codexAuthDetector === "function") {
        authStatus.codex = await codexAuthDetector({ serverName: activeServer.serverName, home });
      }
      if (clients.includes("claude")) authStatus.claude = "unknown";
      if (clients.includes("cursor")) authStatus.cursor = "unknown";

      const payload = {
        ok: true,
        command: "status",
        product: activeServer.id || "all",
        serverName: activeServer.serverName,
        version: PACKAGE_VERSION,
        cliVersion: PACKAGE_VERSION,
        installedSkillVersion: installedSkill.installedVersion,
        latestVersion: targetVersion,
        npmLatestVersion: latestNpmVersion,
        updateAvailable,
        updateCommand,
        registryId: activeServer.registryId,
        clients: clientConfigs,
        authStatus,
        skill: installedSkill,
        ...(Object.keys(installedProducts).length > 0 ? { installedProducts } : {}),
        remote,
      };
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }
      const lines = [
        `${activeServer.title} Status (${activeServer.serverName} -> ${activeServer.mcpUrl})`,
        `  CLI Version:     v${PACKAGE_VERSION}${latestNpmVersion ? ` (npm latest: v${latestNpmVersion})` : ""}`,
        `  Installed Skill: ${installedSkill.installedVersion ? `v${installedSkill.installedVersion}` : "not-set"}${updateAvailable ? `  [Update available -> v${targetVersion}]` : "  (up to date)"}`,
        "",
      ];
      for (const client of clients) {
        const st = clientConfigs[client];
        const sk = installedSkill.clients[client];
        const skillLabel = !sk?.installed
          ? "not-set"
          : sk.outdated && sk.version
            ? `installed (v${sk.version} -> update to v${targetVersion})`
            : sk.version
              ? `installed (v${sk.version})`
              : "installed";
        const authTag = client === "codex" && authStatus.codex ? ` | Auth=${authStatus.codex}` : "";
        lines.push(
          `  ${client.padEnd(7)} MCP=${st.configured ? (st.matchesCurrent ? "configured" : `custom(${st.url})`) : "not-set"}${authTag} | Skill=${skillLabel}`,
        );
      }
      if (updateAvailable) {
        lines.push("", `  [Update] Run: ${updateCommand}`);
      }
      const siblingIds = Object.keys(installedProducts).filter((id) => id !== (activeServer.id || "all"));
      if (siblingIds.length > 0) {
        lines.push("", `  [Other Installed Products] ${siblingIds.join(", ")}`);
      }
      if (remote) {
        lines.push(
          "",
          `  [Remote] ${remote.ok ? "OK" : "FAIL"} (${remote.mcpUrl}${remote.ok ? `, HTTP ${remote.challengeStatus}, PKCE S256=${remote.pkceS256}` : `: ${remote.error}`})`,
        );
      }
      return { exitCode: 0, text: lines.join("\n") };
    }

    if (cmd === "uninstall") {
      // Without --product, remove all Pozoo-managed vertical & unified entries cleanly;
      // with --product <id>, remove only that product without disturbing siblings.
      const targetServers =
        server || hasExplicitProduct ? [activeServer] : Object.values(PRODUCTS);
      const removedConfigs = await uninstallClientConfigs({
        clients,
        home,
        server: activeServer,
        servers: targetServers,
      });
      const removedSkill = await uninstallSkill({
        clients,
        home,
        server: activeServer,
        servers: targetServers,
      });
      const payload = {
        ok: true,
        command: "uninstall",
        product: hasExplicitProduct ? activeServer.id : "all-installed",
        clients,
        removedConfigs,
        removedSkill,
      };
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }
      const label = hasExplicitProduct ? activeServer.title : "all Pozoo";
      return {
        exitCode: 0,
        text: `Removed ${label} MCP config and Skill from: ${clients.join(", ")}`,
      };
    }

    return {
      exitCode: 1,
      text: asJson
        ? JSON.stringify({ ok: false, error: `Unknown command: ${cmd}` }, null, 2)
        : `Unknown command: ${cmd}\n\nRun "pozoo --help" for usage.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      exitCode: 1,
      text: asJson ? JSON.stringify({ ok: false, error: msg }, null, 2) : `Error: ${msg}`,
    };
  }
}

export { POZOO_SERVER };
