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

  missing.push(...expectedKeys.slice(expectedIndex));
  unexpected.push(...actualKeys.slice(actualIndex));
  return { missing, unexpected };
}

export async function checkEnvironment(environmentInput, contractInput) {
  let environmentSource;
  let contractSource;
  [environmentSource, contractSource] = await Promise.all([
    readInputFile(environmentInput, "environment file"),
    readInputFile(contractInput, "contract file"),
  ]);

  const expectedKeys = parseContract(contractSource);
  contractSource = undefined;
  const actualKeys = parseEnvironmentKeys(environmentSource);
  environmentSource = undefined;
  return compareKeySets(expectedKeys, actualKeys);
}
