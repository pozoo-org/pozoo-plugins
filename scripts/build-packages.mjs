#!/usr/bin/env node
/**
 * Build zero-dependency offline plugin ZIP packages for:
 *  - Alibaba Accio Work (`dist/pozoo-accio-v<version>.zip`)
 *  - WorkBuddy (`dist/pozoo-workbuddy-v<version>.zip`)
 *  - Doubao Work (`dist/pozoo-doubaowork-v<version>.zip`)
 *
 * Pure Node.js 20+ (node:zlib + standard PKZIP 2.0 writer) — no Bun/Python/zip binary required.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Create a deterministic PKZIP 2.0 archive buffer with UTF-8 filenames.
 * @param {Array<{ name: string, data: Buffer | string }>} entries
 */
export function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  // Deterministic DOS timestamp: 2026-01-01 00:00:00
  const dosTime = 0x0000;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const entry of entries) {
    const cleanName = entry.name.replaceAll("\\", "/").replace(/^\/+/, "");
    const nameBuf = Buffer.from(cleanName, "utf8");
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8");
    const crc = crc32(rawBuf);
    const deflated = deflateRawSync(rawBuf, { level: 9 });
    const useDeflate = deflated.length < rawBuf.length;
    const bodyBuf = useDeflate ? deflated : rawBuf;
    const method = useDeflate ? 8 : 0;
    const flags = 0x0800; // UTF-8 filename encoding

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(flags, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(bodyBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, bodyBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE((3 << 8) | 20, 4); // Unix creator, PKZIP 2.0
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(flags, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(bodyBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    const unixMode = cleanName.endsWith(".mjs") ? 0o100755 : 0o100644;
    centralHeader.writeUInt32LE((unixMode << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + bodyBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

export async function buildAllPackages({ outputDir = path.join(ROOT, "dist") } = {}) {
  const pkg = JSON.parse(await fs.readFile(path.join(ROOT, "package.json"), "utf8"));
  const version = pkg.version;

  const cliSource = await fs.readFile(path.join(ROOT, "cli", "pozoo.mjs"), "utf8");
  const skillMd = await fs.readFile(path.join(ROOT, "skills", "pozoo-growth", "SKILL.md"), "utf8");
  const iconPng = await fs.readFile(path.join(ROOT, "assets", "pozoo-128.png"));

  const accioManifest = JSON.parse(
    await fs.readFile(path.join(ROOT, "adapters", "accio", "plugin.json"), "utf8"),
  );
  const accioDesc = (
    await fs.readFile(path.join(ROOT, "adapters", "accio", "description.md"), "utf8")
  ).trim();
  const accioClis = await fs.readFile(path.join(ROOT, "adapters", "accio", "clis.json"), "utf8");

  const fullAccioManifest = {
    ...accioManifest,
    version,
    longDescription: accioDesc,
  };

  await fs.mkdir(outputDir, { recursive: true });

  const specs = [
    {
      filename: `pozoo-accio-v${version}.zip`,
      entries: [
        { name: "plugin.json", data: JSON.stringify(fullAccioManifest, null, 2) + "\n" },
        { name: "clis/clis.json", data: accioClis },
        { name: "resources/pozoo.png", data: iconPng },
        { name: "skills/pozoo-growth/SKILL.md", data: skillMd },
        { name: "scripts/pozoo.mjs", data: cliSource },
      ],
    },
    {
      filename: `pozoo-workbuddy-v${version}.zip`,
      entries: [
        { name: "pozoo-growth/SKILL.md", data: skillMd },
        { name: "pozoo-growth/scripts/pozoo.mjs", data: cliSource },
      ],
    },
    {
      filename: `pozoo-doubaowork-v${version}.zip`,
      entries: [
        { name: "SKILL.md", data: skillMd },
        { name: "scripts/pozoo.mjs", data: cliSource },
      ],
    },
  ];

  const outputs = [];
  const checksumLines = [];

  for (const spec of specs) {
    const zipBuf = buildZipBuffer(spec.entries);
    const dest = path.join(outputDir, spec.filename);
    await fs.writeFile(dest, zipBuf);
    const sha256 = createHash("sha256").update(zipBuf).digest("hex");
    checksumLines.push(`${sha256}  ${spec.filename}`);
    outputs.push({ filename: spec.filename, path: dest, bytes: zipBuf.length, sha256 });
  }

  await fs.writeFile(path.join(outputDir, "checksums.sha256"), checksumLines.join("\n") + "\n", "utf8");
  return { version, outputDir, packages: outputs };
}

const isMain = process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);
if (isMain) {
  const result = await buildAllPackages();
  for (const item of result.packages) {
    console.log(`[OK] ${item.filename} (${item.bytes} bytes, sha256=${item.sha256.slice(0, 12)}…)`);
  }
}
