import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const EXPECTED_MCP_URL = "https://api.pozhuai.com/mcp";
const EXPECTED_CHROME_STORE_URL =
  "https://chromewebstore.google.com/detail/gpdddpfmmmdjenkklknnldhfpncgpcjn";
const BANNED_PATTERN =
  /EnsembleData|CommonStack|Findymail|Serper|Apollo|pozoo\.cn|pz_live_[A-Za-z0-9]{12,}|AKID[A-Za-z0-9]{16,}/;

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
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

for (const file of files) {
  if (path.resolve(file) === path.resolve(SELF_PATH)) continue;
  const rel = path.relative(ROOT, file);
  const content = await fs.readFile(file, "utf8");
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

const serverJson = JSON.parse(
  await fs.readFile(path.join(ROOT, "mcp-registry", "server.json"), "utf8"),
);
assert.equal(serverJson.remotes[0].url, EXPECTED_MCP_URL);
assert.equal(serverJson.remotes[0].type, "streamable-http");

const skillMd = await fs.readFile(
  path.join(ROOT, "skills", "pozoo-growth", "SKILL.md"),
  "utf8",
);
assert.match(skillMd, /^---\r?\nname: pozoo-growth\r?\ndescription: .+/);
assert.ok(skillMd.includes(EXPECTED_MCP_URL));
assert.ok(skillMd.includes("pozoo_account_status"));
assert.ok(skillMd.includes("pozoo_share_manage"));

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
}

console.log(
  `[OK] pozoo-plugins validated: ${files.length} files scanned, ${jsonChecked} JSON manifests valid, 0 leaks.`,
);
