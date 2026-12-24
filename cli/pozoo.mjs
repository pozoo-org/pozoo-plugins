#!/usr/bin/env node
/**
 * Pozoo · 破竹 Thin MCP CLI (zero external dependencies, Node.js 20+ ESM).
 *
 * Bridges AI agent hosts that load local CLI skills (Alibaba Accio Work,
 * WorkBuddy, Doubao Work, etc.) to Pozoo's remote Streamable HTTP MCP server
 * (https://api.pozhuai.com/mcp) via standard OAuth 2.1 (DCR + PKCE) or
 * Personal API Key (`POZOO_API_KEY=pz_live_*`).
 */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CLI_VERSION = "1.2.0";
export const DEFAULT_ORIGIN = "https://api.pozhuai.com";
const DEFAULT_SCOPES = "read tools jobs";
const GUIDE_ALIASES = {
  b2b: "pozoo://playbook/b2b",
  "growth-loop": "pozoo://playbook/growth-loop",
  customs: "pozoo://playbook/customs",
  pricing: "pozoo://pricing/actions",
};

export class PozooCliError extends Error {
  constructor(code, status = 0, message = code.replaceAll("_", " "), details = undefined) {
    super(message);
    this.code = code;
    this.status = status;
    if (details !== undefined) this.details = details;
  }
}

export function normalizeOrigin(raw) {
  let url;
  try {
    url = new URL(raw || DEFAULT_ORIGIN);
  } catch {
    throw new PozooCliError("invalid_origin", 400, "Set an HTTPS origin or http://127.0.0.1 / http://localhost URL.");
  }
  const isLocal = url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost");
  const isSecure = url.protocol === "https:" || isLocal;
  if (!isSecure || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new PozooCliError("invalid_origin", 400, "Origin must be https://<host> or local http://127.0.0.1[:port].");
  }
  return url.origin;
}

function base64url(buf) {
  return Buffer.from(buf).toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function generatePkce() {
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash("sha256").update(verifier, "ascii").digest());
  return { verifier, challenge };
}

async function atomicWriteFile(filePath, content, { privateMode = false } = {}) {
  const dir = path.dirname(filePath);
  await mkdir(dir, { recursive: true });
  const scratch = await mkdtemp(path.join(dir, ".pozoo-tmp-"));
  try {
    const tmpFile = path.join(scratch, "data");
    await writeFile(tmpFile, content, "utf8");
    if (privateMode && process.platform !== "win32") {
      await chmod(tmpFile, 0o600).catch(() => {});
    }
    await rename(tmpFile, filePath);
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}

function openSystemBrowser(url) {
  let cmd;
  let args;
  if (process.platform === "win32") {
    cmd = "cmd";
    args = ["/c", "start", "", url.replaceAll("&", "^&")];
  } else if (process.platform === "darwin") {
    cmd = "open";
    args = [url];
  } else {
    cmd = "xdg-open";
    args = [url];
  }
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function renderCallbackHtml(ok, message) {
  const title = ok ? "Pozoo · 破竹授权成功" : "Pozoo · 破竹授权未完成";
  const accent = ok ? "#148658" : "#c2410c";
  const safeMsg = String(message || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f7f5;color:#14201b;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif}
.card{max-width:440px;padding:32px;border-radius:16px;background:#fff;border:1px solid #dde6e1;box-shadow:0 12px 32px rgba(15,35,25,.06);text-align:center}
h1{margin:0 0 10px;font-size:20px;color:${accent}}p{margin:0;font-size:14px;line-height:1.7;color:#465950}</style></head>
<body><div class="card"><h1>${title}</h1><p>${safeMsg}</p></div></body></html>`;
}

export class PozooClient {
  constructor(env = process.env, { fetchImpl = globalThis.fetch, openBrowserImpl = openSystemBrowser } = {}) {
    this.env = env;
    this.fetch = fetchImpl;
    this.openBrowser = openBrowserImpl;
    this.origin = normalizeOrigin(env.POZOO_API_ORIGIN || DEFAULT_ORIGIN);
    this.apiKey = (env.POZOO_API_KEY || "").trim();
    this.envAccessToken = (env.POZOO_ACCESS_TOKEN || "").trim();
    this.clientName = (env.POZOO_CLIENT_NAME || "Pozoo CLI").trim() || "Pozoo CLI";

    const configRoot = process.platform === "win32"
      ? env.LOCALAPPDATA || path.join(homedir(), "AppData", "Local")
      : env.XDG_CONFIG_HOME || path.join(homedir(), ".config");
    this.stateDir = path.resolve(env.POZOO_CLI_CONFIG_DIR || path.join(configRoot, "pozoo-cli"));
    const originHash = createHash("sha256").update(this.origin).digest("hex").slice(0, 24);
    this.sessionFile = path.join(this.stateDir, `session-${originHash}.json`);
    this.mcpSessionId = "";
    this.mcpInitialized = false;
    this.rpcSeq = 0;
  }

  async readStoredSession() {
    try {
      const parsed = JSON.parse(await readFile(this.sessionFile, "utf8"));
      if (parsed && typeof parsed.access_token === "string" && parsed.access_token.length > 0) {
        return parsed;
      }
      return null;
    } catch (err) {
      if (err?.code === "ENOENT") return null;
      throw new PozooCliError("session_store_error", 0, "Could not read local Pozoo session file.");
    }
  }

  async writeStoredSession(session) {
    await atomicWriteFile(this.sessionFile, JSON.stringify(session, null, 2) + "\n", { privateMode: true });
  }

  async clearStoredSession() {
    await rm(this.sessionFile, { force: true }).catch(() => {});
  }

  async fetchJson(method, urlStr, { headers = {}, body = undefined, timeoutMs = 30_000 } = {}) {
    const reqHeaders = new Headers({ Accept: "application/json", ...headers });
    let payload;
    if (body !== undefined) {
      reqHeaders.set("Content-Type", "application/json");
      payload = JSON.stringify(body);
    }
    let resp;
    try {
      resp = await this.fetch(urlStr, {
        method,
        headers: reqHeaders,
        body: payload,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new PozooCliError("network_error", 0, `Request to Pozoo failed (${err?.name || "error"}).`);
    }
    const text = await resp.text();
    let json = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
    }
    return { ok: resp.ok, status: resp.status, headers: resp.headers, json, text };
  }

  async discoverOAuth() {
    const fallback = {
      registration_endpoint: `${this.origin}/v1/oauth/register`,
      authorization_endpoint: `${this.origin}/v1/oauth/authorize`,
      token_endpoint: `${this.origin}/v1/oauth/token`,
    };
    try {
      const res = await this.fetchJson("GET", `${this.origin}/.well-known/oauth-authorization-server`, {
        timeoutMs: 10_000,
      });
      if (res.ok && res.json?.authorization_endpoint && res.json?.token_endpoint) {
        return {
          registration_endpoint: res.json.registration_endpoint || fallback.registration_endpoint,
          authorization_endpoint: res.json.authorization_endpoint,
          token_endpoint: res.json.token_endpoint,
        };
      }
    } catch {
      // Fall back to canonical endpoints on temporary discovery error.
    }
    return fallback;
  }

  async refreshLocalSession(stored) {
    if (!stored?.refresh_token) return null;
    const meta = await this.discoverOAuth();
    const res = await this.fetchJson("POST", meta.token_endpoint, {
      body: {
        grant_type: "refresh_token",
        refresh_token: stored.refresh_token,
      },
      timeoutMs: 15_000,
    });
    if (!res.ok || !res.json?.access_token) {
      if (res.status === 400 || res.status === 401) {
        await this.clearStoredSession();
      }
      return null;
    }
    const expiresInSec = Number(res.json.expires_in) || 7200;
    const updated = {
      origin: this.origin,
      client_id: stored.client_id || "",
      access_token: res.json.access_token,
      refresh_token: res.json.refresh_token || stored.refresh_token,
      scope: res.json.scope || stored.scope || DEFAULT_SCOPES,
      expires_at: Date.now() + expiresInSec * 1000,
      updated_at: new Date().toISOString(),
    };
    await this.writeStoredSession(updated);
    return updated;
  }

  async resolveAuth({ forceRefresh = false } = {}) {
    if (this.apiKey) {
      return { token: this.apiKey, source: "env:POZOO_API_KEY" };
    }
    if (this.envAccessToken) {
      return { token: this.envAccessToken, source: "env:POZOO_ACCESS_TOKEN" };
    }
    let stored = await this.readStoredSession();
    if (!stored) return null;
    const nearExpiry = typeof stored.expires_at === "number" && stored.expires_at <= Date.now() + 60_000;
    if (forceRefresh || nearExpiry) {
      const refreshed = await this.refreshLocalSession(stored);
      if (refreshed) {
        stored = refreshed;
      } else if (forceRefresh || (typeof stored.expires_at === "number" && stored.expires_at <= Date.now())) {
        return null;
      }
    }
    return { token: stored.access_token, source: "local_oauth", session: stored };
  }

  async login({ timeoutSec = 180, openBrowser = true } = {}) {
    const meta = await this.discoverOAuth();
    const { verifier, challenge } = generatePkce();
    const state = base64url(randomBytes(24));

    let resolveCode;
    let rejectCode;
    const callbackPromise = new Promise((resolve, reject) => {
      resolveCode = resolve;
      rejectCode = reject;
    });

    const server = createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
        if (reqUrl.pathname !== "/callback") {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Not Found");
          return;
        }
        const errParam = reqUrl.searchParams.get("error");
        const code = reqUrl.searchParams.get("code");
        const returnedState = reqUrl.searchParams.get("state");
        if (errParam) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(renderCallbackHtml(false, `授权被取消或拒绝（${errParam}）。`));
          rejectCode(new PozooCliError("oauth_denied", 401, `OAuth authorization denied: ${errParam}`));
          return;
        }
        if (!code || returnedState !== state) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(renderCallbackHtml(false, "回调校验失败，请回到 AI 助手重新发起登录。"));
          rejectCode(new PozooCliError("oauth_state_mismatch", 400, "OAuth state verification failed."));
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(renderCallbackHtml(true, "已完成 Pozoo · 破竹授权，可以关闭本页面并返回 AI 助手继续使用。"));
        resolveCode(code);
      } catch (err) {
        rejectCode(err);
      }
    });

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => resolve());
    });

    const { port } = server.address();
    const redirectUri = `http://127.0.0.1:${port}/callback`;

    const timer = setTimeout(() => {
      rejectCode(new PozooCliError("oauth_timeout", 408, `Timed out after ${timeoutSec}s waiting for browser authorization.`));
    }, Math.max(10, timeoutSec) * 1000);
    timer.unref?.();

    try {
      const regRes = await this.fetchJson("POST", meta.registration_endpoint, {
        body: {
          client_name: this.clientName,
          redirect_uris: [redirectUri],
          scope: DEFAULT_SCOPES,
        },
        timeoutMs: 15_000,
      });
      if (!regRes.ok || !regRes.json?.client_id) {
        const errCode = regRes.json?.error?.code || "oauth_register_failed";
        throw new PozooCliError(errCode, regRes.status, "Failed to register OAuth client with Pozoo.");
      }
      const clientId = regRes.json.client_id;
      const authUrl = new URL(meta.authorization_endpoint);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("client_id", clientId);
      authUrl.searchParams.set("redirect_uri", redirectUri);
      authUrl.searchParams.set("code_challenge", challenge);
      authUrl.searchParams.set("code_challenge_method", "S256");
      authUrl.searchParams.set("scope", DEFAULT_SCOPES);
      authUrl.searchParams.set("state", state);
      authUrl.searchParams.set("resource", `${this.origin}/mcp`);

      const authUrlStr = authUrl.toString();
      let opened = false;
      if (openBrowser) {
        opened = Boolean(this.openBrowser(authUrlStr));
      }
      process.stderr.write(
        opened
          ? `已在浏览器打开 Pozoo 授权页，请点击「确认授权」完成登录。\n如果浏览器未弹出，请手动打开：\n${authUrlStr}\n`
          : `请在浏览器打开以下链接完成 Pozoo 授权：\n${authUrlStr}\n`,
      );

      const authCode = await callbackPromise;

      const tokRes = await this.fetchJson("POST", meta.token_endpoint, {
        body: {
          grant_type: "authorization_code",
          client_id: clientId,
          code: authCode,
          code_verifier: verifier,
          redirect_uri: redirectUri,
        },
        timeoutMs: 20_000,
      });
      if (!tokRes.ok || !tokRes.json?.access_token) {
        const errCode = tokRes.json?.error || "oauth_token_exchange_failed";
        throw new PozooCliError(String(errCode), tokRes.status, "Failed to exchange OAuth authorization code.");
      }
      const expiresInSec = Number(tokRes.json.expires_in) || 7200;
      const stored = {
        origin: this.origin,
        client_id: clientId,
        access_token: tokRes.json.access_token,
        refresh_token: tokRes.json.refresh_token || "",
        scope: tokRes.json.scope || DEFAULT_SCOPES,
        expires_at: Date.now() + expiresInSec * 1000,
        updated_at: new Date().toISOString(),
      };
      await this.writeStoredSession(stored);

      let account = null;
      try {
        account = await this.callMcpTool("pozoo_account_status", {});
      } catch {
        account = null;
      }
      return {
        signed_in: true,
        origin: this.origin,
        scope: stored.scope,
        expires_at: new Date(stored.expires_at).toISOString(),
        account,
      };
    } finally {
      clearTimeout(timer);
      await new Promise((resolve) => server.close(() => resolve()));
    }
  }

  async mcpRpc(method, params = {}, { timeoutMs = 60_000 } = {}) {
    let auth = await this.resolveAuth();
    if (!auth) {
      throw new PozooCliError(
        "authentication_required",
        401,
        "Not signed in to Pozoo. Run `pozoo-cli auth login` or set POZOO_API_KEY.",
      );
    }

    const sendOnce = async (token) => {
      const reqId = ++this.rpcSeq;
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/json, text/event-stream",
      };
      if (this.mcpSessionId) headers["Mcp-Session-Id"] = this.mcpSessionId;
      return this.fetchJson("POST", `${this.origin}/mcp`, {
        headers,
        body: { jsonrpc: "2.0", id: reqId, method, params },
        timeoutMs,
      });
    };

    let res = await sendOnce(auth.token);
    if (res.status === 401 && auth.source === "local_oauth") {
      auth = await this.resolveAuth({ forceRefresh: true });
      if (!auth) {
        throw new PozooCliError(
          "authentication_expired",
          401,
          "Pozoo session expired. Please run `pozoo-cli auth login` again.",
        );
      }
      res = await sendOnce(auth.token);
    }

    const sid = res.headers.get("mcp-session-id");
    if (sid) this.mcpSessionId = sid;

    if (res.status === 401) {
      throw new PozooCliError("authentication_required", 401, "Pozoo rejected credentials. Run `pozoo-cli auth login`.");
    }
    if (!res.ok || !res.json) {
      const code = res.json?.error?.code || `mcp_http_${res.status}`;
      const msg = res.json?.error?.message || `Pozoo MCP returned HTTP ${res.status}.`;
      throw new PozooCliError(String(code), res.status, msg);
    }
    if (res.json.error) {
      throw new PozooCliError(
        `mcp_rpc_${res.json.error.code ?? "error"}`,
        400,
        res.json.error.message || "MCP JSON-RPC error",
      );
    }
    return res.json.result;
  }

  async ensureInitialized() {
    if (this.mcpInitialized) return;
    await this.mcpRpc("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "pozoo-cli", version: CLI_VERSION },
    });
    this.mcpInitialized = true;
  }

  async listTools(search = "") {
    await this.ensureInitialized();
    const result = await this.mcpRpc("tools/list", {});
    let tools = Array.isArray(result?.tools) ? result.tools : [];
    const q = search.trim().toLowerCase();
    if (q) {
      tools = tools.filter(
        (t) =>
          String(t.name || "").toLowerCase().includes(q) ||
          String(t.description || "").toLowerCase().includes(q),
      );
    }
    return {
      count: tools.length,
      tools: tools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    };
  }

  async callMcpTool(toolName, args = {}, { timeoutMs = 120_000 } = {}) {
    await this.ensureInitialized();
    const result = await this.mcpRpc("tools/call", { name: toolName, arguments: args }, { timeoutMs });
    let payload = result?.structuredContent;
    if (payload === undefined && Array.isArray(result?.content) && result.content[0]?.text) {
      try {
        payload = JSON.parse(result.content[0].text);
      } catch {
        payload = { text: result.content[0].text };
      }
    }
    if (result?.isError) {
      const errObj = payload?.error || payload;
      const code = typeof errObj?.code === "string" ? errObj.code : "tool_error";
      const msg = typeof errObj?.message === "string" ? errObj.message : `Tool ${toolName} returned an error.`;
      throw new PozooCliError(code, 400, msg, payload);
    }
    return payload;
  }

  async listResources() {
    await this.ensureInitialized();
    return this.mcpRpc("resources/list", {});
  }

  async readGuide(nameOrUri) {
    await this.ensureInitialized();
    const uri = GUIDE_ALIASES[nameOrUri] || nameOrUri;
    const result = await this.mcpRpc("resources/read", { uri });
    const first = Array.isArray(result?.contents) ? result.contents[0] : null;
    if (!first) {
      throw new PozooCliError("resource_not_found", 404, `Resource not found: ${uri}`);
    }
    return { uri: first.uri || uri, mimeType: first.mimeType || "text/markdown", text: first.text || "" };
  }

  async doctor() {
    const health = await this.fetchJson("GET", `${this.origin}/health`, { timeoutMs: 10_000 });
    const reachable = health.ok && health.json?.status === "ok";
    const serverVersion = health.headers.get("x-pozoo-version") || health.json?.version || "";
    const auth = await this.resolveAuth();
    const report = {
      cli_version: CLI_VERSION,
      origin: this.origin,
      mcp_endpoint: `${this.origin}/mcp`,
      reachable,
      server_version: serverVersion,
      signed_in: false,
      auth_source: auth?.source || "missing",
      account: null,
    };
    if (!reachable || !auth) return report;
    try {
      const account = await this.callMcpTool("pozoo_account_status", {});
      report.signed_in = true;
      report.account = account;
    } catch (err) {
      report.auth_error = err instanceof PozooCliError ? err.code : "account_check_failed";
    }
    return report;
  }

  async exportCsv(kind, jobId, { outFile, tier = "qualified", maxRows = 200 } = {}) {
    if (!jobId) {
      throw new PozooCliError("invalid_arguments", 400, "job_id is required.");
    }
    if (!outFile) {
      throw new PozooCliError("invalid_arguments", 400, "--out <path> is required.");
    }
    const toolName = kind === "creator" ? "pozoo_creator_job_export" : "pozoo_job_export";
    const args = kind === "creator"
      ? { job_id: jobId, tier: tier || "qualified" }
      : { job_id: jobId, tier: tier || "qualified", max_rows: maxRows };
    const payload = await this.callMcpTool(toolName, args, { timeoutMs: 90_000 });
    const csvText = typeof payload?.csv === "string"
      ? payload.csv
      : typeof payload?.content === "string"
        ? payload.content
        : "";
    if (!csvText) {
      throw new PozooCliError("empty_export", 404, "No CSV content returned for this job.", payload);
    }
    const targetPath = path.resolve(outFile);
    const bomText = csvText.startsWith("\uFEFF") ? csvText : `\uFEFF${csvText}`;
    await atomicWriteFile(targetPath, bomText);
    const lines = csvText.trim().split(/\r?\n/);
    return {
      path: targetPath,
      kind,
      job_id: jobId,
      rows: payload?.row_count ?? Math.max(0, lines.length - 1),
      bytes: Buffer.byteLength(bomText, "utf8"),
      truncated: Boolean(payload?.truncated),
    };
  }
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg === "-v" || arg === "--version") {
      flags.version = true;
    } else if (arg === "-h" || arg === "--help") {
      flags.help = true;
    } else if (arg === "--json" || arg === "--no-browser") {
      flags[arg.slice(2)] = true;
    } else if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("--")) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i += 1;
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

function helpText() {
  return `Pozoo · 破竹 CLI v${CLI_VERSION} — Thin OAuth 2.1 + Streamable HTTP MCP client

Usage:
  pozoo-cli --version
  pozoo-cli doctor
  pozoo-cli auth login [--timeout 180] [--no-browser]
  pozoo-cli auth status
  pozoo-cli auth logout
  pozoo-cli tools [--search <keyword>]
  pozoo-cli tool <tool_name> [--input '<json>'] [--input-file <path>]
  pozoo-cli resources
  pozoo-cli guide <b2b|growth-loop|customs|pricing|pozoo://...>
  pozoo-cli export <b2b|creator> <job_id> --out <file.csv> [--tier qualified|high_match|worth_reaching|all]

Environment overrides:
  POZOO_API_ORIGIN      Default: ${DEFAULT_ORIGIN}
  POZOO_API_KEY         Optional pz_live_* Personal API Key (bypasses OAuth login)
  POZOO_CLI_CONFIG_DIR  Optional custom directory for local OAuth session cache
`;
}

export async function runCli(argv, env = process.env, deps = {}) {
  const { positionals, flags } = parseArgs(argv);
  if (flags.version) {
    return { rawText: `pozoo-cli ${CLI_VERSION}\n`, exitCode: 0 };
  }
  if (flags.help || positionals.length === 0) {
    return { rawText: helpText(), exitCode: 0 };
  }

  const client = new PozooClient(env, deps);
  const [cmd, sub, third] = positionals;

  try {
    if (cmd === "doctor") {
      return { payload: { ok: true, data: await client.doctor() }, exitCode: 0 };
    }
    if (cmd === "auth") {
      if (sub === "login") {
        const timeoutSec = flags.timeout ? Number(flags.timeout) : 180;
        const data = await client.login({
          timeoutSec: Number.isFinite(timeoutSec) ? timeoutSec : 180,
          openBrowser: !flags["no-browser"],
        });
        return { payload: { ok: true, data }, exitCode: 0 };
      }
      if (sub === "status") {
        const data = await client.doctor();
        return { payload: { ok: true, data }, exitCode: 0 };
      }
      if (sub === "logout") {
        await client.clearStoredSession();
        return { payload: { ok: true, data: { signed_in: false, cleared: true } }, exitCode: 0 };
      }
      throw new PozooCliError("invalid_arguments", 400, "Use `pozoo-cli auth login|status|logout`.");
    }
    if (cmd === "tools") {
      const data = await client.listTools(typeof flags.search === "string" ? flags.search : "");
      return { payload: { ok: true, data }, exitCode: 0 };
    }
    if (cmd === "tool") {
      if (!sub) {
        throw new PozooCliError("invalid_arguments", 400, "Specify a tool name, e.g. `pozoo-cli tool pozoo_account_status`.");
      }
      let toolArgs = {};
      if (typeof flags["input-file"] === "string") {
        const raw = await readFile(path.resolve(flags["input-file"]), "utf8");
        try {
          toolArgs = JSON.parse(raw);
        } catch {
          throw new PozooCliError("invalid_json", 400, `Invalid JSON in --input-file: ${flags["input-file"]}`);
        }
      } else if (typeof flags.input === "string") {
        try {
          toolArgs = JSON.parse(flags.input);
        } catch {
          throw new PozooCliError("invalid_json", 400, "Invalid JSON in --input.");
        }
      }
      if (!toolArgs || typeof toolArgs !== "object" || Array.isArray(toolArgs)) {
        throw new PozooCliError("invalid_json", 400, "Tool input must be a JSON object.");
      }
      const data = await client.callMcpTool(sub, toolArgs);
      return { payload: { ok: true, data }, exitCode: 0 };
    }
    if (cmd === "resources") {
      const data = await client.listResources();
      return { payload: { ok: true, data }, exitCode: 0 };
    }
    if (cmd === "guide") {
      if (!sub) {
        throw new PozooCliError("invalid_arguments", 400, "Specify guide: b2b | growth-loop | customs | pricing | pozoo://...");
      }
      const data = await client.readGuide(sub);
      return { payload: { ok: true, data }, exitCode: 0 };
    }
    if (cmd === "export") {
      if (!["b2b", "creator"].includes(sub) || !third) {
        throw new PozooCliError(
          "invalid_arguments",
          400,
          "Usage: pozoo-cli export <b2b|creator> <job_id> --out <file.csv>",
        );
      }
      const data = await client.exportCsv(sub, third, {
        outFile: typeof flags.out === "string" ? flags.out : "",
        tier: typeof flags.tier === "string" ? flags.tier : "qualified",
        maxRows: flags["max-rows"] ? Number(flags["max-rows"]) : 200,
      });
      return { payload: { ok: true, data }, exitCode: 0 };
    }
    throw new PozooCliError("unknown_command", 400, `Unknown command '${cmd}'. Run \`pozoo-cli --help\`.`);
  } catch (err) {
    const cliErr = err instanceof PozooCliError
      ? err
      : new PozooCliError("unexpected_error", 0, err instanceof Error ? err.message : String(err));
    const errorObj = { code: cliErr.code, status: cliErr.status, message: cliErr.message };
    if (cliErr.details !== undefined) errorObj.details = cliErr.details;
    return { payload: { ok: false, error: errorObj }, exitCode: 1 };
  }
}

const isMain = process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);
if (isMain) {
  runCli(process.argv.slice(2)).then(({ rawText, payload, exitCode }) => {
    if (rawText !== undefined) {
      process.stdout.write(rawText);
    } else {
      process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
    }
    process.exitCode = exitCode;
  });
}
