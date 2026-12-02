import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const cliPath = path.join(root, "src", "cli.js");

export async function temporaryDirectory(t) {
  const directory = await mkdtemp(path.join(tmpdir(), "envstencil-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

export async function writeContract(directory, keys = [], name = "contract.json") {
  const target = path.join(directory, name);
  await writeFile(target, `${JSON.stringify({ schemaVersion: 1, keys })}\n`, "utf8");
  return target;
}

export function runCli(args, options = {}) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: options.cwd ?? root,
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
  });
}

export function hasErrorCode(code) {
  return (error) => error?.code === code;
}
