#!/usr/bin/env node
/**
 * Unified `pozoo` CLI entry point (zero external dependencies, Node.js 20+ ESM).
 *
 * - Installer & multi-role Skill/MCP management:
 *     pozoo setup | prepare | status | uninstall | profiles
 * - Direct B2B Growth MCP CLI bridge (forwarded to cli/pozoo.mjs):
 *     pozoo doctor | auth | tools | tool | guide | export
 */
import { runCli } from "../cli/pozoo.mjs";
import { runUnifiedSetupCli } from "../src/setup-cli.mjs";

const BRIDGE_COMMANDS = new Set(["doctor", "auth", "tools", "tool", "guide", "export"]);

const argv = process.argv.slice(2);
const first = argv[0] || "";

if (BRIDGE_COMMANDS.has(first)) {
  const result = await runCli(argv, process.env);
  if (result.rawText !== undefined) {
    process.stdout.write(result.rawText);
  } else if (result.payload !== undefined) {
    process.stdout.write(`${JSON.stringify(result.payload, null, 2)}\n`);
  }
  process.exitCode = result.exitCode;
} else {
  const result = await runUnifiedSetupCli(argv);
  if (result.text) {
    process.stdout.write(`${result.text}\n`);
  }
  process.exitCode = result.exitCode;
}
