import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { checkEnvironment } from "../src/core.js";
import { MAX_INPUT_BYTES, readInputFile } from "../src/input.js";
import { hasErrorCode, temporaryDirectory, writeContract } from "./helpers.js";

test("both inputs accept exactly 1,048,576 bytes", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "maximum.env");
  const contract = path.join(directory, "maximum.json");
  const minimalContract = '{"schemaVersion":1,"keys":[]}';

  await fs.writeFile(environment, Buffer.alloc(MAX_INPUT_BYTES, 0x20));
  await fs.writeFile(
    contract,
    minimalContract + " ".repeat(MAX_INPUT_BYTES - Buffer.byteLength(minimalContract)),
    "utf8",
  );

  assert.deepEqual(await checkEnvironment(environment, contract), {
    missing: [],
    unexpected: [],
  });
});

test("both inputs reject 1,048,577 bytes before parsing", async (t) => {
  const directory = await temporaryDirectory(t);
  const smallEnvironment = path.join(directory, "small.env");
  const largeEnvironment = path.join(directory, "large.env");
  const smallContract = await writeContract(directory, []);
  const largeContract = path.join(directory, "large.json");
  await fs.writeFile(smallEnvironment, "", "utf8");
  await fs.writeFile(largeEnvironment, Buffer.alloc(MAX_INPUT_BYTES + 1, 0x20));
  await fs.writeFile(largeContract, Buffer.alloc(MAX_INPUT_BYTES + 1, 0x20));

  await assert.rejects(
    checkEnvironment(largeEnvironment, smallContract),
    hasErrorCode("INPUT_TOO_LARGE"),
  );
  await assert.rejects(
    checkEnvironment(smallEnvironment, largeContract),
    hasErrorCode("INPUT_TOO_LARGE"),
  );
});

test("both inputs reject a UTF-8 BOM", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "bom.env");
  const plainEnvironment = path.join(directory, "plain.env");
  const contract = await writeContract(directory, []);
  const bomContract = path.join(directory, "bom.json");
  await fs.writeFile(environment, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("A=x") ]));
  await fs.writeFile(plainEnvironment, "", "utf8");
  await fs.writeFile(
    bomContract,
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('{"schemaVersion":1,"keys":[]}')]),
  );

  await assert.rejects(
    checkEnvironment(environment, contract),
    hasErrorCode("INPUT_BOM"),
  );
  await assert.rejects(
    checkEnvironment(plainEnvironment, bomContract),
    hasErrorCode("INPUT_BOM"),
  );
});

test("both inputs reject invalid UTF-8", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "invalid.env");
  const plainEnvironment = path.join(directory, "plain.env");
  const contract = await writeContract(directory, []);
  const invalidContract = path.join(directory, "invalid.json");
  await fs.writeFile(environment, Buffer.from([0xc3, 0x28]));
  await fs.writeFile(plainEnvironment, "", "utf8");
  await fs.writeFile(invalidContract, Buffer.from([0xc3, 0x28]));

  await assert.rejects(
    checkEnvironment(environment, contract),
    hasErrorCode("INVALID_INPUT_UTF8"),
  );
  await assert.rejects(
    checkEnvironment(plainEnvironment, invalidContract),
    hasErrorCode("INVALID_INPUT_UTF8"),
  );
});

test("directories are rejected as non-regular inputs", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "values.env");
  const contract = await writeContract(directory, []);
  await fs.writeFile(environment, "", "utf8");

  await assert.rejects(
    checkEnvironment(directory, contract),
    hasErrorCode("INVALID_INPUT_FILE"),
  );
  await assert.rejects(
    checkEnvironment(environment, directory),
    hasErrorCode("INVALID_INPUT_FILE"),
  );
});

test("simultaneous input failures use deterministic environment-first priority", async (t) => {
  const environmentDirectory = await temporaryDirectory(t);
  const contractDirectory = await temporaryDirectory(t);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    await assert.rejects(
      checkEnvironment(environmentDirectory, contractDirectory),
      (error) => error.code === "INVALID_INPUT_FILE"
        && error.message.startsWith("environment file must be a regular file"),
    );
  }
});

test("symbolic-link parent directories are resolved while leaf files remain ordinary", async (t) => {
  const directory = await temporaryDirectory(t);
  const realParent = path.join(directory, "real-parent");
  const linkedParent = path.join(directory, "linked-parent");
  await fs.mkdir(realParent);
  await fs.writeFile(path.join(realParent, "values.env"), "A=value\n", "utf8");
  await writeContract(realParent, ["A"]);
  try {
    await fs.symlink(
      realParent,
      linkedParent,
      process.platform === "win32" ? "junction" : "dir",
    );
  } catch (error) {
    if (process.platform === "win32" && error?.code === "EPERM") {
      t.skip("directory links require an unavailable Windows privilege");
      return;
    }
    throw error;
  }

  assert.deepEqual(
    await checkEnvironment(
      path.join(linkedParent, "values.env"),
      path.join(linkedParent, "contract.json"),
    ),
    { missing: [], unexpected: [] },
  );
});

test("symbolic-link inputs are rejected without being followed", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "values.env");
  const contract = await writeContract(directory, []);
  const environmentLink = path.join(directory, "values-link.env");
  const contractLink = path.join(directory, "contract-link.json");
  await fs.writeFile(environment, "", "utf8");
  try {
    await fs.symlink(environment, environmentLink, "file");
    await fs.symlink(contract, contractLink, "file");
  } catch (error) {
    if (process.platform === "win32" && error?.code === "EPERM") {
      t.skip("file symbolic links require an unavailable Windows privilege");
      return;
    }
    throw error;
  }

  await assert.rejects(
    checkEnvironment(environmentLink, contract),
    hasErrorCode("INVALID_INPUT_FILE"),
  );
  await assert.rejects(
    checkEnvironment(environment, contractLink),
    hasErrorCode("INVALID_INPUT_FILE"),
  );
});

test("reader requests bounded chunks", async (t) => {
  const directory = await temporaryDirectory(t);
  const input = path.join(directory, "bounded.env");
  await fs.writeFile(input, " ".repeat(200_000), "utf8");
  const originalOpen = fs.open.bind(fs);
  let largestRequest = 0;
  const readBuffers = new Set();

  t.mock.method(fs, "open", async (...args) => {
    const handle = await originalOpen(...args);
    const originalRead = handle.read.bind(handle);
    return new Proxy(handle, {
      get(target, property) {
        if (property === "read") {
          return async (...readArgs) => {
            largestRequest = Math.max(largestRequest, readArgs[2]);
            readBuffers.add(readArgs[0]);
            return originalRead(...readArgs);
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });

  assert.equal((await readInputFile(input, "environment file")).length, 200_000);
  assert.equal(largestRequest <= 64 * 1024, true);
  assert.equal(largestRequest > 0, true);
  assert.equal(readBuffers.size, 1);
});

test("the first file cannot go stale while the other input is still being read", async (t) => {
  const directory = await temporaryDirectory(t);
  const environment = path.join(directory, "values.env");
  await fs.writeFile(environment, "A=original\n");
  const contract = await writeContract(directory, ["A"]);
  const resolvedEnvironment = await fs.realpath(environment);
  const open = fs.open.bind(fs);
  const closed = Promise.withResolvers();
  t.mock.method(fs, "open", async (file, ...args) => {
    const handle = await open(file, ...args);
    const close = handle.close.bind(handle);
    if (file === resolvedEnvironment) {
      handle.close = async () => {
        await close();
        closed.resolve();
      };
    } else {
      handle.close = async () => {
        await close();
        await closed.promise;
        await fs.appendFile(environment, "B=changed\n");
      };
    }
    return handle;
  });
  await assert.rejects(checkEnvironment(environment, contract), hasErrorCode("INPUT_CHANGED"));
});

test("reader rejects a file that changes during the read", async (t) => {
  const directory = await temporaryDirectory(t);
  const input = path.join(directory, "changing.env");
  await fs.writeFile(input, "A=value\n", "utf8");
  const originalOpen = fs.open.bind(fs);
  let changed = false;

  t.mock.method(fs, "open", async (...args) => {
    const handle = await originalOpen(...args);
    const originalRead = handle.read.bind(handle);
    return new Proxy(handle, {
      get(target, property) {
        if (property === "read") {
          return async (...readArgs) => {
            const result = await originalRead(...readArgs);
            if (!changed) {
              changed = true;
              const mutation = await originalOpen(input, "a");
              try {
                await mutation.write("B=value\n");
              } finally {
                await mutation.close();
              }
            }
            return result;
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });

  await assert.rejects(
    readInputFile(input, "environment file"),
    hasErrorCode("INPUT_CHANGED"),
  );
});
