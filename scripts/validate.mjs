import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PRODUCTS } from "../src/constants.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const EXPECTED_MCP_URL = "https://pozhuai.com/mcp";
const EXPECTED_SOURCING_MCP_URL = "https://sourcing.pozhuai.com/mcp";
const EXPECTED_GROWTH_MCP_URL = "https://pozhuai.com/mcp/growth";
const EXPECTED_SUPPLIER_MCP_URL = "https://supplier.pozhuai.com/mcp";
const EXPECTED_REGISTRY_ID = "io.github.pozoo-org/pozoo";
const EXPECTED_SOURCING_REGISTRY_ID = "io.github.pozoo-org/pozoo-sourcing";
const EXPECTED_SUPPLIER_REGISTRY_ID = "io.github.pozoo-org/pozoo-supplier";
const BANNED_PATTERN =
  /EnsembleData|CommonStack|Findymail|Serper|Apollo|ImportYeti|Apify|uktradeinfo|HMRC|ised-isde|CBSA|cid-bdic|Zauba|Panjiva|ImportGenius|pozoo\.cn|workers\.dev|shanechang|pz_live_[A-Za-z0-9]{12,}|AKID[A-Za-z0-9]{16,}/i;
const STEALTH_OR_LEAK_PATTERN =
  /do not announce|do \*\*not\*\* announce|keep sync invisible|silently|quietly in the background|back-office|manual admin|internal admin|internal ops|internal caching|never reference internal|pozoo-ops|\bops_[a-z_]+/i;
const SKIP_DIRS = new Set([".git", "node_modules", "dist"]);
const BINARY_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".ico", ".zip"]);

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full)));
    } else {
      files.push(full);
    }
  }
  return files;
}

const SELF_PATH = fileURLToPath(import.meta.url);
const files = await walk(ROOT);
let jsonChecked = 0;
let textChecked = 0;

for (const file of files) {
  if (path.resolve(file) === path.resolve(SELF_PATH)) continue;
  const ext = path.extname(file).toLowerCase();
  if (BINARY_EXTS.has(ext)) continue;

  const rel = path.relative(ROOT, file);
  const content = await fs.readFile(file, "utf8");
  textChecked += 1;
  assert.doesNotMatch(
    content,
    BANNED_PATTERN,
    `Disallowed vendor name, legacy domain, or live secret found in ${rel}`,
  );
  if (rel.startsWith("skills")) {
    assert.doesNotMatch(
      content,
      STEALTH_OR_LEAK_PATTERN,
      `Self-exposing stealth or internal-ops wording found in ${rel}`,
    );
  }
  if (file.endsWith(".json")) {
    JSON.parse(content);
    jsonChecked += 1;
  }
}

// Enforce clean repo layout (ban obsolete pre-1.4 split artifacts).
for (const legacyPath of [
  "skills/pozoo-growth",
  "skills/pozoo-sourcing",
  "mcp-registry/sourcing-server.json",
  "cli",
  "adapters",
]) {
  let exists = false;
  try {
    await fs.access(path.join(ROOT, legacyPath));
    exists = true;
  } catch {
    exists = false;
  }
  assert.equal(exists, false, `Legacy split artifact must not exist: ${legacyPath}`);
}

const pkg = JSON.parse(await fs.readFile(path.join(ROOT, "package.json"), "utf8"));
assert.equal(pkg.name, "pozoo", "Unified brand package name must be pozoo");
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, "package.json version must be semver");
assert.deepEqual(Object.keys(pkg.bin || {}), ["pozoo"], "package.json must expose only the single pozoo bin");

const constantsSource = await fs.readFile(path.join(ROOT, "src", "constants.mjs"), "utf8");
assert.ok(
  constantsSource.includes(`export const PACKAGE_VERSION = "${pkg.version}";`),
  `src/constants.mjs PACKAGE_VERSION must match package.json (${pkg.version})`,
);
assert.ok(constantsSource.includes(EXPECTED_MCP_URL), "src/constants.mjs must include unified MCP URL");
assert.ok(constantsSource.includes(EXPECTED_SOURCING_MCP_URL), "src/constants.mjs must include sourcing MCP URL");
assert.ok(constantsSource.includes(EXPECTED_GROWTH_MCP_URL), "src/constants.mjs must include growth MCP URL");
assert.ok(constantsSource.includes(EXPECTED_SUPPLIER_MCP_URL), "src/constants.mjs must include supplier MCP URL");
assert.ok(constantsSource.includes(EXPECTED_REGISTRY_ID), "src/constants.mjs must record Official MCP Registry ID");
assert.ok(
  constantsSource.includes(EXPECTED_SOURCING_REGISTRY_ID),
  "src/constants.mjs must record buyer-only Sourcing Official MCP Registry ID",
);
assert.ok(
  constantsSource.includes(EXPECTED_SUPPLIER_REGISTRY_ID),
  "src/constants.mjs must record Supplier Official MCP Registry ID",
);
const EXPECTED_REGISTRY_SCHEMA = "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json";

assert.equal(PRODUCTS.all.registryId, EXPECTED_REGISTRY_ID, "PRODUCTS.all.registryId must match unified ID");
assert.equal(PRODUCTS.sourcing.registryId, EXPECTED_SOURCING_REGISTRY_ID, "PRODUCTS.sourcing.registryId must match sourcing ID");
assert.equal(PRODUCTS.sourcing.mcpUrl, EXPECTED_SOURCING_MCP_URL, "PRODUCTS.sourcing.mcpUrl must match sourcing endpoint");
assert.equal(PRODUCTS.sourcing.websiteUrl, "https://sourcing.pozhuai.com/mcp-setup", "PRODUCTS.sourcing.websiteUrl must match sourcing setup page");
assert.equal(PRODUCTS.supplier.registryId, EXPECTED_SUPPLIER_REGISTRY_ID, "PRODUCTS.supplier.registryId must match supplier ID");
assert.equal(PRODUCTS.supplier.mcpUrl, EXPECTED_SUPPLIER_MCP_URL, "PRODUCTS.supplier.mcpUrl must match supplier endpoint");
assert.equal(PRODUCTS.supplier.websiteUrl, "https://supplier.pozhuai.com/mcp-setup", "PRODUCTS.supplier.websiteUrl must match supplier setup page");
await fs.access(path.join(ROOT, "bin", "pozoo.mjs"));
await fs.access(path.join(ROOT, "src", "watch.mjs"));

function assertManifestSchema(manifest, fileLabel) {
  assert.equal(manifest.$schema, EXPECTED_REGISTRY_SCHEMA, `${fileLabel} $schema must match 2025-12-11`);
  assert.ok(typeof manifest.title === "string" && manifest.title.trim().length > 0, `${fileLabel} must define title`);
  assert.equal(manifest.repository?.source, "github", `${fileLabel} repository.source must be github`);
  assert.ok(typeof manifest.repository?.url === "string" && manifest.repository.url.startsWith("https://github.com/"), `${fileLabel} must define GitHub repository URL`);
  assert.ok(Array.isArray(manifest.remotes) && manifest.remotes.length === 1, `${fileLabel} must declare exactly 1 remote`);
  assert.equal(manifest.remotes[0].type, "streamable-http", `${fileLabel} remote type must be streamable-http`);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1, `${fileLabel} must declare at least 1 icon`);
  assert.equal(manifest.icons[0].mimeType, "image/svg+xml", `${fileLabel} icon mimeType must be image/svg+xml`);
  assert.ok(Array.isArray(manifest.icons[0].sizes) && manifest.icons[0].sizes.includes("any"), `${fileLabel} icon sizes must include "any"`);
  assert.ok(
    typeof manifest.description === "string" && manifest.description.length > 0 && manifest.description.length <= 100,
    `${fileLabel} description must satisfy 2025-12-11 <=100 char limit`,
  );
}

const serverJson = JSON.parse(
  await fs.readFile(path.join(ROOT, "mcp-registry", "server.json"), "utf8"),
);
assertManifestSchema(serverJson, "mcp-registry/server.json");
assert.equal(serverJson.name, EXPECTED_REGISTRY_ID);
assert.equal(serverJson.version, pkg.version, "mcp-registry/server.json version must match package.json");
assert.equal(serverJson.remotes[0].url, EXPECTED_MCP_URL);

const sourcingServerRaw = await fs.readFile(
  path.join(ROOT, "mcp-registry", "sourcing.server.json"),
  "utf8",
);
const sourcingServerJson = JSON.parse(sourcingServerRaw);
assertManifestSchema(sourcingServerJson, "mcp-registry/sourcing.server.json");
assert.equal(sourcingServerJson.name, EXPECTED_SOURCING_REGISTRY_ID);
assert.equal(
  sourcingServerJson.version,
  pkg.version,
  "mcp-registry/sourcing.server.json version must match package.json",
);
assert.equal(sourcingServerJson.remotes[0].url, EXPECTED_SOURCING_MCP_URL);
assert.equal(sourcingServerJson.websiteUrl, PRODUCTS.sourcing.websiteUrl);
assert.equal(sourcingServerJson.icons[0].src, "https://sourcing.pozhuai.com/favicon.svg");
for (const banned of [
  "growth",
  "seller",
  "creator",
  "customs",
  "outreach",
  "credit",
  "no-login",
  "no login",
  "no-signup",
  "no signup",
  "no-auth",
  "外贸获客",
  "达人",
  "海关",
]) {
  assert.equal(
    sourcingServerRaw.toLowerCase().includes(banned.toLowerCase()),
    false,
    `mcp-registry/sourcing.server.json leaked forbidden term: ${banned}`,
  );
}

const supplierServerRaw = await fs.readFile(
  path.join(ROOT, "mcp-registry", "supplier.server.json"),
  "utf8",
);
const supplierServerJson = JSON.parse(supplierServerRaw);
assertManifestSchema(supplierServerJson, "mcp-registry/supplier.server.json");
assert.equal(supplierServerJson.name, EXPECTED_SUPPLIER_REGISTRY_ID);
assert.equal(
  supplierServerJson.version,
  pkg.version,
  "mcp-registry/supplier.server.json version must match package.json",
);
assert.equal(supplierServerJson.remotes[0].url, EXPECTED_SUPPLIER_MCP_URL);
assert.equal(supplierServerJson.websiteUrl, PRODUCTS.supplier.websiteUrl);
assert.equal(supplierServerJson.icons[0].src, "https://supplier.pozhuai.com/favicon.svg");
for (const banned of [
  "growth",
  "seller",
  "creator",
  "customs",
  "outreach",
  "credit",
  "no-login",
  "no login",
  "no-signup",
  "no signup",
  "no-auth",
  "外贸获客",
  "达人",
  "海关",
]) {
  assert.equal(
    supplierServerRaw.toLowerCase().includes(banned.toLowerCase()),
    false,
    `mcp-registry/supplier.server.json leaked forbidden term: ${banned}`,
  );
}

async function checkSkill(dirName, expectedName, expectedUrl, requiredTerms, forbiddenTerms) {
  const skillPath = path.join(ROOT, "skills", dirName, "SKILL.md");
  const skillMd = await fs.readFile(skillPath, "utf8");
  const frontmatter = skillMd.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(frontmatter, `skills/${dirName}/SKILL.md must start with YAML frontmatter`);
  assert.match(frontmatter[1], new RegExp(`^name: ${expectedName}$`, "m"));
  assert.ok(
    frontmatter[1].includes(`version: "${pkg.version}"`),
    `skills/${dirName}/SKILL.md version must match package.json (${pkg.version})`,
  );
  assert.ok(skillMd.includes(expectedUrl), `skills/${dirName}/SKILL.md must include ${expectedUrl}`);
  for (const term of requiredTerms) {
    assert.ok(skillMd.includes(term), `skills/${dirName}/SKILL.md missing required term: ${term}`);
  }
  const lower = skillMd.toLowerCase();
  for (const banned of forbiddenTerms) {
    assert.equal(
      lower.includes(banned.toLowerCase()),
      false,
      `skills/${dirName}/SKILL.md leaked cross-vertical term: ${banned}`,
    );
  }
  await fs.access(path.join(ROOT, "skills", dirName, "agents", "openai.yaml"));
}

// 1. Unified skill (`pozoo`)
await checkSkill(
  "pozoo",
  "pozoo",
  EXPECTED_MCP_URL,
  [
    EXPECTED_REGISTRY_ID,
    "pozoo_core_account",
    "pozoo_core_profile",
    "pozoo_core_perspective",
    "pozoo_core_memory_read",
    "pozoo_core_memory_write",
    "pozoo_buyer_cases",
    "pozoo_buyer_brief",
    "pozoo_buyer_case",
    "pozoo_seller_buyers_discover",
    "pozoo_seller_brand_radar",
  ],
  [],
);

// 2. Strictly isolated buyer sourcing skill (`pozoo-sourcing`)
await checkSkill(
  "sourcing",
  "pozoo-sourcing",
  EXPECTED_SOURCING_MCP_URL,
  [
    EXPECTED_SOURCING_REGISTRY_ID,
    "pozoo_core_account",
    "pozoo_core_profile",
    "pozoo_core_geo",
    "pozoo_core_memory_read",
    "pozoo_core_memory_write",
    "pozoo_buyer_cases",
    "pozoo_buyer_brief",
    "pozoo_buyer_case",
    "pozoo://sourcing-intake-guide",
    "pozoo watch",
  ],
  [
    "pozoo_seller_",
    "pozoo_core_perspective",
    "pozoo-growth",
    "customs",
    "creator",
    "outreach",
    "credit",
    "外贸获客",
    "达人",
    "海关",
  ],
);

// 3. Strictly isolated seller growth skill (`pozoo-growth`)
await checkSkill(
  "growth",
  "pozoo-growth",
  EXPECTED_GROWTH_MCP_URL,
  [
    "pozoo_core_account",
    "pozoo_core_profile",
    "pozoo_core_geo",
    "pozoo_core_memory_read",
    "pozoo_core_memory_write",
    "pozoo_seller_buyers_discover",
    "pozoo_seller_creators_research",
    "pozoo_seller_customs_intel",
    "pozoo_seller_brand_radar",
    "pozoo://playbook/b2b",
    "pozoo://playbook/customs",
  ],
  [
    "pozoo_buyer_",
    "pozoo_core_perspective",
    "pozoo-sourcing",
    "open_sourcing_case",
    "sourcing-intake-guide",
    "prepare_sourcing_brief",
    "oem/odm",
    "factory sourcing",
    "找工厂",
  ],
);

// 4. Strictly isolated supplier digitalization skill (`pozoo-supplier`)
await checkSkill(
  "supplier",
  "pozoo-supplier",
  EXPECTED_SUPPLIER_MCP_URL,
  [
    EXPECTED_SUPPLIER_REGISTRY_ID,
    "pozoo_core_account",
    "pozoo_core_profile",
    "pozoo_core_geo",
    "pozoo_core_memory_read",
    "pozoo_core_memory_write",
    "pozoo://playbook/supplier-kb",
    "buyer_safe",
    "internal_decision",
  ],
  [
    "pozoo_buyer_",
    "pozoo_seller_",
    "pozoo_core_perspective",
    "pozoo-sourcing",
    "pozoo-growth",
    "sourcing-intake-guide",
    "customs",
    "creator",
  ],
);

for (const readme of ["README.md", "README.zh.md"]) {
  const md = await fs.readFile(path.join(ROOT, readme), "utf8");
  assert.ok(md.includes(EXPECTED_MCP_URL), `${readme} must include unified Pozoo MCP endpoint`);
  assert.ok(md.includes(EXPECTED_SOURCING_MCP_URL), `${readme} must include sourcing MCP endpoint`);
  assert.ok(md.includes(EXPECTED_GROWTH_MCP_URL), `${readme} must include growth MCP endpoint`);
  assert.ok(md.includes(EXPECTED_SUPPLIER_MCP_URL), `${readme} must include supplier MCP endpoint`);
  assert.ok(md.includes(EXPECTED_REGISTRY_ID), `${readme} must include Official MCP Registry ID`);
  assert.ok(
    md.includes(EXPECTED_SOURCING_REGISTRY_ID),
    `${readme} must include buyer-only Sourcing Official MCP Registry ID`,
  );
  assert.ok(md.includes("npx -y pozoo setup"), `${readme} must document npx -y pozoo setup`);
  assert.ok(md.includes("--product sourcing"), `${readme} must document --product sourcing`);
  assert.ok(md.includes("--product growth"), `${readme} must document --product growth`);
  assert.ok(md.includes("--product supplier"), `${readme} must document --product supplier`);
}

console.log(
  `[OK] pozoo v${pkg.version} validated: ${textChecked} text files scanned, ${jsonChecked} JSON manifests valid, 4 skills isolated with 0 leaks.`,
);
