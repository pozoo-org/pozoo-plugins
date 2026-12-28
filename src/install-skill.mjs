import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PACKAGE_VERSION, POZOO_SERVER } from "./constants.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");

export function compareSemver(a, b) {
  const pa = String(a || "0.0.0").split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b || "0.0.0").split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

export async function readSkillFrontmatterVersion(skillDir) {
  try {
    const content = await fs.readFile(path.join(skillDir, "SKILL.md"), "utf8");
    const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fm) return null;
    const match = fm[1].match(/^\s*version:\s*"?([0-9]+\.[0-9]+\.[0-9]+)"?\s*$/m);
    return match ? match[1] : null;
  } catch {
    return null;
  }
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
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`;
  try {
    await fs.writeFile(tmpPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
}

async function copyDirAtomic(srcDir, destDir) {
  const parent = path.dirname(destDir);
  await fs.mkdir(parent, { recursive: true });
  const stageDir = await fs.mkdtemp(path.join(parent, ".pozoo-skill-stage-"));
  const backupDir = path.join(
    parent,
    `.pozoo-skill-backup-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  );
  let movedExistingToBackup = false;
  try {
    await fs.cp(srcDir, stageDir, { recursive: true });
    try {
      await fs.rename(destDir, backupDir);
      movedExistingToBackup = true;
    } catch (err) {
      if (!err || err.code !== "ENOENT") throw err;
    }
    await fs.rename(stageDir, destDir);
  } catch (err) {
    if (movedExistingToBackup) {
      await fs.rename(backupDir, destDir).catch(() => {});
    }
    await fs.rm(stageDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
  if (movedExistingToBackup) {
    await fs.rm(backupDir, { recursive: true, force: true }).catch(() => {});
  }
}

function getRecordedSkillEntry(manifest, skillName) {
  if (manifest.skills && typeof manifest.skills === "object" && manifest.skills[skillName]) {
    return manifest.skills[skillName];
  }
  if (manifest.skill && typeof manifest.skill === "object" && manifest.skill.name === skillName) {
    return manifest.skill;
  }
  return null;
}

/**
 * Installs a product-scoped Pozoo Skill (`pozoo-sourcing`, `pozoo-growth`, or `pozoo`)
 * into target AI clients with SHA-256 verification, per-skill semver downgrade guard,
 * and coexistence safety (never deletes sibling product skills).
 */
export async function installSkill({
  clients,
  home = homedir(),
  version = PACKAGE_VERSION,
  force = false,
  server = POZOO_SERVER,
}) {
  const manifest = await readManifest(home);
  const sourceFolder = server.skillSourceDir || server.skillName;
  const srcDir = path.join(REPO_ROOT, "skills", sourceFolder);
  await fs.access(path.join(srcDir, "SKILL.md"));
  const checksum = await computeDirectoryChecksum(srcDir);

  const prev = getRecordedSkillEntry(manifest, server.skillName);
  if (!force && prev && prev.version && compareSemver(version, prev.version) < 0) {
    return {
      skill: server.skillName,
      product: server.id || "all",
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
  let previousVersion = prev?.version || null;

  for (const client of clients) {
    const root = getSkillInstallRoot(client, home);
    const destDir = path.join(root, server.skillName);

    const diskVer = await readSkillFrontmatterVersion(destDir);
    if (diskVer && (!previousVersion || compareSemver(diskVer, previousVersion) < 0)) {
      previousVersion = diskVer;
    }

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

  const nextSkills =
    manifest.skills && typeof manifest.skills === "object" ? { ...manifest.skills } : {};
  if (manifest.skill && typeof manifest.skill === "object" && manifest.skill.name && !nextSkills[manifest.skill.name]) {
    nextSkills[manifest.skill.name] = manifest.skill;
  }

  const mergedTargetsMap = new Map(
    ((prev && Array.isArray(prev.targets) ? prev.targets : []) || []).map((t) => [t.client, t]),
  );
  for (const t of targets) {
    mergedTargetsMap.set(t.client, { client: t.client, path: t.path });
  }

  nextSkills[server.skillName] = {
    name: server.skillName,
    product: server.id || "all",
    version,
    checksum,
    targets: [...mergedTargetsMap.values()],
  };

  const nextManifest = {
    version,
    skills: nextSkills,
    updatedAt: new Date().toISOString(),
  };
  await writeManifest(home, nextManifest);

  const isUpgrade = Boolean(
    !allPresentAndMatching && previousVersion && compareSemver(version, previousVersion) > 0,
  );
  return {
    skill: server.skillName,
    product: server.id || "all",
    action: allPresentAndMatching ? "up_to_date" : isUpgrade ? "upgraded" : "installed",
    version,
    ...(isUpgrade ? { previousVersion } : {}),
    checksum,
    targets,
    legacyRemoved,
  };
}

export async function uninstallSkill({ clients, home = homedir(), server = POZOO_SERVER, servers = null }) {
  const manifest = await readManifest(home);
  const targetServers = Array.isArray(servers) && servers.length > 0 ? servers : [server];
  const primaryNames = new Set(targetServers.map((s) => s.skillName));
  const allSkillNames = [...new Set(targetServers.flatMap((s) => [s.skillName, ...(s.legacySkillNames || [])]))];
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
        if (primaryNames.has(name)) {
          targets.push({ client, skill: name, path: destDir, removed: false });
        }
      }
    }
  }

  let manifestChanged = false;
  if (manifest.skills && typeof manifest.skills === "object") {
    for (const name of allSkillNames) {
      const entry = manifest.skills[name];
      if (entry && Array.isArray(entry.targets)) {
        const remaining = entry.targets.filter((t) => !clients.includes(t.client));
        if (remaining.length === 0) {
          delete manifest.skills[name];
        } else {
          entry.targets = remaining;
        }
        manifestChanged = true;
      }
    }
  }
  if (manifest.skill && allSkillNames.includes(manifest.skill.name) && Array.isArray(manifest.skill.targets)) {
    const remaining = manifest.skill.targets.filter((t) => !clients.includes(t.client));
    if (remaining.length === 0) {
      delete manifest.skill;
    } else {
      manifest.skill.targets = remaining;
    }
    manifestChanged = true;
  }

  if (manifestChanged) {
    manifest.updatedAt = new Date().toISOString();
    await writeManifest(home, manifest);
  }

  return {
    skill: targetServers.length === 1 ? targetServers[0].skillName : [...primaryNames],
    targets,
  };
}

export async function inspectInstalledSkill({
  clients,
  home = homedir(),
  server = POZOO_SERVER,
  targetVersion = PACKAGE_VERSION,
}) {
  const manifest = await readManifest(home);
  const recorded = getRecordedSkillEntry(manifest, server.skillName);
  const clientStates = {};
  const diskVersions = [];

  for (const client of clients) {
    const root = getSkillInstallRoot(client, home);
    const destDir = path.join(root, server.skillName);
    let installed = false;
    let diskVersion = null;
    try {
      await fs.access(path.join(destDir, "SKILL.md"));
      installed = true;
      diskVersion = await readSkillFrontmatterVersion(destDir);
      if (diskVersion) diskVersions.push(diskVersion);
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

    const outdated = Boolean(installed && diskVersion && compareSemver(diskVersion, targetVersion) < 0);
    clientStates[client] = {
      installed,
      version: diskVersion,
      outdated,
      path: destDir,
      legacySkills: legacy,
    };
  }

  let lowestInstalled = null;
  for (const v of diskVersions) {
    if (!lowestInstalled || compareSemver(v, lowestInstalled) < 0) {
      lowestInstalled = v;
    }
  }
  const installedVersion = lowestInstalled || recorded?.version || null;
  const anyOutdated = Object.values(clientStates).some((c) => c.outdated);

  return {
    skill: server.skillName,
    product: server.id || "all",
    recordedVersion: recorded?.version || null,
    installedVersion,
    outdated: anyOutdated,
    clients: clientStates,
  };
}
