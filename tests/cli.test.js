import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { HELP_TEXT } from "../src/cli.js";
import {
  runCli,
  temporaryDirectory,
  writeContract,
} from "./helpers.js";

function assertStreams(result, status, stdout, stderr) {
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, status);
  assert.equal(result.stdout, stdout);
  assert.equal(result.stderr, stderr);
}

test("help is an exact standalone form", () => {
  assertStreams(runCli(["--help"]), 0, HELP_TEXT, "");
});

test("version is an exact standalone form", () => {
  assertStreams(runCli(["--version"]), 0, "0.1.0\n", "");
});

test("matching check emits the exact result and exits zero", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "values with spaces.env");
  const contract = await writeContract(directory, ["A", "B"]);
  await writeFile(environment, "B=secret two\nA=secret one\n", "utf8");

  assertStreams(
    runCli(["check", environment, "--contract", contract]),
    0,
    '{"missing":[],"unexpected":[]}\n',
    "",
  );
});

test("different check emits sorted keys and exits one", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "values.env");
  const contract = await writeContract(directory, ["A", "M", "Z"]);
  await writeFile(environment, "a=hidden\nZ=hidden\nB=hidden\n", "utf8");

  assertStreams(
    runCli(["check", environment, "--contract", contract]),
    1,
    '{"missing":["A","M"],"unexpected":["B","a"]}\n',
    "",
  );
});

test("all other invocation shapes fail with the exact diagnostic", () => {
  const expected = "envstencil: invalid invocation; run envstencil --help\n";
  for (const args of [
    [],
    ["help"],
    ["--help", "extra"],
    ["check"],
    ["check", "file.env", "--contract"],
    ["check", "file.env", "--policy", "contract.json"],
    ["check", "file.env", "--contract", "contract.json", "extra"],
  ]) {
    assertStreams(runCli(args), 2, "", expected);
  }
});

test("I/O failure uses the exact stream and exit-code contract", async (t) => {
  const directory = await temporaryDirectory(t);
  const missing = path.join(directory, "missing.env");
  const contract = await writeContract(directory, []);

  assertStreams(
    runCli(["check", missing, "--contract", contract]),
    2,
    "",
    `envstencil: unable to inspect environment file: ${JSON.stringify(path.resolve(missing))}\n`,
  );
});

test("invalid keys and differences never expose environment values", async (t) => {
  const directory = await temporaryDirectory(t);
  const invalid = path.join(directory, "invalid.env");
  const different = path.join(directory, "different.env");
  const contract = await writeContract(directory, ["EXPECTED"]);
  const firstSecret = "VALUE_MUST_NEVER_APPEAR_7E35";
  const secondSecret = "OTHER_VALUE_MUST_NEVER_APPEAR_91AF";
  await writeFile(invalid, `BAD-NAME=${firstSecret}\n`, "utf8");
  await writeFile(different, `UNEXPECTED=${secondSecret}\n`, "utf8");

  const rejected = runCli(["check", invalid, "--contract", contract]);
  assertStreams(
    rejected,
    2,
    "",
    "envstencil: environment file contains an invalid key name\n",
  );
  assert.equal(`${rejected.stdout}${rejected.stderr}`.includes(firstSecret), false);

  const differed = runCli(["check", different, "--contract", contract]);
  assertStreams(
    differed,
    1,
    '{"missing":["EXPECTED"],"unexpected":["UNEXPECTED"]}\n',
    "",
  );
  assert.equal(`${differed.stdout}${differed.stderr}`.includes(secondSecret), false);
});

test("BOM, directory, and malformed-contract errors keep stdout empty", async (t) => {
  const directory = await temporaryDirectory(t);
  const bom = path.join(directory, "bom.env");
  const contract = await writeContract(directory, []);
  const malformed = path.join(directory, "malformed.json");
  const empty = path.join(directory, "empty.env");
  const inputDirectory = path.join(directory, "input-directory");
  await writeFile(bom, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("A=x")]));
  await writeFile(malformed, '{"schemaVersion":1,"keys":[', "utf8");
  await writeFile(empty, "", "utf8");
  await mkdir(inputDirectory);

  assertStreams(
    runCli(["check", bom, "--contract", contract]),
    2,
    "",
    "envstencil: environment file must not start with a UTF-8 BOM\n",
  );
  const directoryResult = runCli(["check", inputDirectory, "--contract", contract]);
  assert.equal(directoryResult.status, 2);
  assert.equal(directoryResult.stdout, "");
  assert.match(directoryResult.stderr, /^envstencil: environment file must be a regular file and not a symbolic link:/);
  const malformedResult = runCli(["check", empty, "--contract", malformed]);
  assert.equal(malformedResult.status, 2);
  assert.equal(malformedResult.stdout, "");
  assert.match(malformedResult.stderr, /^envstencil: contract is not valid JSON at offset /);
});
