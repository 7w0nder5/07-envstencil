import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("demo proves key-set mismatch and the empty-value boundary", () => {
  const script = fileURLToPath(new URL("../scripts/demo.js", import.meta.url));
  const result = spawnSync(process.execPath, [script], { encoding: "utf8", windowsHide: true, timeout: 15000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(
    result.stdout,
    'changed keys  [1]  {"missing":["DATABASE_URL"],"unexpected":["DEPLOY_REGION"]}\n' +
      'empty value   [0]  {"missing":[],"unexpected":[]}\n'
  );
});
