import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PACKAGE_VERSION, POZOO_SERVER } from "./constants.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");

function compareSemver(a, b) {
  const pa = String(a || "0.0.0").split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b || "0.0.0").split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

async function listFilesRecursive(dir, base = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(full, base)));
    } else if (entry.isFile()) {
      files.push(path.relative(base, full).replaceAll("\\", "/"));
    }
  }
  return files.sort();
}

export async function computeDirectoryChecksum(dir) {
  const files = await listFilesRecursive(dir);
  const hash = createHash("sha256");
  for (const rel of files) {
    hash.update(rel);
    hash.update("\0");
    hash.update(await fs.readFile(path.join(dir, rel)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

export function getSkillInstallRoot(client, home = homedir()) {
  if (client === "codex") return path.join(home, ".codex", "skills");
  if (client === "claude") return path.join(home, ".claude", "skills");
  if (client === "cursor") return path.join(home, ".cursor", "skills");
  throw new Error(`Unsupported skill target client: ${client}`);
}

export function getManifestPath(home = homedir()) {
  return path.join(home, ".pozoo", "manifest.json");
}

async function readManifest(home) {
  try {
    const raw = await fs.readFile(getManifestPath(home), "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeManifest(home, manifest) {
  const filePath = getManifestPath(home);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await fs.rename(tmpPath, filePath);
}

async function copyDirAtomic(srcDir, destDir) {
  const parent = path.dirname(destDir);
  await fs.mkdir(parent, { recursive: true });
  const stageDir = await fs.mkdtemp(path.join(parent, ".pozoo-skill-stage-"));
  try {
    await fs.cp(srcDir, stageDir, { recursive: true });
    await fs.rm(destDir, { recursive: true, force: true });
    await fs.rename(stageDir, destDir);
  } catch (err) {
    await fs.rm(stageDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
}

/**
 * Installs the single unified `pozoo` Skill into target AI clients with
 * SHA-256 verification, semver downgrade protection, and legacy skill cleanup.
 */
export async function installSkill({
  clients,
  home = homedir(),
  version = PACKAGE_VERSION,
  force = false,
  server = POZOO_SERVER,
}) {
  const manifest = await readManifest(home);
  const srcDir = path.join(REPO_ROOT, "skills", server.skillName);
  await fs.access(path.join(srcDir, "SKILL.md"));
  const checksum = await computeDirectoryChecksum(srcDir);

  const prev = manifest.skill && typeof manifest.skill === "object" ? manifest.skill : null;
  if (!force && prev && prev.version && compareSemver(version, prev.version) < 0) {
    return {
      skill: server.skillName,
      action: "skipped_downgrade",
      installedVersion: prev.version,
      requestedVersion: version,
      targets: prev.targets || [],
      legacyRemoved: [],
    };
  }

  const targets = [];
  const legacyRemoved = [];
  let allPresentAndMatching = true;

  for (const client of clients) {
    const root = getSkillInstallRoot(client, home);
    const destDir = path.join(root, server.skillName);

    // Clean up legacy split skill directories if present.
    for (const legacyName of server.legacySkillNames || []) {
      const legacyDir = path.join(root, legacyName);
      try {
        await fs.access(legacyDir);
        await fs.rm(legacyDir, { recursive: true, force: true });
        legacyRemoved.push({ client, skill: legacyName, path: legacyDir });
      } catch {
        // Not installed
      }
    }

    let existingChecksum = "";
    try {
      existingChecksum = await computeDirectoryChecksum(destDir);
    } catch {
      existingChecksum = "";
    }

    if (!force && existingChecksum === checksum) {
      targets.push({ client, path: destDir, status: "up_to_date" });
    } else {
      allPresentAndMatching = false;
      await copyDirAtomic(srcDir, destDir);
      targets.push({ client, path: destDir, status: "installed" });
    }
  }

  const nextManifest = {
    version,
    skill: {
      name: server.skillName,
      version,
      checksum,
      targets: targets.map((t) => ({ client: t.client, path: t.path })),
    },
    updatedAt: new Date().toISOString(),
  };
  await writeManifest(home, nextManifest);

  return {
    skill: server.skillName,
    action: allPresentAndMatching ? "up_to_date" : "installed",
    version,
    checksum,
    targets,
    legacyRemoved,
  };
}

export async function uninstallSkill({ clients, home = homedir(), server = POZOO_SERVER }) {
  const manifest = await readManifest(home);
  const allSkillNames = [server.skillName, ...(server.legacySkillNames || [])];
  const targets = [];

  for (const client of clients) {
    const root = getSkillInstallRoot(client, home);
    for (const name of allSkillNames) {
      const destDir = path.join(root, name);
      try {
        await fs.access(destDir);
        await fs.rm(destDir, { recursive: true, force: true });
        targets.push({ client, skill: name, path: destDir, removed: true });
      } catch {
        if (name === server.skillName) {
          targets.push({ client, skill: name, path: destDir, removed: false });
        }
      }
    }
  }

  if (manifest.skill && Array.isArray(manifest.skill.targets)) {
    const remaining = manifest.skill.targets.filter((t) => !clients.includes(t.client));
    if (remaining.length === 0) {
      delete manifest.skill;
    } else {
      manifest.skill.targets = remaining;
    }
    manifest.updatedAt = new Date().toISOString();
    await writeManifest(home, manifest);
  }

  return { skill: server.skillName, targets };
}

export async function inspectInstalledSkill({ clients, home = homedir(), server = POZOO_SERVER }) {
  const manifest = await readManifest(home);
  const clientStates = {};

  for (const client of clients) {
    const root = getSkillInstallRoot(client, home);
    const destDir = path.join(root, server.skillName);
    let installed = false;
    try {
      await fs.access(path.join(destDir, "SKILL.md"));
      installed = true;
    } catch {
      installed = false;
    }

    const legacy = [];
    for (const legacyName of server.legacySkillNames || []) {
      const legacyDir = path.join(root, legacyName);
      try {
        await fs.access(path.join(legacyDir, "SKILL.md"));
        legacy.push(legacyName);
      } catch {
        // Not installed
      }
    }

    clientStates[client] = { installed, path: destDir, legacySkills: legacy };
  }

  return {
    skill: server.skillName,
    recordedVersion: manifest.skill?.version || null,
    clients: clientStates,
  };
}
