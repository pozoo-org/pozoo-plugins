#!/usr/bin/env node
/**
 * Official `pozoo` CLI installer, Skill manager & real-time sourcing watcher
 * (zero external dependencies, Node.js 20+ ESM).
 *
 * Usage:
 *   pozoo setup | prepare | status | watch | uninstall
 */
import { runPozooCli } from "../src/setup-cli.mjs";

const controller = new AbortController();
const onSignal = () => controller.abort();
process.on("SIGINT", onSignal);
process.on("SIGTERM", onSignal);

try {
  const result = await runPozooCli(process.argv.slice(2), {
    writeStdout: (line) => process.stdout.write(`${line}\n`),
    writeStderr: (line) => process.stderr.write(`${line}\n`),
    signal: controller.signal,
  });
  if (result.text) {
    process.stdout.write(`${result.text}\n`);
  }
  process.exitCode = result.exitCode;
} finally {
  process.off("SIGINT", onSignal);
  process.off("SIGTERM", onSignal);
}
