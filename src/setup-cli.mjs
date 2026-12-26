import { homedir } from "node:os";

import { configureClients, inspectClientConfigs, uninstallClientConfigs } from "./configure.mjs";
import { PACKAGE_NAME, PACKAGE_VERSION, POZOO_SERVER, resolveClients } from "./constants.mjs";
import { inspectInstalledSkill, installSkill, uninstallSkill } from "./install-skill.mjs";
import { verifyRemoteMcpOAuth } from "./mcp-check.mjs";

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
      flags[token.slice(0, eqIdx).replace(/^-+/, "")] = token.slice(eqIdx + 1);
      continue;
    }
    const key = token.replace(/^-+/, "");
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("-")) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = true;
    }
  }
  return { positionals, flags };
}

export function formatHelp() {
  return [
    `${PACKAGE_NAME} v${PACKAGE_VERSION} — Official Pozoo MCP & Agent Skill Installer`,
    "",
    "Usage:",
    "  pozoo setup [--clients codex,claude,cursor] [--skip-verify] [--force] [--json]",
    "  pozoo prepare [--clients codex,claude,cursor] [--force] [--json]",
    "  pozoo status [--clients codex,claude,cursor] [--skip-verify] [--json]",
    "  pozoo uninstall [--clients codex,claude,cursor] [--json]",
    "",
    "Remote MCP:",
    `  Server:   ${POZOO_SERVER.serverName} (${POZOO_SERVER.registryId})`,
    `  Endpoint: ${POZOO_SERVER.mcpUrl}`,
    `  Auth:     OAuth 2.1 + PKCE (S256) with passwordless 6-digit Email OTP`,
    "",
    "Examples:",
    "  npx -y pozoo setup                         # Configure Codex, Claude Code & Cursor + install Skill",
    "  npx -y pozoo setup --clients codex         # Configure Codex only",
    "  npx -y pozoo status                        # Inspect local setup & live OAuth 2.1 endpoint health",
    "  npx -y pozoo uninstall                     # Remove Pozoo MCP config & Skill cleanly",
    "",
  ].join("\n");
}

export async function runPozooCli(
  argv,
  { home = homedir(), fetchImpl = globalThis.fetch, server = POZOO_SERVER } = {},
) {
  const { positionals, flags } = parseArgs(argv);
  const cmd = positionals[0] || "";
  const asJson = Boolean(flags.json);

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

  try {
    const clients = resolveClients(typeof flags.clients === "string" ? flags.clients : undefined);

    if (cmd === "setup") {
      let verification = null;
      if (!flags["skip-verify"]) {
        verification = await verifyRemoteMcpOAuth(server.mcpUrl, { fetchImpl });
      }

      const configured = await configureClients({ clients, home, server });
      const skill = await installSkill({
        clients,
        home,
        force: Boolean(flags.force),
        server,
      });

      const payload = {
        ok: true,
        command: "setup",
        version: PACKAGE_VERSION,
        registryId: server.registryId,
        mcpUrl: server.mcpUrl,
        clients,
        verification,
        configured,
        skill,
        nextSteps: {
          codex: server.loginHint,
          claudeOrCursor: `Open Claude / Cursor and click Connect for "${server.serverName}" (${server.mcpUrl})`,
        },
      };

      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }

      const lines = [`Pozoo v${PACKAGE_VERSION} configured for: ${clients.join(", ")}`, ""];
      for (const c of configured) {
        lines.push(`  [MCP]   ${c.client.padEnd(7)} -> ${c.path}`);
      }
      lines.push(`  [Skill] ${skill.skill.padEnd(7)} -> ${skill.action} (v${skill.version || skill.installedVersion})`);
      lines.push("", "Next step — sign in via OAuth 2.1 (6-digit Email OTP):");
      if (clients.includes("codex")) {
        lines.push(`  • Codex: ${server.loginHint}`);
      }
      if (clients.includes("claude") || clients.includes("cursor")) {
        lines.push(`  • Claude / Cursor: reconnect "${server.serverName}" and approve in browser`);
      }
      return { exitCode: 0, text: lines.join("\n") };
    }

    if (cmd === "prepare") {
      const skill = await installSkill({
        clients,
        home,
        force: Boolean(flags.force),
        server,
      });
      const payload = {
        ok: true,
        command: "prepare",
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
      const clientConfigs = await inspectClientConfigs({ clients, home, server });
      const installedSkill = await inspectInstalledSkill({ clients, home, server });
      let remote = null;
      if (!flags["skip-verify"]) {
        try {
          remote = await verifyRemoteMcpOAuth(server.mcpUrl, { fetchImpl });
        } catch (err) {
          remote = {
            mcpUrl: server.mcpUrl,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      }

      const payload = {
        ok: true,
        command: "status",
        version: PACKAGE_VERSION,
        registryId: server.registryId,
        clients: clientConfigs,
        skill: installedSkill,
        remote,
      };
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }
      const lines = [`Pozoo v${PACKAGE_VERSION} Status (${server.registryId})`, ""];
      for (const client of clients) {
        const st = clientConfigs[client];
        const skillInstalled = installedSkill.clients[client]?.installed;
        lines.push(
          `  ${client.padEnd(7)} MCP=${st.configured ? (st.matchesCurrent ? "configured" : `custom(${st.url})`) : "not-set"} | Skill=${skillInstalled ? "installed" : "not-set"}`,
        );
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
      const removedConfigs = await uninstallClientConfigs({ clients, home, server });
      const removedSkill = await uninstallSkill({ clients, home, server });
      const payload = {
        ok: true,
        command: "uninstall",
        clients,
        removedConfigs,
        removedSkill,
      };
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }
      return {
        exitCode: 0,
        text: `Removed Pozoo MCP config and Skill from: ${clients.join(", ")}`,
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
