import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { PACKAGE_NAME, PACKAGE_VERSION, PROFILES } from "../src/constants.mjs";
import { getManifestPath, installSkills } from "../src/install-skill.mjs";
import { verifyRemoteMcpOAuth } from "../src/mcp-check.mjs";
import { runUnifiedSetupCli } from "../src/setup-cli.mjs";

async function startMockOAuthMcp() {
  let origin = "";
  const server = createServer((req, res) => {
    const url = new URL(req.url || "/", origin || "http://127.0.0.1");
    if (req.method === "POST" && url.pathname === "/mcp") {
      res.writeHead(401, {
        "Content-Type": "application/json",
        "WWW-Authenticate": `Bearer realm="pozoo-sourcing", resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
      });
      res.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }
    if (req.method === "GET" && url.pathname === "/.well-known/oauth-protected-resource") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          resource: `${origin}/mcp`,
          authorization_servers: [origin],
        }),
      );
      return;
    }
    if (req.method === "GET" && url.pathname === "/.well-known/oauth-authorization-server") {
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
  const { port } = server.address();
  origin = `http://127.0.0.1:${port}`;
  return {
    origin,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("unified pozoo CLI --version, --help, and profiles work offline", async () => {
  const ver = await runUnifiedSetupCli(["--version"]);
  assert.equal(ver.exitCode, 0);
  assert.equal(ver.text, `${PACKAGE_NAME} ${PACKAGE_VERSION}`);

  const help = await runUnifiedSetupCli(["--help"]);
  assert.equal(help.exitCode, 0);
  assert.match(help.text, /pozoo setup/);
  assert.match(help.text, /sourcing/);
  assert.match(help.text, /growth/);

  const profilesRes = await runUnifiedSetupCli(["profiles", "--json"]);
  assert.equal(profilesRes.exitCode, 0);
  const parsed = JSON.parse(profilesRes.text);
  assert.deepEqual(
    parsed.profiles.map((p) => p.id),
    ["sourcing", "growth"],
  );
});

test("verifyRemoteMcpOAuth validates 401 WWW-Authenticate -> PRM -> ASM PKCE S256", async () => {
  const mock = await startMockOAuthMcp();
  try {
    const check = await verifyRemoteMcpOAuth(`${mock.origin}/mcp`);
    assert.equal(check.ok, true);
    assert.equal(check.oauthChallengeDetected, true);
    assert.equal(check.pkceS256, true);
    assert.equal(check.cimdSupported, true);
    assert.equal(check.issuer, mock.origin);
  } finally {
    await mock.close();
  }
});

test("pozoo setup, prepare, status, and uninstall manage profiles cleanly without disturbing user configs", async () => {
  const home = await fs.mkdtemp(path.join(tmpdir(), "pozoo-unified-home-"));
  try {
    // Seed pre-existing user configs in Codex, Claude, and Cursor
    await fs.mkdir(path.join(home, ".codex"), { recursive: true });
    await fs.writeFile(
      path.join(home, ".codex", "config.toml"),
      '[mcp_servers.custom_local]\ncommand = "node"\nargs = ["server.js"]\n',
      "utf8",
    );
    await fs.writeFile(
      path.join(home, ".claude.json"),
      JSON.stringify({ theme: "dark", mcpServers: { existing: { type: "http", url: "https://example.org/mcp" } } }),
      "utf8",
    );
    await fs.mkdir(path.join(home, ".cursor"), { recursive: true });
    await fs.writeFile(
      path.join(home, ".cursor", "mcp.json"),
      JSON.stringify({ mcpServers: { existing: { url: "https://example.org/mcp" } } }),
      "utf8",
    );

    // 1. Default setup installs sourcing profile across codex, claude, cursor
    const setupRes = await runUnifiedSetupCli(["setup", "--skip-verify", "--json"], { home });
    assert.equal(setupRes.exitCode, 0);
    const setupJson = JSON.parse(setupRes.text);
    assert.deepEqual(setupJson.profiles, ["sourcing"]);

    const codexToml = await fs.readFile(path.join(home, ".codex", "config.toml"), "utf8");
    assert.match(codexToml, /\[mcp_servers\.custom_local\]/);
    assert.match(codexToml, /# BEGIN pozoo managed MCP/);
    assert.match(codexToml, /\[mcp_servers\.pozoo-sourcing\]/);
    assert.match(codexToml, /https:\/\/sourcing\.pozhuai\.com\/mcp/);

    const claudeJson = JSON.parse(await fs.readFile(path.join(home, ".claude.json"), "utf8"));
    assert.equal(claudeJson.theme, "dark");
    assert.equal(claudeJson.mcpServers.existing.url, "https://example.org/mcp");
    assert.deepEqual(claudeJson.mcpServers["pozoo-sourcing"], {
      type: "http",
      url: "https://sourcing.pozhuai.com/mcp",
    });

    const cursorJson = JSON.parse(await fs.readFile(path.join(home, ".cursor", "mcp.json"), "utf8"));
    assert.equal(cursorJson.mcpServers.existing.url, "https://example.org/mcp");
    assert.deepEqual(cursorJson.mcpServers["pozoo-sourcing"], {
      url: "https://sourcing.pozhuai.com/mcp",
    });

    // Verify sourcing Skill + openai.yaml copied cleanly
    await fs.access(path.join(home, ".codex", "skills", "pozoo-sourcing", "SKILL.md"));
    await fs.access(path.join(home, ".codex", "skills", "pozoo-sourcing", "agents", "openai.yaml"));
    await fs.access(path.join(home, ".claude", "skills", "pozoo-sourcing", "SKILL.md"));
    await fs.access(path.join(home, ".cursor", "skills", "pozoo-sourcing", "SKILL.md"));

    // 2. Adding --profile growth merges BOTH profiles without overwriting sourcing
    const growthRes = await runUnifiedSetupCli(
      ["setup", "--profile", "growth", "--skip-verify", "--json"],
      { home },
    );
    assert.equal(growthRes.exitCode, 0);
    const codexBoth = await fs.readFile(path.join(home, ".codex", "config.toml"), "utf8");
    assert.match(codexBoth, /\[mcp_servers\.pozoo-sourcing\]/);
    assert.match(codexBoth, /\[mcp_servers\.pozoo\]/);
    assert.match(codexBoth, /https:\/\/api\.pozhuai\.com\/mcp/);

    // 3. prepare is idempotent and refuses downgrade over a newer manifest version
    const prep1 = await runUnifiedSetupCli(["prepare", "--profile", "all", "--json"], { home });
    assert.equal(prep1.exitCode, 0);
    const prep1Json = JSON.parse(prep1.text);
    assert.equal(prep1Json.skills[0].action, "up_to_date");

    const manifestPath = getManifestPath(home);
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
    manifest.skills["pozoo-sourcing"].version = "9.9.9";
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

    const downgradeCheck = await installSkills({
      profiles: [PROFILES.sourcing],
      clients: ["codex"],
      home,
      version: PACKAGE_VERSION,
    });
    assert.equal(downgradeCheck[0].action, "skipped_downgrade");

    // 4. status reports both profiles configured
    const stRes = await runUnifiedSetupCli(["status", "--skip-verify", "--json"], { home });
    assert.equal(stRes.exitCode, 0);
    const stJson = JSON.parse(stRes.text);
    assert.equal(stJson.clients.codex.profiles.sourcing.matchesCurrent, true);
    assert.equal(stJson.clients.codex.profiles.growth.matchesCurrent, true);

    // 5. uninstall --profile sourcing removes ONLY sourcing while preserving growth & user configs
    const unRes = await runUnifiedSetupCli(["uninstall", "--profile", "sourcing", "--json"], { home });
    assert.equal(unRes.exitCode, 0);

    const codexAfter = await fs.readFile(path.join(home, ".codex", "config.toml"), "utf8");
    assert.match(codexAfter, /\[mcp_servers\.custom_local\]/);
    assert.doesNotMatch(codexAfter, /\[mcp_servers\.pozoo-sourcing\]/);
    assert.match(codexAfter, /\[mcp_servers\.pozoo\]/);

    const claudeAfter = JSON.parse(await fs.readFile(path.join(home, ".claude.json"), "utf8"));
    assert.equal(claudeAfter.mcpServers["pozoo-sourcing"], undefined);
    assert.equal(claudeAfter.mcpServers.pozoo.url, "https://api.pozhuai.com/mcp");
    assert.equal(claudeAfter.mcpServers.existing.url, "https://example.org/mcp");
  } finally {
    await fs.rm(home, { recursive: true, force: true });
  }
});
