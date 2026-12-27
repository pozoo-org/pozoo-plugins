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
    assert.equal(sStatus.skill.clients.codex.version, PACKAGE_VERSION);
    assert.equal(sStatus.skill.clients.codex.outdated, false);
    assert.equal(sStatus.updateAvailable, false);

    // Simulate an older 1.6.3 Skill on disk -> status MUST detect outdated disk version & setup MUST report upgraded
    const codexSkillPath = path.join(tmpHome, ".codex", "skills", "pozoo-sourcing", "SKILL.md");
    const origSkillText = await fs.readFile(codexSkillPath, "utf8");
    await fs.writeFile(
      codexSkillPath,
      origSkillText.replace(`version: "${PACKAGE_VERSION}"`, 'version: "1.6.3"'),
      "utf8",
    );
    const outdatedStatus = JSON.parse(
      (await runPozooCli(["status", "--product", "sourcing", "--clients", "codex", "--skip-verify", "--json"], { home: tmpHome })).text,
    );
    assert.equal(outdatedStatus.installedSkillVersion, "1.6.3");
    assert.equal(outdatedStatus.skill.clients.codex.version, "1.6.3");
    assert.equal(outdatedStatus.skill.clients.codex.outdated, true);
    assert.equal(outdatedStatus.updateAvailable, true);
    assert.match(outdatedStatus.updateCommand, /pozoo@latest setup --product sourcing/);

    const upgradedSetup = JSON.parse(
      (await runPozooCli(["setup", "--product", "sourcing", "--clients", "codex", "--skip-verify", "--json"], { home: tmpHome })).text,
    );
    assert.equal(upgradedSetup.skill.action, "upgraded");
    assert.equal(upgradedSetup.skill.previousVersion, "1.6.3");
    assert.equal(upgradedSetup.skill.version, PACKAGE_VERSION);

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

test("pozoo watch consumes SSE stream, reconnects with updated since_seq/Last-Event-ID, and handles errors cleanly", async () => {
  const caseId = "case_0123456789abcdefghij1234";
  let hits = 0;
  const seenRequests = [];

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === `/v1/sourcing/track/${caseId}/stream`) {
      hits += 1;
      seenRequests.push({
        sinceSeq: url.searchParams.get("since_seq"),
        maxEvents: url.searchParams.get("max_events"),
        role: url.searchParams.get("role"),
        lastEventId: req.headers["last-event-id"] || "",
      });

      // Hit 1: server sends ready + clean chunk timeout (no events yet) -> client must reconnect seamlessly
      if (hits === 1) {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
        res.write(`event: ready\ndata: ${JSON.stringify({ event: "ready", case_id: caseId, last_seq: 1 })}\n\n`);
        res.write(": ping\n\n");
        res.write(`event: done\ndata: ${JSON.stringify({ event: "done", reason: "timeout", case_id: caseId, last_seq: 1, delivered: 0 })}\n\n`);
        res.end();
        return;
      }

      // Hit 2: transient 503 -> client backs off briefly and retries
      if (hits === 2) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { code: "temporarily_unavailable" } }));
        return;
      }

      // Hit 3: deliver specialist_reply split across TCP chunks, then shortlist_published
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
      res.write(`event: ready\ndata: ${JSON.stringify({ event: "ready", case_id: caseId, last_seq: 1 })}\n\n`);
      const ev1 = JSON.stringify({
        event: "specialist_reply",
        case_id: caseId,
        seq: 2,
        status: "clarifying",
        message: { seq: 2, sender_role: "specialist", content: "Do you need CE or UL certification?" },
        action_hint: "Draft a concise reply for the buyer.",
      });
      // Deliberately split JSON frame across two writes to test incremental chunk reassembly
      const splitAt = Math.floor(ev1.length / 2);
      res.write(`id: 2\nevent: specialist_reply\ndata: ${ev1.slice(0, splitAt)}`);
      setTimeout(() => {
        res.write(`${ev1.slice(splitAt)}\n\n`);
        res.write(
          `id: 3\nevent: shortlist_published\ndata: ${JSON.stringify({
            event: "shortlist_published",
            case_id: caseId,
            seq: 3,
            status: "shortlist_ready",
            published_supplier_count: 1,
            suppliers: [{ company_name: "Shenzhen Nova Tech", moq: "300 pcs", whatsapp_url: "https://wa.me/8613800138000" }],
          })}\n\n`,
        );
        res.write(`event: done\ndata: ${JSON.stringify({ event: "done", reason: "max_events", case_id: caseId, last_seq: 3, delivered: 2 })}\n\n`);
        res.end();
      }, 20);
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { code: "case_not_found", message: "case not found" } }));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const outLines = [];
    const errLines = [];
    const res = await runPozooCli(
      ["watch", caseId, "--since-seq", "1", "--max-events", "2", "--base-url", baseUrl],
      {
        writeStdout: (line) => outLines.push(line),
        writeStderr: (line) => errLines.push(line),
        retryDelaysMs: [15, 30],
      },
    );
    assert.equal(res.exitCode, 0);
    assert.equal(res.text, "");
    assert.equal(outLines.length, 2);
    const parsed = outLines.map((l) => JSON.parse(l));
    assert.equal(parsed[0].event, "specialist_reply");
    assert.equal(parsed[0].seq, 2);
    assert.equal(parsed[1].event, "shortlist_published");
    assert.equal(parsed[1].suppliers[0].company_name, "Shenzhen Nova Tech");
    assert.ok(errLines.some((l) => l.startsWith("[pozoo-watch] listening case=")));
    assert.ok(errLines.some((l) => l.includes("reconnecting")));
    assert.equal(seenRequests.length, 3);
    assert.equal(seenRequests[0].sinceSeq, "1");
    assert.equal(seenRequests[2].lastEventId, "1");

    // 404 case_id fails immediately with exitCode 1
    const notFound = await runPozooCli(
      ["watch", "case_missing12345678901234", "--base-url", baseUrl],
      { retryDelaysMs: [10] },
    );
    assert.equal(notFound.exitCode, 1);
    assert.match(notFound.text, /404|not found/i);

    // Invalid case_id rejected client-side
    const invalid = await runPozooCli(["watch", "bad-id", "--base-url", baseUrl]);
    assert.equal(invalid.exitCode, 1);
    assert.match(invalid.text, /Invalid case_id/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("pozoo watch emits clean timeout NDJSON on --timeout and formats --pretty output", async () => {
  const caseId = "case_9876543210abcdefghij5678";
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === `/v1/sourcing/track/${caseId}/stream`) {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
      res.write(`event: ready\ndata: ${JSON.stringify({ event: "ready", case_id: caseId, last_seq: 1 })}\n\n`);
      if (url.searchParams.get("since_seq") === "0") {
        res.write(
          `id: 2\nevent: shortlist_published\ndata: ${JSON.stringify({
            event: "shortlist_published",
            case_id: caseId,
            seq: 2,
            status: "shortlist_ready",
            message: { content: "Shortlist ready for review." },
            suppliers: [{ company_name: "Ningbo Precision Works", moq: "500 pcs", fob_price_range: "$3.50-$4.10", whatsapp_url: "https://wa.me/8613900001111" }],
            action_hint: "Present factories to buyer.",
          })}\n\n`,
        );
        res.write(`event: done\ndata: ${JSON.stringify({ event: "done", reason: "max_events", case_id: caseId, last_seq: 2, delivered: 1 })}\n\n`);
        res.end();
        return;
      }
      setTimeout(() => {
        res.write(`event: done\ndata: ${JSON.stringify({ event: "done", reason: "timeout", case_id: caseId, last_seq: 2, delivered: 0 })}\n\n`);
        res.end();
      }, 250);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const prettyRes = await runPozooCli([
      "watch",
      caseId,
      "--since-seq",
      "0",
      "--max-events",
      "1",
      "--pretty",
      "--base-url",
      baseUrl,
    ]);
    assert.equal(prettyRes.exitCode, 0);
    assert.match(prettyRes.text, /\[shortlist_published #2 \[shortlist_ready\]\]/);
    assert.match(prettyRes.text, /Ningbo Precision Works/);
    assert.match(prettyRes.text, /https:\/\/wa\.me\/8613900001111/);

    const timeoutOut = [];
    const timeoutRes = await runPozooCli(
      ["watch", caseId, "--since-seq", "2", "--max-events", "1", "--timeout", "0.2", "--base-url", baseUrl],
      {
        writeStdout: (line) => timeoutOut.push(line),
        serverChunkSec: 1,
      },
    );
    assert.equal(timeoutRes.exitCode, 0);
    assert.equal(timeoutOut.length, 1);
    const parsedTimeout = JSON.parse(timeoutOut[0]);
    assert.equal(parsedTimeout.event, "timeout");
    assert.equal(parsedTimeout.case_id, caseId);
    assert.equal(parsedTimeout.last_seq, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("pozoo watch forwards --since-brief-revision and formats brief_updated events", async () => {
  const caseId = "case_briefrev1234567890abcd";
  const seenParams = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === `/v1/sourcing/track/${caseId}/stream`) {
      seenParams.push({
        sinceSeq: url.searchParams.get("since_seq"),
        sinceBriefRev: url.searchParams.get("since_brief_revision"),
        role: url.searchParams.get("role"),
      });
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
      res.write(`event: ready\ndata: ${JSON.stringify({ event: "ready", case_id: caseId, last_seq: 1, brief_revision: 2 })}\n\n`);
      res.write(
        `event: brief_updated\ndata: ${JSON.stringify({
          event: "brief_updated",
          case_id: caseId,
          seq: 1,
          brief_revision: 2,
          status: "received",
          updated_fields: ["price_unit", "specs_and_certs"],
          action_hint: "Refresh the brief summary.",
        })}\n\n`,
      );
      res.write(`event: done\ndata: ${JSON.stringify({ event: "done", reason: "max_events", case_id: caseId, last_seq: 1, brief_revision: 2, delivered: 1 })}\n\n`);
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const res = await runPozooCli([
      "watch",
      caseId,
      "--since-seq",
      "1",
      "--since-brief-revision",
      "1",
      "--role",
      "all",
      "--max-events",
      "1",
      "--pretty",
      "--base-url",
      baseUrl,
    ]);
    assert.equal(res.exitCode, 0);
    assert.equal(seenParams.length, 1);
    assert.equal(seenParams[0].sinceBriefRev, "1");
    assert.equal(seenParams[0].role, "all");
    assert.match(res.text, /\[brief_updated #1 rev=2 \[received\]\]/);
    assert.match(res.text, /Updated fields: price_unit, specs_and_certs/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("pozoo setup distinguishes authenticated, not_logged_in, and unknown Codex OAuth states", async () => {
  const tmpHome = await fs.mkdtemp(path.join(os.tmpdir(), "pozoo-auth-state-"));
  try {
    const authRes = await runPozooCli(
      ["setup", "--product", "sourcing", "--clients", "codex", "--skip-verify"],
      { home: tmpHome, codexAuthDetector: async () => "authenticated" },
    );
    assert.equal(authRes.exitCode, 0);
    assert.match(authRes.text, /already authenticated/i);
    assert.doesNotMatch(authRes.text, /codex mcp login pozoo-sourcing/);

    const loginRes = await runPozooCli(
      ["setup", "--product", "sourcing", "--clients", "codex", "--skip-verify"],
      { home: tmpHome, codexAuthDetector: async () => "not_logged_in" },
    );
    assert.equal(loginRes.exitCode, 0);
    assert.match(loginRes.text, /codex mcp login pozoo-sourcing/);
    assert.match(loginRes.text, /6-digit Email OTP/);

    const unknownJson = JSON.parse(
      (
        await runPozooCli(
          ["setup", "--product", "sourcing", "--clients", "codex", "--skip-verify", "--json"],
          { home: tmpHome, codexAuthDetector: async () => "unknown" },
        )
      ).text,
    );
    assert.equal(unknownJson.authStatus.codex, "unknown");
    assert.match(unknownJson.nextSteps.codex, /codex mcp login pozoo-sourcing/);
  } finally {
    await fs.rm(tmpHome, { recursive: true, force: true });
  }
});
