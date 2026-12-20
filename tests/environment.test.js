import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { parseEnv } from "node:util";
import { checkEnvironment, compareKeySets } from "../src/core.js";
import { parseEnvironmentKeys } from "../src/environment.js";
import { compareUtf8 } from "../src/keys.js";
import { hasErrorCode, temporaryDirectory, writeContract } from "./helpers.js";

test("environment parsing follows Node comments, export, quotes, and multiline rules", () => {
  const source = `# ignored
export ALPHA = one
HASH = "value # retained"
MULTILINE = 'first
second'
ZED = unquoted # trailing comment
`;
  assert.deepEqual(
    parseEnvironmentKeys(source),
    ["ALPHA", "HASH", "MULTILINE", "ZED"],
  );
});

test("duplicate declarations use Node last-wins semantics and one effective key", () => {
  const source = "SAME=first-value\nSAME=last-value\nOTHER=value\n";
  assert.equal(parseEnv(source).SAME, "last-value");
  assert.deepEqual(
    parseEnvironmentKeys(source),
    ["OTHER", "SAME"],
  );
});

test("actual environment keys must match the exact key grammar", () => {
  for (const source of [
    "BAD-NAME=value\n",
    "1BAD=value\n",
    "BAD.NAME=value\n",
  ]) {
    assert.throws(() => parseEnvironmentKeys(source), hasErrorCode("INVALID_KEY"));
  }
});

test("key comparison emits byte-sorted missing and unexpected arrays", () => {
  assert.deepEqual(
    compareKeySets(["A", "M", "Z"], ["B", "Z", "a"]),
    { missing: ["A", "M"], unexpected: ["B", "a"] },
  );
  assert.deepEqual(compareKeySets([], []), { missing: [], unexpected: [] });
});

test("validated key ordering does not allocate UTF-8 buffers per comparison", () => {
  const originalFrom = Buffer.from;
  Buffer.from = () => assert.fail("valid ASCII keys do not need encoding");
  try {
    assert.equal(compareUtf8("A9", "A_"), -1);
    assert.equal(compareUtf8("Z", "_"), -1);
    assert.equal(compareUtf8("same", "same"), 0);
  } finally {
    Buffer.from = originalFrom;
  }
});

test("a full unmatched tail can contain 130,000 keys within the input limit", () => {
  const keys = Array.from({ length: 130_000 }, (_, i) =>
    "K" + i.toString(36).padStart(4, "0"));
  assert.ok(Buffer.byteLength(JSON.stringify({ schemaVersion: 1, keys })) < 1024 * 1024);
  assert.deepEqual(compareKeySets(keys, []), { missing: keys, unexpected: [] });
  assert.deepEqual(compareKeySets([], keys), { missing: [], unexpected: keys });
});

test("complete check does not alter either input", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "values.env");
  const contract = await writeContract(directory, ["A", "B"]);
  await writeFile(environment, "A=first secret\nB=second secret\n", "utf8");
  const before = await Promise.all([readFile(environment), readFile(contract)]);

  assert.deepEqual(await checkEnvironment(environment, contract), {
    missing: [],
    unexpected: [],
  });

  const after = await Promise.all([readFile(environment), readFile(contract)]);
  assert.deepEqual(after, before);
});
