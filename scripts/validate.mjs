import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const EXPECTED_MCP_URL = "https://sourcing.pozhuai.com/mcp";
const EXPECTED_REGISTRY_ID = "io.github.pozoo-org/pozoo";
const BANNED_PATTERN =
  /EnsembleData|CommonStack|Findymail|Serper|Apollo|ImportYeti|Apify|uktradeinfo|HMRC|ised-isde|CBSA|cid-bdic|Zauba|Panjiva|ImportGenius|pozoo\.cn|pz_live_[A-Za-z0-9]{12,}|AKID[A-Za-z0-9]{16,}/i;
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
  if (file.endsWith(".json")) {
    JSON.parse(content);
    jsonChecked += 1;
  }
}

// Enforce single unified brand layout (no legacy split packages/skills).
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
assert.ok(constantsSource.includes(EXPECTED_MCP_URL), "src/constants.mjs must target Pozoo MCP URL");
assert.ok(constantsSource.includes(EXPECTED_REGISTRY_ID), "src/constants.mjs must record Official MCP Registry ID");
await fs.access(path.join(ROOT, "bin", "pozoo.mjs"));

const serverJson = JSON.parse(
  await fs.readFile(path.join(ROOT, "mcp-registry", "server.json"), "utf8"),
);
assert.equal(serverJson.name, EXPECTED_REGISTRY_ID);
assert.equal(serverJson.remotes[0].url, EXPECTED_MCP_URL);
assert.equal(serverJson.remotes[0].type, "streamable-http");
assert.ok(
  serverJson.description.length > 0 && serverJson.description.length <= 100,
  "mcp-registry/server.json description must satisfy 2025-12-11 <=100 char limit",
);

const skillMd = await fs.readFile(path.join(ROOT, "skills", "pozoo", "SKILL.md"), "utf8");
const frontmatter = skillMd.match(/^---\r?\n([\s\S]*?)\r?\n---/);
assert.ok(frontmatter, "skills/pozoo/SKILL.md must start with YAML frontmatter");
assert.match(frontmatter[1], /^name: pozoo$/m);
assert.ok(
  frontmatter[1].includes(`version: "${pkg.version}"`),
  `skills/pozoo/SKILL.md version must match package.json (${pkg.version})`,
);
assert.ok(skillMd.includes(EXPECTED_MCP_URL));
assert.ok(skillMd.includes(EXPECTED_REGISTRY_ID));
assert.ok(skillMd.includes("pozoo_core_account"));
assert.ok(skillMd.includes("pozoo_core_profile"));
assert.ok(skillMd.includes("pozoo_core_perspective"));
assert.ok(skillMd.includes("pozoo_buyer_open_case"));
assert.ok(skillMd.includes("pozoo_buyer_get_suppliers"));
assert.ok(skillMd.includes("pozoo_seller_buyers_discover"));
await fs.access(path.join(ROOT, "skills", "pozoo", "agents", "openai.yaml"));

for (const readme of ["README.md", "README.zh.md"]) {
  const md = await fs.readFile(path.join(ROOT, readme), "utf8");
  assert.ok(md.includes(EXPECTED_MCP_URL), `${readme} must include Pozoo MCP endpoint`);
  assert.ok(md.includes(EXPECTED_REGISTRY_ID), `${readme} must include Official MCP Registry ID`);
  assert.ok(md.includes("npx -y pozoo setup"), `${readme} must document npx -y pozoo setup`);
}

console.log(
  `[OK] pozoo v${pkg.version} validated: ${textChecked} text files scanned, ${jsonChecked} JSON manifests valid, 0 leaks.`,
);
