import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const EXPECTED_ORIGIN = "https://api.pozhuai.com";
const EXPECTED_MCP_URL = `${EXPECTED_ORIGIN}/mcp`;
const EXPECTED_SOURCING_MCP_URL = "https://sourcing.pozhuai.com/mcp";
const EXPECTED_CHROME_STORE_URL =
  "https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn";
const EXPECTED_RELEASES_URL =
  "https://github.com/pozoo-org/pozoo-plugins/releases";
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

const pkg = JSON.parse(await fs.readFile(path.join(ROOT, "package.json"), "utf8"));
assert.equal(pkg.name, "pozoo", "Unified brand package name must be pozoo");
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, "package.json version must be semver");

const constantsSource = await fs.readFile(path.join(ROOT, "src", "constants.mjs"), "utf8");
assert.ok(
  constantsSource.includes(`export const PACKAGE_VERSION = "${pkg.version}";`),
  `src/constants.mjs PACKAGE_VERSION must match package.json (${pkg.version})`,
);
assert.ok(
  constantsSource.includes(EXPECTED_SOURCING_MCP_URL),
  "src/constants.mjs must register sourcing.pozhuai.com/mcp",
);
assert.ok(
  constantsSource.includes(EXPECTED_MCP_URL),
  "src/constants.mjs must register api.pozhuai.com/mcp",
);
await fs.access(path.join(ROOT, "bin", "pozoo.mjs"));

const cliSource = await fs.readFile(path.join(ROOT, "cli", "pozoo.mjs"), "utf8");
assert.ok(
  cliSource.includes(`export const CLI_VERSION = "${pkg.version}";`),
  `cli/pozoo.mjs CLI_VERSION must match package.json (${pkg.version})`,
);
assert.ok(
  cliSource.includes(`export const DEFAULT_ORIGIN = "${EXPECTED_ORIGIN}";`),
  "cli/pozoo.mjs DEFAULT_ORIGIN must point to production API origin",
);

const iconBuf = await fs.readFile(path.join(ROOT, "assets", "pozoo-128.png"));
assert.deepEqual(
  [...iconBuf.subarray(0, 8)],
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  "assets/pozoo-128.png must be a valid PNG image",
);

const serverJson = JSON.parse(
  await fs.readFile(path.join(ROOT, "mcp-registry", "server.json"), "utf8"),
);
assert.equal(serverJson.name, "io.github.pozoo-org/pozoo-growth");
assert.equal(serverJson.remotes[0].url, EXPECTED_MCP_URL);
assert.equal(serverJson.remotes[0].type, "streamable-http");
assert.ok(
  serverJson.description.length > 0 && serverJson.description.length <= 100,
  "mcp-registry/server.json description must satisfy 2025-12-11 <=100 char limit",
);

const sourcingServerJson = JSON.parse(
  await fs.readFile(path.join(ROOT, "mcp-registry", "sourcing-server.json"), "utf8"),
);
assert.equal(sourcingServerJson.name, "io.github.pozoo-org/pozoo");
assert.equal(sourcingServerJson.remotes[0].url, EXPECTED_SOURCING_MCP_URL);
assert.equal(sourcingServerJson.remotes[0].type, "streamable-http");
assert.ok(
  sourcingServerJson.description.length > 0 && sourcingServerJson.description.length <= 100,
  "mcp-registry/sourcing-server.json description must satisfy 2025-12-11 <=100 char limit",
);

const sourcingSkillMd = await fs.readFile(
  path.join(ROOT, "skills", "pozoo-sourcing", "SKILL.md"),
  "utf8",
);
const sourcingFrontmatter = sourcingSkillMd.match(/^---\r?\n([\s\S]*?)\r?\n---/);
assert.ok(sourcingFrontmatter, "skills/pozoo-sourcing/SKILL.md must start with YAML frontmatter");
assert.match(sourcingFrontmatter[1], /^name: pozoo-sourcing$/m);
assert.ok(
  sourcingFrontmatter[1].includes(`version: "${pkg.version}"`),
  `skills/pozoo-sourcing/SKILL.md version must match package.json (${pkg.version})`,
);
assert.ok(sourcingSkillMd.includes(EXPECTED_SOURCING_MCP_URL));
assert.ok(sourcingSkillMd.includes("list_my_cases"));
assert.ok(sourcingSkillMd.includes("open_sourcing_case"));
assert.ok(sourcingSkillMd.includes("get_matched_suppliers"));
await fs.access(path.join(ROOT, "skills", "pozoo-sourcing", "agents", "openai.yaml"));

const skillMd = await fs.readFile(
  path.join(ROOT, "skills", "pozoo-growth", "SKILL.md"),
  "utf8",
);
const skillFrontmatter = skillMd.match(/^---\r?\n([\s\S]*?)\r?\n---/);
assert.ok(skillFrontmatter, "skills/pozoo-growth/SKILL.md must start with YAML frontmatter");
assert.match(skillFrontmatter[1], /^name: pozoo-growth$/m);
assert.match(skillFrontmatter[1], /^description: .+/m);
assert.ok(
  skillFrontmatter[1].includes(`version: "${pkg.version}"`),
  `skills/pozoo-growth/SKILL.md version must match package.json (${pkg.version})`,
);
assert.ok(skillMd.includes(EXPECTED_MCP_URL));
assert.ok(skillMd.includes("pozoo_account_status"));
assert.ok(skillMd.includes("pozoo_share_manage"));
assert.ok(skillMd.includes("pozoo_customs_discover"));
assert.ok(skillMd.includes("pozoo-cli auth login"));

const accioPlugin = JSON.parse(
  await fs.readFile(path.join(ROOT, "adapters", "accio", "plugin.json"), "utf8"),
);
assert.equal(accioPlugin.name, "pozoo-growth");
assert.equal(accioPlugin.icon, "pozoo.png");
assert.ok(accioPlugin.displayName && accioPlugin.description);

const accioClis = JSON.parse(
  await fs.readFile(path.join(ROOT, "adapters", "accio", "clis.json"), "utf8"),
);
assert.equal(accioClis.tools[0].id, "pozoo-cli");
assert.equal(accioClis.tools[0].source.commandName, "pozoo-cli");
assert.equal(accioClis.tools[0].source.type, "node-cli");
assert.equal(accioClis.tools[0].source.entry, "scripts/pozoo.mjs");
assert.equal(accioClis.tools[0].source.moduleFormat, "esm");

const accioDesc = (
  await fs.readFile(path.join(ROOT, "adapters", "accio", "description.md"), "utf8")
).trim();
assert.ok(accioDesc.length >= 40, "adapters/accio/description.md must not be empty");
await fs.access(path.join(ROOT, "adapters", "accio", "README.md"));

const claudeMcp = JSON.parse(
  await fs.readFile(path.join(ROOT, "adapters", "claude", "mcp.json"), "utf8"),
);
assert.equal(claudeMcp.mcpServers.pozoo.url, EXPECTED_MCP_URL);

const cursorMcp = JSON.parse(
  await fs.readFile(path.join(ROOT, "adapters", "cursor", "mcp.json"), "utf8"),
);
assert.equal(cursorMcp.mcpServers.pozoo.url, EXPECTED_MCP_URL);

const wb = JSON.parse(
  await fs.readFile(path.join(ROOT, "adapters", "workbuddy", "mcp-connector.json"), "utf8"),
);
assert.equal(wb.url, EXPECTED_MCP_URL);

const doubao = JSON.parse(
  await fs.readFile(path.join(ROOT, "adapters", "doubao", "workflow-prompts.json"), "utf8"),
);
assert.equal(doubao.mcpEndpoint, EXPECTED_MCP_URL);
assert.ok(doubao.workflows.length >= 3);

for (const readme of ["README.md", "README.en.md"]) {
  const md = await fs.readFile(path.join(ROOT, readme), "utf8");
  assert.ok(md.includes(EXPECTED_CHROME_STORE_URL), `${readme} must include Chrome Web Store URL`);
  assert.ok(md.includes(EXPECTED_RELEASES_URL), `${readme} must include GitHub Releases URL`);
  assert.ok(md.includes("Accio Work"), `${readme} must document Alibaba Accio Work package`);
  assert.ok(md.includes("sidePanel"), `${readme} must list current sidePanel Chrome permission`);
  assert.doesNotMatch(
    md,
    /`storage`/,
    `${readme} must not reference removed Chrome extension storage permission`,
  );
}

console.log(
  `[OK] pozoo-plugins v${pkg.version} validated: ${textChecked} text files scanned, ${jsonChecked} JSON manifests valid, 0 leaks.`,
);
