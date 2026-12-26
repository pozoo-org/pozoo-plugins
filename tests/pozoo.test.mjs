import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { PACKAGE_NAME, PACKAGE_VERSION, POZOO_SERVER, PRODUCTS, resolveProduct } from "../src/constants.mjs";
import { installSkill } from "../src/install-skill.mjs";
import { verifyRemoteMcpOAuth } from "../src/mcp-check.mjs";
import { runPozooCli } from "../src/setup-cli.mjs";

test("pozoo CLI --version, --help, and resolveProduct work offline", async () => {
  const v = await runPozooCli(["--version"]);
  assert.equal(v.exitCode, 0);
  assert.equal(v.text, `${PACKAGE_NAME} ${PACKAGE_VERSION}`);

  const help = await runPozooCli(["--help"]);
  assert.equal(help.exitCode, 0);
  assert.match(help.text, /--product sourcing\|growth\|all/);
  assert.match(help.text, /https:\/\/sourcing\.pozhuai\.com\/mcp/);
  assert.match(help.text, /https:\/\/pozhuai\.com\/mcp\/growth/);

  assert.equal(resolveProduct().id, "all");
  assert.equal(resolveProduct("sourcing").serverName, "pozoo-sourcing");
  assert.equal(resolveProduct("growth").serverName, "pozoo-growth");
  assert.throws(() => resolveProduct("invalid"), /Unknown product/);
});

test("verifyRemoteMcpOAuth validates 401 WWW-Authenticate -> PRM -> centralized ASM PKCE S256", async () => {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const origin = `http://${req.headers.host}`;
    if (url.pathname === "/mcp/growth") {
      res.writeHead(401, {
        "Content-Type": "application/json",
        "WWW-Authenticate": `Bearer realm="pozoo", resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp/growth"`,
      });
      res.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }
    if (url.pathname === "/.well-known/oauth-protected-resource/mcp/growth") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          resource: `${origin}/mcp/growth`,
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
          authorization_endpoint: `${origin}/v1/oauth/authorize`,
          token_endpoint: `${origin}/v1/oauth/token`,
          registration_endpoint: `${origin}/v1/oauth/register`,
          code_challenge_methods_supported: ["S256"],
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
    const result = await verifyRemoteMcpOAuth(`${baseUrl}/mcp/growth`);
    assert.equal(result.ok, true);
    assert.equal(result.challengeStatus, 401);
    assert.equal(result.resource, `${baseUrl}/mcp/growth`);
    assert.equal(result.pkceS256, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("multi-product coexistence: sourcing and growth install, inspect, and uninstall independently", async () => {
  const tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), "pozoo-verticals-"));

  try {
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
        "[mcp_servers.pozoo]",
        'url = "https://pozhuai.com/mcp"',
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
          },
        },
        null,
        2,
      ),
      "utf8",
    );

    // 1. Install sourcing product — preserves legacy pozoo block (migrated to scoped) & other_tool.
    const sRes = await runPozooCli(["setup", "--product", "sourcing", "--skip-verify", "--json"], { home: tmpHome });
    assert.equal(sRes.exitCode, 0);
    const sJson = JSON.parse(sRes.text);
    assert.equal(sJson.product, "sourcing");
    assert.equal(sJson.serverName, "pozoo-sourcing");
    assert.equal(sJson.mcpUrl, PRODUCTS.sourcing.mcpUrl);
    assert.equal(sJson.skill.skill, "pozoo-sourcing");

    // 2. Install growth product alongside sourcing — MUST NOT overwrite sourcing MCP or Skill!
    const gRes = await runPozooCli(["setup", "--product", "growth", "--skip-verify", "--json"], { home: tmpHome });
    assert.equal(gRes.exitCode, 0);
    const gJson = JSON.parse(gRes.text);
    assert.equal(gJson.product, "growth");
    assert.equal(gJson.serverName, "pozoo-growth");
    assert.equal(gJson.mcpUrl, PRODUCTS.growth.mcpUrl);
    assert.equal(gJson.skill.skill, "pozoo-growth");

    // Verify Codex config preserves all 4 entries cleanly without duplicates
    const codexAfter = await fs.readFile(codexPath, "utf8");
    assert.match(codexAfter, /\[mcp_servers\.other_tool\]/);
    assert.match(codexAfter, /\[mcp_servers\.pozoo\]/);
    assert.match(codexAfter, /\[mcp_servers\.pozoo-sourcing\]/);
    assert.match(codexAfter, /\[mcp_servers\.pozoo-growth\]/);
    assert.equal((codexAfter.match(/\[mcp_servers\.pozoo-sourcing\]/g) || []).length, 1);
    assert.equal((codexAfter.match(/\[mcp_servers\.pozoo-growth\]/g) || []).length, 1);

    // Verify Claude JSON preserves keepMe + both vertical products
    const claudeAfter = JSON.parse(await fs.readFile(claudePath, "utf8"));
    assert.equal(claudeAfter.theme, "dark");
    assert.equal(claudeAfter.mcpServers.keepMe.url, "https://keep.example/mcp");
    assert.equal(claudeAfter.mcpServers["pozoo-sourcing"].url, PRODUCTS.sourcing.mcpUrl);
    assert.equal(claudeAfter.mcpServers["pozoo-growth"].url, PRODUCTS.growth.mcpUrl);

    // Verify both independent skills exist simultaneously with clean vertical content
    const sourcingSkill = await fs.readFile(
      path.join(tmpHome, ".codex", "skills", "pozoo-sourcing", "SKILL.md"),
      "utf8",
    );
    const growthSkill = await fs.readFile(
      path.join(tmpHome, ".codex", "skills", "pozoo-growth", "SKILL.md"),
      "utf8",
    );
    assert.match(sourcingSkill, /^name: pozoo-sourcing$/m);
    assert.match(growthSkill, /^name: pozoo-growth$/m);
    assert.doesNotMatch(sourcingSkill, /pozoo_seller_/);
    assert.doesNotMatch(growthSkill, /pozoo_buyer_/);

    // Per-skill downgrade guard
    const downgrade = await installSkill({
      clients: ["codex"],
      home: tmpHome,
      version: "0.1.0",
      server: PRODUCTS.sourcing,
    });
    assert.equal(downgrade.action, "skipped_downgrade");

    // 3. Status per product & global status reporting sibling products
    const sStatus = JSON.parse(
      (await runPozooCli(["status", "--product", "sourcing", "--skip-verify", "--json"], { home: tmpHome })).text,
    );
    assert.equal(sStatus.clients.codex.matchesCurrent, true);
    assert.equal(sStatus.skill.clients.codex.installed, true);

    const allStatus = JSON.parse(
      (await runPozooCli(["status", "--skip-verify", "--json"], { home: tmpHome })).text,
    );
    assert.ok(allStatus.installedProducts.sourcing);
    assert.ok(allStatus.installedProducts.growth);

    // 4. Selective uninstall (--product sourcing) leaves growth untouched
    const unS = await runPozooCli(["uninstall", "--product", "sourcing", "--json"], { home: tmpHome });
    assert.equal(unS.exitCode, 0);
    const codexMid = await fs.readFile(codexPath, "utf8");
    assert.doesNotMatch(codexMid, /\[mcp_servers\.pozoo-sourcing\]/);
    assert.match(codexMid, /\[mcp_servers\.pozoo-growth\]/);
    assert.match(codexMid, /\[mcp_servers\.other_tool\]/);
    await assert.rejects(() => fs.access(path.join(tmpHome, ".codex", "skills", "pozoo-sourcing")));
    await fs.access(path.join(tmpHome, ".codex", "skills", "pozoo-growth", "SKILL.md"));

    // 5. Global uninstall (no --product) cleans all remaining Pozoo products while preserving user configs
    const unAll = await runPozooCli(["uninstall", "--json"], { home: tmpHome });
    assert.equal(unAll.exitCode, 0);
    const codexEnd = await fs.readFile(codexPath, "utf8");
    assert.match(codexEnd, /\[mcp_servers\.other_tool\]/);
    assert.doesNotMatch(codexEnd, /\[mcp_servers\.pozoo/);
    const claudeEnd = JSON.parse(await fs.readFile(claudePath, "utf8"));
    assert.equal(claudeEnd.mcpServers.keepMe.url, "https://keep.example/mcp");
    assert.equal(claudeEnd.mcpServers["pozoo-growth"], undefined);
    await assert.rejects(() => fs.access(path.join(tmpHome, ".codex", "skills", "pozoo-growth")));
  } finally {
    await fs.rm(tmpHome, { recursive: true, force: true });
  }
});

test("default pozoo setup (without --product) remains backward compatible", async () => {
  const tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), "pozoo-default-"));
  try {
    const res = await runPozooCli(["setup", "--skip-verify", "--json"], { home: tmpHome });
    assert.equal(res.exitCode, 0);
    const body = JSON.parse(res.text);
    assert.equal(body.product, "all");
    assert.equal(body.serverName, POZOO_SERVER.serverName);
    assert.equal(body.mcpUrl, POZOO_SERVER.mcpUrl);
    await fs.access(path.join(tmpHome, ".codex", "skills", "pozoo", "SKILL.md"));
  } finally {
    await fs.rm(tmpHome, { recursive: true, force: true });
  }
});
