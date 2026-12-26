import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PACKAGE_VERSION } from "./constants.mjs";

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
    return parsed && typeof parsed === "object" ? parsed : { skills: {} };
  } catch {
    return { skills: {} };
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
 * Installs selected profile Skills into target AI clients with SHA-256 & semver
 * downgrade protection.
 */
export async function installSkills({
  profiles,
  clients,
  home = homedir(),
  version = PACKAGE_VERSION,
  force = false,
}) {
  const manifest = await readManifest(home);
  if (!manifest.skills || typeof manifest.skills !== "object") {
    manifest.skills = {};
  }

  const results = [];

  for (const profile of profiles) {
    const srcDir = path.join(REPO_ROOT, "skills", profile.skillName);
    await fs.access(path.join(srcDir, "SKILL.md"));
    const checksum = await computeDirectoryChecksum(srcDir);
    const prev = manifest.skills[profile.skillName];

    if (!force && prev && prev.version && compareSemver(version, prev.version) < 0) {
      results.push({
        skill: profile.skillName,
        profile: profile.id,
        action: "skipped_downgrade",
        installedVersion: prev.version,
        requestedVersion: version,
        targets: prev.targets || [],
      });
      continue;
    }

    const targets = [];
    let allPresentAndMatching = true;

    for (const client of clients) {
      const destDir = path.join(getSkillInstallRoot(client, home), profile.skillName);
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

    manifest.skills[profile.skillName] = {
      profile: profile.id,
      version,
      checksum,
      targets: targets.map((t) => ({ client: t.client, path: t.path })),
      updatedAt: new Date().toISOString(),
    };

    results.push({
      skill: profile.skillName,
      profile: profile.id,
      action: allPresentAndMatching ? "up_to_date" : "installed",
      version,
      checksum,
      targets,
    });
  }

  manifest.version = version;
  manifest.updatedAt = new Date().toISOString();
  await writeManifest(home, manifest);

  return results;
}

export async function uninstallSkills({ profiles, clients, home = homedir() }) {
  const manifest = await readManifest(home);
  const removed = [];

  for (const profile of profiles) {
    const paths = [];
    for (const client of clients) {
      const destDir = path.join(getSkillInstallRoot(client, home), profile.skillName);
      try {
        await fs.access(destDir);
        await fs.rm(destDir, { recursive: true, force: true });
        paths.push({ client, path: destDir, removed: true });
      } catch {
        paths.push({ client, path: destDir, removed: false });
      }
    }
    if (manifest.skills && manifest.skills[profile.skillName]) {
      const remaining = (manifest.skills[profile.skillName].targets || []).filter(
        (t) => !clients.includes(t.client),
      );
      if (remaining.length === 0) {
        delete manifest.skills[profile.skillName];
      } else {
        manifest.skills[profile.skillName].targets = remaining;
      }
    }
    removed.push({ skill: profile.skillName, profile: profile.id, targets: paths });
  }

  manifest.updatedAt = new Date().toISOString();
  await writeManifest(home, manifest);
  return removed;
}

export async function inspectInstalledSkills({ profiles, clients, home = homedir() }) {
  const manifest = await readManifest(home);
  const items = [];
  for (const profile of profiles) {
    const clientStates = {};
    for (const client of clients) {
      const destDir = path.join(getSkillInstallRoot(client, home), profile.skillName);
      try {
        await fs.access(path.join(destDir, "SKILL.md"));
        clientStates[client] = { installed: true, path: destDir };
      } catch {
        clientStates[client] = { installed: false, path: destDir };
      }
    }
    items.push({
      profile: profile.id,
      skill: profile.skillName,
      recordedVersion: manifest.skills?.[profile.skillName]?.version || null,
      clients: clientStates,
    });
  }
  return items;
}
