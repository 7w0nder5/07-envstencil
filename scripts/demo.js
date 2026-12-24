// Compare two synthetic inputs against the versioned contract. Never use a
// deployment file or print the values read by the child.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));
const contract = fileURLToPath(new URL("../examples/env.contract.json", import.meta.url));
const directory = await mkdtemp(join(tmpdir(), "envstencil-demo-"));
const input = join(directory, "sample.env");

async function check(label, content, status, expected) {
  await writeFile(input, content, { flag: "wx" });
  try {
    const result = spawnSync(process.execPath, [cli, "check", input, "--contract", contract], {
      encoding: "utf8", windowsHide: true, timeout: 15000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stderr);
    assert.equal(result.stderr, "");
    assert.equal(result.stdout, JSON.stringify(expected) + "\n");
    process.stdout.write(label + "  [" + status + "]  " + result.stdout);
  } finally {
    await unlink(input);
  }
}

try {
  await check("changed keys", "NODE_ENV=development\nDEPLOY_REGION=local\n", 1,
    { missing: ["DATABASE_URL"], unexpected: ["DEPLOY_REGION"] });
  await check("empty value ", "NODE_ENV=development\nDATABASE_URL=\n", 0,
    { missing: [], unexpected: [] });
} finally {
  await rmdir(directory);
}
