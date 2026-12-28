import { PACKAGE_VERSION } from "./constants.mjs";

const EXPECTED_MCP_PROBE_STATUSES = new Set([200, 401, 403, 405]);

/**
 * Verifies a remote Streamable HTTP MCP endpoint's OAuth 2.1 discovery chain:
 *   1) Unauthenticated POST /mcp -> expected MCP/OAuth status (200/401/403/405) + optional WWW-Authenticate resource_metadata
 *   2) RFC 9728 Protected Resource Metadata (PRM)
 *   3) RFC 8414 / OIDC Authorization Server Metadata (ASM) with PKCE S256
 */
export async function verifyRemoteMcpOAuth(mcpUrl, { fetchImpl = globalThis.fetch } = {}) {
  const parsedUrl = new URL(mcpUrl);
  const origin = parsedUrl.origin;

  let challengeStatus = 0;
  let prmUrl = `${origin}/.well-known/oauth-protected-resource`;

  const probeRes = await fetchImpl(mcpUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "pozoo-setup-verifier", version: PACKAGE_VERSION },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  challengeStatus = probeRes.status;

  const wwwAuth = probeRes.headers.get("www-authenticate") || "";
  await probeRes.body?.cancel().catch(() => {});

  if (!EXPECTED_MCP_PROBE_STATUSES.has(challengeStatus)) {
    throw new Error(`MCP endpoint probe returned unexpected HTTP ${challengeStatus} at ${mcpUrl}`);
  }

  const match = wwwAuth.match(/resource_metadata="([^"]+)"/i);
  if (match && match[1]) {
    prmUrl = match[1];
  }

  const prmRes = await fetchImpl(prmUrl, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!prmRes.ok) {
    await prmRes.body?.cancel().catch(() => {});
    throw new Error(`Protected Resource Metadata check failed (${prmRes.status}) at ${prmUrl}`);
  }
  const prm = await prmRes.json();
  const authServer = Array.isArray(prm.authorization_servers) ? prm.authorization_servers[0] : "";
  if (!authServer) {
    throw new Error(`Missing authorization_servers in PRM response from ${prmUrl}`);
  }

  const cleanAuthServer = String(authServer).replace(/\/+$/, "");
  const asmCandidates = [
    `${cleanAuthServer}/.well-known/oauth-authorization-server`,
    `${cleanAuthServer}/.well-known/openid-configuration`,
  ];

  let asm = null;
  let asmUrl = asmCandidates[0];
  for (const candidate of asmCandidates) {
    const res = await fetchImpl(candidate, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      asm = await res.json();
      asmUrl = candidate;
      break;
    }
    await res.body?.cancel().catch(() => {});
  }

  if (!asm || !asm.authorization_endpoint || !asm.token_endpoint) {
    throw new Error(`Authorization Server Metadata incomplete at ${asmUrl}`);
  }

  const pkceMethods = Array.isArray(asm.code_challenge_methods_supported)
    ? asm.code_challenge_methods_supported
    : [];

  return {
    ok: true,
    mcpUrl,
    challengeStatus,
    oauthChallengeDetected: challengeStatus === 401,
    prmUrl,
    resource: prm.resource || mcpUrl,
    issuer: asm.issuer || cleanAuthServer,
    authorizationEndpoint: asm.authorization_endpoint,
    tokenEndpoint: asm.token_endpoint,
    registrationEndpoint: asm.registration_endpoint || null,
    pkceS256: pkceMethods.includes("S256"),
    cimdSupported: Boolean(asm.client_id_metadata_document_supported),
  };
}
