import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { inflateRawSync } from "node:zlib";

import { CLI_VERSION, runCli } from "../cli/pozoo.mjs";
import { buildAllPackages } from "../scripts/build-packages.mjs";

function parseZipEntries(zipBuf) {
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i -= 1) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, "ZIP EOCD signature not found");

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  const entries = new Map();
  let cursor = cdOffset;

  for (let i = 0; i < totalEntries; i += 1) {
    assert.equal(zipBuf.readUInt32LE(cursor), 0x02014b50, "Central directory signature mismatch");
    const method = zipBuf.readUInt16LE(cursor + 10);
    const compSize = zipBuf.readUInt32LE(cursor + 20);
    const rawSize = zipBuf.readUInt32LE(cursor + 24);
    const nameLen = zipBuf.readUInt16LE(cursor + 28);
    const extraLen = zipBuf.readUInt16LE(cursor + 30);
    const commentLen = zipBuf.readUInt16LE(cursor + 32);
    const localOffset = zipBuf.readUInt32LE(cursor + 42);
    const name = zipBuf.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    cursor += 46 + nameLen + extraLen + commentLen;

    assert.equal(zipBuf.readUInt32LE(localOffset), 0x04034b50, `Local header mismatch for ${name}`);
    const localNameLen = zipBuf.readUInt16LE(localOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const compressed = zipBuf.subarray(dataStart, dataStart + compSize);
    const content = method === 8 ? inflateRawSync(compressed) : Buffer.from(compressed);
    assert.equal(content.length, rawSize, `Uncompressed size mismatch for ${name}`);
    entries.set(name, content);
  }
  return entries;
}

async function startMockPozooServer() {
  const state = {
    registeredClients: new Map(),
    authCodes: new Map(),
    validAccessToken: "at_initial_token_001",
    validRefreshToken: "rt_initial_token_001",
    refreshCount: 0,
    initializeCalls: 0,
    lastAuthorization: "",
    forceRejectToken: "",
  };

  let origin = "";

  const server = createServer(async (req, res) => {
    const url = new URL(req.url || "/", origin || "http://127.0.0.1");
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const jsonBody = rawBody ? JSON.parse(rawBody) : null;

    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "x-pozoo-version": "1.6.2",
      });
      res.end(JSON.stringify({ status: "ok", version: "1.6.2" }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/.well-known/oauth-authorization-server") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          issuer: origin,
          registration_endpoint: `${origin}/v1/oauth/register`,
          authorization_endpoint: `${origin}/v1/oauth/authorize`,
          token_endpoint: `${origin}/v1/oauth/token`,
        }),
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/v1/oauth/register") {
      const clientId = "cli_test_client_1";
      state.registeredClients.set(clientId, jsonBody);
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ client_id: clientId, client_name: jsonBody.client_name }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/v1/oauth/authorize") {
      const clientId = url.searchParams.get("client_id");
      const redirectUri = url.searchParams.get("redirect_uri");
      const challenge = url.searchParams.get("code_challenge");
      const method = url.searchParams.get("code_challenge_method");
      const st = url.searchParams.get("state");
      assert.equal(method, "S256");
      assert.ok(state.registeredClients.has(clientId));
      const code = "code_mock_pkce_ok";
      state.authCodes.set(code, { clientId, redirectUri, challenge });
      const callback = new URL(redirectUri);
      callback.searchParams.set("code", code);
      callback.searchParams.set("state", st);
      res.writeHead(302, { Location: callback.toString() });
      res.end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/v1/oauth/token") {
      if (jsonBody.grant_type === "authorization_code") {
        const entry = state.authCodes.get(jsonBody.code);
        assert.ok(entry, "Unknown auth code");
        const expectedChallenge = createHash("sha256")
          .update(jsonBody.code_verifier, "ascii")
          .digest("base64")
          .replaceAll("+", "-")
          .replaceAll("/", "_")
          .replace(/=+$/, "");
        assert.equal(expectedChallenge, entry.challenge, "PKCE S256 verifier mismatch");
        assert.equal(jsonBody.redirect_uri, entry.redirectUri);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            access_token: state.validAccessToken,
            refresh_token: state.validRefreshToken,
            token_type: "Bearer",
            expires_in: 7200,
            scope: "read tools jobs",
          }),
        );
        return;
      }

      if (jsonBody.grant_type === "refresh_token") {
        if (jsonBody.refresh_token !== state.validRefreshToken) {
          res.writeHead(401, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "invalid_grant" }));
          return;
        }
        state.refreshCount += 1;
        state.validAccessToken = `at_refreshed_${state.refreshCount}`;
        state.validRefreshToken = `rt_refreshed_${state.refreshCount}`;
        state.forceRejectToken = "";
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            access_token: state.validAccessToken,
            refresh_token: state.validRefreshToken,
            token_type: "Bearer",
            expires_in: 7200,
            scope: "read tools jobs",
          }),
        );
        return;
      }
    }

    if (req.method === "POST" && url.pathname === "/mcp") {
      const authHeader = req.headers.authorization || "";
      state.lastAuthorization = authHeader;
      const token = authHeader.replace(/^Bearer\s+/i, "");
      const allowed =
        token &&
        token !== state.forceRejectToken &&
        (token === state.validAccessToken || token === "pz_live_test_key");

      if (!allowed) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { code: "unauthorized", message: "Invalid token" } }));
        return;
      }

      const { id, method, params } = jsonBody;
      const reply = (result) => {
        res.writeHead(200, {
          "Content-Type": "application/json",
          "mcp-session-id": "mock-session-1",
        });
        res.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
      };

      if (method === "initialize") {
        state.initializeCalls += 1;
        reply({
          protocolVersion: "2025-03-26",
          serverInfo: { name: "pozoo-mock", version: "1.6.2" },
          capabilities: { tools: {}, resources: {} },
        });
        return;
      }
      if (method === "tools/list") {
        reply({
          tools: [
            { name: "pozoo_account_status", description: "Check balance and live pricing", inputSchema: { type: "object" } },
            { name: "pozoo_job_export", description: "Export B2B buyers as CSV", inputSchema: { type: "object" } },
            { name: "pozoo_creator_job_create", description: "Create creator sourcing job", inputSchema: { type: "object" } },
          ],
        });
        return;
      }
      if (method === "resources/list") {
        reply({
          resources: [
            { uri: "pozoo://pricing/actions", name: "Action Pricing", mimeType: "text/markdown" },
          ],
        });
        return;
      }
      if (method === "resources/read") {
        reply({
          contents: [
            { uri: params.uri, mimeType: "text/markdown", text: "# Pozoo Pricing\n- Unmatched: 0 credits\n" },
          ],
        });
        return;
      }
      if (method === "tools/call") {
        if (params.name === "pozoo_account_status") {
          reply({
            structuredContent: {
              email: "seller@example.com",
              credits_available: 100,
              plan: "pay_as_you_go",
            },
          });
          return;
        }
        if (params.name === "pozoo_job_export") {
          reply({
            structuredContent: {
              job_id: params.arguments.job_id,
              row_count: 2,
              truncated: false,
              csv: "company,country\nAlpenTrail GmbH,DE\nNordic Camp AB,SE\n",
            },
          });
          return;
        }
      }
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  origin = `http://127.0.0.1:${port}`;
  return {
    origin,
    state,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("pozoo-cli --version and --help work offline", async () => {
  const ver = await runCli(["--version"], {});
  assert.equal(ver.exitCode, 0);
  assert.equal(ver.rawText.trim(), `pozoo-cli ${CLI_VERSION}`);

  const help = await runCli(["--help"], {});
  assert.equal(help.exitCode, 0);
  assert.match(help.rawText, /pozoo-cli auth login/);
});

test("pozoo-cli OAuth 2.1 DCR+PKCE login, MCP calls, 401 refresh rotation, CSV export, and API Key fallback", async () => {
  const mock = await startMockPozooServer();
  const scratchDir = await fs.mkdtemp(path.join(tmpdir(), "pozoo-cli-test-"));
  const env = {
    POZOO_API_ORIGIN: mock.origin,
    POZOO_CLI_CONFIG_DIR: path.join(scratchDir, "config"),
  };

  try {
    // 1. Before login, doctor reports reachable + not signed in
    const docBefore = await runCli(["doctor"], env);
    assert.equal(docBefore.exitCode, 0);
    assert.equal(docBefore.payload.data.reachable, true);
    assert.equal(docBefore.payload.data.server_version, "1.6.2");
    assert.equal(docBefore.payload.data.signed_in, false);

    // 2. End-to-end OAuth 2.1 DCR + PKCE loopback login
    let callbackStatus = 0;
    const loginRes = await runCli(["auth", "login", "--timeout", "15"], env, {
      openBrowserImpl: (authUrl) => {
        (async () => {
          const authResp = await fetch(authUrl, { redirect: "manual" });
          assert.equal(authResp.status, 302);
          const callbackUrl = authResp.headers.get("location");
          const cbResp = await fetch(callbackUrl);
          callbackStatus = cbResp.status;
        })();
        return true;
      },
    });
    assert.equal(loginRes.exitCode, 0);
    assert.equal(callbackStatus, 200);
    assert.equal(loginRes.payload.data.signed_in, true);
    assert.equal(loginRes.payload.data.account.credits_available, 100);

    // 3. Tools list with search filter
    const toolsRes = await runCli(["tools", "--search", "creator"], env);
    assert.equal(toolsRes.exitCode, 0);
    assert.equal(toolsRes.payload.data.count, 1);
    assert.equal(toolsRes.payload.data.tools[0].name, "pozoo_creator_job_create");

    // 4. Read pricing guide resource via alias
    const guideRes = await runCli(["guide", "pricing"], env);
    assert.equal(guideRes.exitCode, 0);
    assert.equal(guideRes.payload.data.uri, "pozoo://pricing/actions");
    assert.match(guideRes.payload.data.text, /0 credits/);

    // 5. Force 401 on current access token -> verify automatic refresh rotation
    mock.state.forceRejectToken = mock.state.validAccessToken;
    const afterRefresh = await runCli(["tool", "pozoo_account_status"], env);
    assert.equal(afterRefresh.exitCode, 0);
    assert.equal(mock.state.refreshCount, 1);
    assert.equal(afterRefresh.payload.data.email, "seller@example.com");

    // 6. Export B2B CSV with UTF-8 BOM
    const csvOut = path.join(scratchDir, "buyers.csv");
    const exportRes = await runCli(["export", "b2b", "job-uuid-123", "--out", csvOut], env);
    assert.equal(exportRes.exitCode, 0);
    assert.equal(exportRes.payload.data.rows, 2);
    const savedCsv = await fs.readFile(csvOut, "utf8");
    assert.ok(savedCsv.startsWith("\uFEFFcompany,country"), "CSV should include UTF-8 BOM for Excel");
    assert.match(savedCsv, /AlpenTrail GmbH,DE/);

    // 7. Logout clears session and blocks further calls
    const logoutRes = await runCli(["auth", "logout"], env);
    assert.equal(logoutRes.exitCode, 0);
    const unauthRes = await runCli(["tool", "pozoo_account_status"], env);
    assert.equal(unauthRes.exitCode, 1);
    assert.equal(unauthRes.payload.error.code, "authentication_required");

    // 8. POZOO_API_KEY env bypasses OAuth
    const keyRes = await runCli(
      ["tool", "pozoo_account_status"],
      { ...env, POZOO_API_KEY: "pz_live_test_key" },
    );
    assert.equal(keyRes.exitCode, 0);
    assert.equal(mock.state.lastAuthorization, "Bearer pz_live_test_key");
  } finally {
    await mock.close();
    await fs.rm(scratchDir, { recursive: true, force: true });
  }
});

test("buildAllPackages creates valid Accio Work, WorkBuddy, and Doubao Work ZIPs + SHA-256 checksums", async () => {
  const outDir = await fs.mkdtemp(path.join(tmpdir(), "pozoo-zip-test-"));
  try {
    const result = await buildAllPackages({ outputDir: outDir });
    assert.equal(result.version, CLI_VERSION);
    assert.equal(result.packages.length, 3);

    // Verify Accio Work ZIP
    const accioBuf = await fs.readFile(path.join(outDir, `pozoo-accio-v${CLI_VERSION}.zip`));
    const accioEntries = parseZipEntries(accioBuf);
    assert.deepEqual(
      [...accioEntries.keys()].sort(),
      [
        "clis/clis.json",
        "plugin.json",
        "resources/pozoo.png",
        "scripts/pozoo.mjs",
        "skills/pozoo-growth/SKILL.md",
      ],
    );
    const pluginJson = JSON.parse(accioEntries.get("plugin.json").toString("utf8"));
    assert.equal(pluginJson.name, "pozoo-growth");
    assert.equal(pluginJson.version, CLI_VERSION);
    assert.equal(pluginJson.icon, "pozoo.png");
    assert.ok(pluginJson.longDescription.length >= 40);
    const clisJson = JSON.parse(accioEntries.get("clis/clis.json").toString("utf8"));
    assert.equal(clisJson.tools[0].id, "pozoo-cli");
    assert.equal(clisJson.tools[0].source.commandName, "pozoo-cli");
    assert.deepEqual(
      [...accioEntries.get("resources/pozoo.png").subarray(0, 4)],
      [0x89, 0x50, 0x4e, 0x47],
    );

    // Verify WorkBuddy ZIP
    const wbBuf = await fs.readFile(path.join(outDir, `pozoo-workbuddy-v${CLI_VERSION}.zip`));
    const wbEntries = parseZipEntries(wbBuf);
    assert.deepEqual(
      [...wbEntries.keys()].sort(),
      ["pozoo-growth/SKILL.md", "pozoo-growth/scripts/pozoo.mjs"],
    );

    // Verify Doubao Work ZIP
    const dbBuf = await fs.readFile(path.join(outDir, `pozoo-doubaowork-v${CLI_VERSION}.zip`));
    const dbEntries = parseZipEntries(dbBuf);
    assert.deepEqual(
      [...dbEntries.keys()].sort(),
      ["SKILL.md", "scripts/pozoo.mjs"],
    );

    // Verify checksums.sha256 matches actual file hashes
    const checksums = (await fs.readFile(path.join(outDir, "checksums.sha256"), "utf8"))
      .trim()
      .split(/\r?\n/);
    assert.equal(checksums.length, 3);
    for (const line of checksums) {
      const [expectedHash, filename] = line.split(/\s+/);
      const actualHash = createHash("sha256")
        .update(await fs.readFile(path.join(outDir, filename)))
        .digest("hex");
      assert.equal(actualHash, expectedHash, `SHA-256 mismatch for ${filename}`);
    }
  } finally {
    await fs.rm(outDir, { recursive: true, force: true });
  }
});
