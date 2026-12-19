import { parseContract } from "./contract.js";
import { parseEnvironmentKeys } from "./environment.js";
import { readInputFile } from "./input.js";
import { compareUtf8 } from "./keys.js";

export function compareKeySets(expectedKeys, actualKeys) {
  const missing = [];
  const unexpected = [];
  let expectedIndex = 0;
  let actualIndex = 0;

  while (expectedIndex < expectedKeys.length && actualIndex < actualKeys.length) {
    const expected = expectedKeys[expectedIndex];
    const actual = actualKeys[actualIndex];
    if (expected === actual) {
      expectedIndex += 1;
      actualIndex += 1;
    } else if (compareUtf8(expected, actual) < 0) {
      missing.push(expected);
      expectedIndex += 1;
    } else {
      unexpected.push(actual);
      actualIndex += 1;
    }
  }

  // A contract near the file size limit can exceed the engine's argument limit.
  while (expectedIndex < expectedKeys.length) {
    missing.push(expectedKeys[expectedIndex++]);
  }
  while (actualIndex < actualKeys.length) {
    unexpected.push(actualKeys[actualIndex++]);
  }
  return { missing, unexpected };
}

export async function checkEnvironment(environmentInput, contractInput) {
  const [environmentResult, contractResult] = await Promise.allSettled([
    readInputFile(environmentInput, "environment file"),
    readInputFile(contractInput, "contract file"),
  ]);
  if (environmentResult.status === "rejected") throw environmentResult.reason;
  if (contractResult.status === "rejected") throw contractResult.reason;

  const expectedKeys = parseContract(contractResult.value);
  const actualKeys = parseEnvironmentKeys(environmentResult.value);
  return compareKeySets(expectedKeys, actualKeys);
}

export async function createEnvironmentContract(environmentInput) {
  const environment = await readInputFile(environmentInput, "environment file");
  return {
    schemaVersion: 1,
    keys: parseEnvironmentKeys(environment),
  };
}
