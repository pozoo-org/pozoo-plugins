#!/usr/bin/env node
/**
 * Official `pozoo` CLI installer & Skill manager (zero external dependencies, Node.js 20+ ESM).
 *
 * Usage:
 *   pozoo setup | prepare | status | uninstall
 */
import { runPozooCli } from "../src/setup-cli.mjs";

const result = await runPozooCli(process.argv.slice(2));
if (result.text) {
  process.stdout.write(`${result.text}\n`);
}
process.exitCode = result.exitCode;
