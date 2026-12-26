import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { PACKAGE_NAME, PACKAGE_VERSION, POZOO_SERVER } from "../src/constants.mjs";
import { installSkill } from "../src/install-skill.mjs";
import { verifyRemoteMcpOAuth } from "../src/mcp-check.mjs";
import { runPozooCli } from "../src/setup-cli.mjs";

test("pozoo CLI --version and --help work offline", async () => {
  const v = await runPozooCli(["--version"]);
  assert.equal(v.exitCode, 0);
  assert.equal(v.text, `${PACKAGE_NAME} ${PACKAGE_VERSION}`);

  const help = await runPozooCli(["--help"]);
  assert.equal(help.exitCode, 0);
  assert.match(help.text, /pozoo setup/);
  assert.match(help.text, /io\.github\.pozoo-org\/pozoo/);
  assert.doesNotMatch(help.text, /--profile/);
});

test("verifyRemoteMcpOAuth validates 401 WWW-Authenticate -> PRM -> ASM PKCE S256", async () => {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const origin = `http://${req.headers.host}`;
    if (url.pathname === "/mcp") {
      res.writeHead(401, {
        "Content-Type": "application/json",
        "WWW-Authenticate": `Bearer realm="pozoo", resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
      });
      res.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }
    if (url.pathname === "/.well-known/oauth-protected-resource") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          resource: `${origin}/mcp`,
          authorization_servers: [origin],
        }),
      );
      return;
    }
    if (url.pathname === "/.well-known/oauth-authorization-server") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          issuer: origin,
          authorization_endpoint: `${origin}/oauth/authorize`,
          token_endpoint: `${origin}/oauth/token`,
          registration_endpoint: `${origin}/register`,
          code_challenge_methods_supported: ["S256"],
          client_id_metadata_document_supported: true,
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const result = await verifyRemoteMcpOAuth(`${baseUrl}/mcp`);
    assert.equal(result.ok, true);
    assert.equal(result.challengeStatus, 401);
    assert.equal(result.pkceS256, true);
    assert.equal(result.cimdSupported, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("pozoo setup migrates legacy split configs/skills cleanly without disturbing user configs", async () => {
  const tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), "pozoo-unified-"));

  try {
    // Pre-populate unrelated user configs + legacy pozoo-sourcing / pozoo-growth entries.
    const codexPath = path.join(tmpHome, ".codex", "config.toml");
    await fs.mkdir(path.dirname(codexPath), { recursive: true });
    await fs.writeFile(
      codexPath,
      [
        'model = "gpt-5"',
        "",
        "[mcp_servers.other_tool]",
        'url = "https://other.example/mcp"',
        "",
        "# BEGIN pozoo managed MCP",
        "[mcp_servers.pozoo-sourcing]",
        'url = "https://sourcing.pozhuai.com/mcp"',
        "enabled = true",
        "# END pozoo managed MCP",
        "",
      ].join("\n"),
      "utf8",
    );

    const claudePath = path.join(tmpHome, ".claude.json");
    await fs.writeFile(
      claudePath,
      JSON.stringify(
        {
          theme: "dark",
          mcpServers: {
            keepMe: { type: "http", url: "https://keep.example/mcp" },
            "pozoo-sourcing": { type: "http", url: "https://sourcing.pozhuai.com/mcp" },
          },
        },
        null,
        2,
      ),
      "utf8",
    );

    const legacySkillDir = path.join(tmpHome, ".codex", "skills", "pozoo-growth");
    await fs.mkdir(legacySkillDir, { recursive: true });
    await fs.writeFile(path.join(legacySkillDir, "SKILL.md"), "# legacy", "utf8");

    // 1. Setup all clients (skip live network check).
    const setupRes = await runPozooCli(["setup", "--skip-verify", "--json"], { home: tmpHome });
    assert.equal(setupRes.exitCode, 0);
    const setupJson = JSON.parse(setupRes.text);
    assert.equal(setupJson.ok, true);
    assert.equal(setupJson.registryId, POZOO_SERVER.registryId);
    assert.equal(setupJson.skill.skill, "pozoo");
    assert.equal(setupJson.skill.legacyRemoved.length, 1);

    // Codex config has only [mcp_servers.pozoo] inside managed block, preserves other_tool.
    const codexAfter = await fs.readFile(codexPath, "utf8");
    assert.match(codexAfter, /\[mcp_servers\.other_tool\]/);
    assert.match(codexAfter, /\[mcp_servers\.pozoo\]/);
    assert.doesNotMatch(codexAfter, /\[mcp_servers\.pozoo-sourcing\]/);

    // Claude config migrated pozoo-sourcing -> pozoo while keeping keepMe & theme.
    const claudeAfter = JSON.parse(await fs.readFile(claudePath, "utf8"));
    assert.equal(claudeAfter.theme, "dark");
    assert.equal(claudeAfter.mcpServers.keepMe.url, "https://keep.example/mcp");
    assert.equal(claudeAfter.mcpServers.pozoo.url, POZOO_SERVER.mcpUrl);
    assert.equal(claudeAfter.mcpServers["pozoo-sourcing"], undefined);

    // Unified skill installed and legacy pozoo-growth removed.
    await fs.access(path.join(tmpHome, ".codex", "skills", "pozoo", "SKILL.md"));
    await fs.access(path.join(tmpHome, ".claude", "skills", "pozoo", "SKILL.md"));
    await fs.access(path.join(tmpHome, ".cursor", "skills", "pozoo", "SKILL.md"));
    await assert.rejects(() => fs.access(legacySkillDir));

    // 2. Downgrade guard prevents older versions from overwriting newer installed skill.
    const downgrade = await installSkill({
      clients: ["codex"],
      home: tmpHome,
      version: "0.1.0",
    });
    assert.equal(downgrade.action, "skipped_downgrade");

    // 3. Status reflects single unified pozoo entry cleanly.
    const statusRes = await runPozooCli(["status", "--skip-verify", "--json"], { home: tmpHome });
    assert.equal(statusRes.exitCode, 0);
    const statusJson = JSON.parse(statusRes.text);
    assert.equal(statusJson.clients.codex.matchesCurrent, true);
    assert.equal(statusJson.clients.claude.matchesCurrent, true);
    assert.equal(statusJson.clients.cursor.matchesCurrent, true);
    assert.equal(statusJson.skill.clients.codex.installed, true);

    // 4. Uninstall cleanly removes pozoo while keeping user configs untouched.
    const unRes = await runPozooCli(["uninstall", "--json"], { home: tmpHome });
    assert.equal(unRes.exitCode, 0);
    const codexUninstalled = await fs.readFile(codexPath, "utf8");
    assert.match(codexUninstalled, /\[mcp_servers\.other_tool\]/);
    assert.doesNotMatch(codexUninstalled, /\[mcp_servers\.pozoo\]/);
    const claudeUninstalled = JSON.parse(await fs.readFile(claudePath, "utf8"));
    assert.equal(claudeUninstalled.mcpServers.keepMe.url, "https://keep.example/mcp");
    assert.equal(claudeUninstalled.mcpServers.pozoo, undefined);
  } finally {
    await fs.rm(tmpHome, { recursive: true, force: true });
  }
});
