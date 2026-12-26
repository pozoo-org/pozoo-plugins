import { homedir } from "node:os";

import { configureClients, inspectClientConfigs, uninstallClientConfigs } from "./configure.mjs";
import {
  DEFAULT_PROFILE,
  PACKAGE_NAME,
  PACKAGE_VERSION,
  PROFILE_IDS,
  PROFILES,
  resolveClients,
  resolveProfiles,
} from "./constants.mjs";
import { inspectInstalledSkills, installSkills, uninstallSkills } from "./install-skill.mjs";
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
    if (token === "--json" || token === "--skip-verify" || token === "--force" || token === "-h" || token === "--help" || token === "-v" || token === "--version") {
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

export function formatUnifiedHelp() {
  const profileLines = PROFILE_IDS.map((id) => {
    const p = PROFILES[id];
    const tag = id === DEFAULT_PROFILE ? " (default)" : "";
    return `  ${id.padEnd(10)} ${p.title}${tag}\n             ${p.summary}\n             MCP: ${p.mcpUrl}`;
  }).join("\n");

  return [
    `${PACKAGE_NAME} v${PACKAGE_VERSION} — Unified Pozoo MCP & Agent Skill CLI`,
    "",
    "Usage:",
    "  pozoo setup [--profile sourcing|growth|all] [--clients codex,claude,cursor] [--skip-verify] [--json]",
    "  pozoo prepare [--profile sourcing|growth|all] [--clients codex,claude,cursor] [--force] [--json]",
    "  pozoo status [--clients codex,claude,cursor] [--skip-verify] [--json]",
    "  pozoo uninstall [--profile sourcing|growth|all] [--clients codex,claude,cursor] [--json]",
    "  pozoo profiles [--json]",
    "",
    "Direct B2B Growth MCP CLI subcommands (forwarded to pozoo-cli):",
    "  pozoo doctor | auth login | auth status | auth logout | tools | tool | guide | export",
    "",
    "Available Capability Profiles:",
    profileLines,
    "",
    "Examples:",
    "  npx -y pozoo setup                                  # Overseas buyer factory sourcing (default)",
    "  npx -y pozoo setup --profile growth                 # Exporters B2B buyer/creator/customs MCP",
    "  npx -y pozoo setup --profile all --clients codex    # Install both profiles into Codex",
    "",
  ].join("\n");
}

export async function runUnifiedSetupCli(
  argv,
  { home = homedir(), fetchImpl = globalThis.fetch } = {},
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
    return { exitCode: 0, text: formatUnifiedHelp() };
  }

  try {
    if (cmd === "profiles") {
      const list = PROFILE_IDS.map((id) => PROFILES[id]);
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify({ ok: true, profiles: list }, null, 2) };
      }
      const lines = ["Available Pozoo profiles:", ""];
      for (const p of list) {
        lines.push(`- ${p.id}${p.id === DEFAULT_PROFILE ? " (default)" : ""}: ${p.title} [${p.role}]`);
        lines.push(`  MCP: ${p.mcpUrl} | Skill: ${p.skillName}`);
        lines.push(`  ${p.summary}`);
      }
      return { exitCode: 0, text: lines.join("\n") };
    }

    const profiles = resolveProfiles(typeof flags.profile === "string" ? flags.profile : undefined);
    const clients = resolveClients(typeof flags.clients === "string" ? flags.clients : undefined);

    if (cmd === "setup") {
      const verifications = [];
      if (!flags["skip-verify"]) {
        for (const profile of profiles) {
          const check = await verifyRemoteMcpOAuth(profile.mcpUrl, { fetchImpl });
          verifications.push({ profile: profile.id, ...check });
        }
      }

      const configured = await configureClients({ profiles, clients, home });
      const skills = await installSkills({
        profiles,
        clients,
        home,
        force: Boolean(flags.force),
      });

      const payload = {
        ok: true,
        command: "setup",
        version: PACKAGE_VERSION,
        profiles: profiles.map((p) => p.id),
        clients,
        verifications,
        configured,
        skills,
        nextSteps: profiles.map((p) => ({
          profile: p.id,
          codex: p.loginHint,
          claudeOrCursor: `Open Claude / Cursor and click Connect for "${p.serverName}" (${p.mcpUrl})`,
        })),
      };

      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }

      const lines = [
        `Pozoo v${PACKAGE_VERSION} configured (${profiles.map((p) => p.id).join(", ")}) for: ${clients.join(", ")}`,
        "",
      ];
      for (const c of configured) {
        lines.push(`  [MCP]   ${c.client.padEnd(7)} -> ${c.path}`);
      }
      for (const s of skills) {
        lines.push(`  [Skill] ${s.skill.padEnd(14)} -> ${s.action} (v${s.version || s.installedVersion})`);
      }
      lines.push("", "Next step — sign in via OAuth 2.1:");
      for (const p of profiles) {
        if (clients.includes("codex")) {
          lines.push(`  • Codex (${p.id}): ${p.loginHint}`);
        }
        if (clients.includes("claude") || clients.includes("cursor")) {
          lines.push(`  • Claude / Cursor (${p.id}): reconnect "${p.serverName}" and approve in browser`);
        }
      }
      return { exitCode: 0, text: lines.join("\n") };
    }

    if (cmd === "prepare") {
      const skills = await installSkills({
        profiles,
        clients,
        home,
        force: Boolean(flags.force),
      });
      const payload = {
        ok: true,
        command: "prepare",
        version: PACKAGE_VERSION,
        profiles: profiles.map((p) => p.id),
        clients,
        skills,
      };
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }
      const lines = skills.map(
        (s) => `[Skill] ${s.skill}: ${s.action} (v${s.version || s.installedVersion})`,
      );
      return { exitCode: 0, text: lines.join("\n") };
    }

    if (cmd === "status") {
      const allProfiles = PROFILE_IDS.map((id) => PROFILES[id]);
      const clientConfigs = await inspectClientConfigs({ profiles: allProfiles, clients, home });
      const installedSkills = await inspectInstalledSkills({ profiles: allProfiles, clients, home });
      const remoteChecks = [];
      if (!flags["skip-verify"]) {
        for (const p of allProfiles) {
          try {
            const check = await verifyRemoteMcpOAuth(p.mcpUrl, { fetchImpl });
            remoteChecks.push({ profile: p.id, ...check });
          } catch (err) {
            remoteChecks.push({
              profile: p.id,
              mcpUrl: p.mcpUrl,
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }
      }

      const payload = {
        ok: true,
        command: "status",
        version: PACKAGE_VERSION,
        clients: clientConfigs,
        skills: installedSkills,
        remotes: remoteChecks,
      };
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }
      const lines = [`Pozoo v${PACKAGE_VERSION} Status`, ""];
      for (const client of clients) {
        const st = clientConfigs[client];
        const summary = allProfiles
          .map((p) => `${p.id}:${st.profiles[p.id].configured ? "configured" : "not-set"}`)
          .join(", ");
        lines.push(`  ${client.padEnd(7)} ${summary}`);
      }
      if (remoteChecks.length > 0) {
        lines.push("");
        for (const r of remoteChecks) {
          lines.push(
            `  [Remote] ${r.profile.padEnd(9)} ${r.ok ? "OK" : "FAIL"} (${r.mcpUrl}${r.ok ? `, HTTP ${r.challengeStatus}, PKCE S256=${r.pkceS256}` : `: ${r.error}`})`,
          );
        }
      }
      return { exitCode: 0, text: lines.join("\n") };
    }

    if (cmd === "uninstall") {
      const removedConfigs = await uninstallClientConfigs({ profiles, clients, home });
      const removedSkills = await uninstallSkills({ profiles, clients, home });
      const payload = {
        ok: true,
        command: "uninstall",
        profiles: profiles.map((p) => p.id),
        clients,
        removedConfigs,
        removedSkills,
      };
      if (asJson) {
        return { exitCode: 0, text: JSON.stringify(payload, null, 2) };
      }
      return {
        exitCode: 0,
        text: `Removed Pozoo (${profiles.map((p) => p.id).join(", ")}) from: ${clients.join(", ")}`,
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
