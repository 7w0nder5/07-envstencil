import assert from "node:assert/strict";
import test from "node:test";
import { parseContract } from "../src/contract.js";
import { parseStrictJson } from "../src/json.js";
import { hasErrorCode } from "./helpers.js";

test("contract accepts exactly the two fields in either object-member order", () => {
  assert.deepEqual(
    parseContract('{"keys":["A","A1","B_2","_C","a"],"schemaVersion":1}'),
    ["A", "A1", "B_2", "_C", "a"],
  );
  assert.deepEqual(parseContract('{"schemaVersion":1,"keys":[]}'), []);
});

test("strict JSON rejects duplicate object members at every depth", () => {
  assert.throws(
    () => parseContract('{"schemaVersion":1,"schemaVersion":1,"keys":[]}'),
    hasErrorCode("DUPLICATE_CONTRACT_MEMBER"),
  );
  assert.throws(
    () => parseStrictJson('{"outer":{"name":1,"name":2}}'),
    hasErrorCode("DUPLICATE_CONTRACT_MEMBER"),
  );
});

test("schemaVersion accepts only the original JSON number token 1", () => {
  for (const token of ["1.0", "1e0", "1E+0", "-1", '"1"', "true", "null"]) {
    assert.throws(
      () => parseContract(`{"schemaVersion":${token},"keys":[]}`),
      hasErrorCode("INVALID_CONTRACT_SCHEMA"),
      token,
    );
  }
});

test("contract rejects missing, additional, and wrongly typed fields", () => {
  for (const source of [
    '{"schemaVersion":1}',
    '{"keys":[]}',
    '{"schemaVersion":1,"keys":[],"extra":false}',
    '[]',
    '{"schemaVersion":1,"keys":{}}',
    '{"schemaVersion":1,"keys":[1]}',
  ]) {
    assert.throws(() => parseContract(source), hasErrorCode("INVALID_CONTRACT_SCHEMA"));
  }
});

test("contract keys must match the exact key grammar", () => {
  for (const key of ["", "1A", "A-B", "A.B", "A B", "é", "A/B"]) {
    assert.throws(
      () => parseContract(JSON.stringify({ schemaVersion: 1, keys: [key] })),
      hasErrorCode("INVALID_KEY"),
      key,
    );
  }
});

test("contract keys must be unique and strictly UTF-8-byte sorted", () => {
  assert.throws(
    () => parseContract('{"schemaVersion":1,"keys":["A","A"]}'),
    hasErrorCode("DUPLICATE_CONTRACT_KEY"),
  );
  for (const keys of [["B", "A"], ["a", "A"], ["_A", "Z"]]) {
    assert.throws(
      () => parseContract(JSON.stringify({ schemaVersion: 1, keys })),
      hasErrorCode("UNSORTED_CONTRACT_KEYS"),
    );
  }
});

test("malformed and excessively nested JSON fail deterministically", () => {
  assert.throws(
    () => parseContract('{"schemaVersion":1,"keys":['),
    hasErrorCode("INVALID_CONTRACT_JSON"),
  );
  const nested = `${"[".repeat(258)}0${"]".repeat(258)}`;
  assert.throws(() => parseStrictJson(nested), hasErrorCode("CONTRACT_MAX_DEPTH"));
});
