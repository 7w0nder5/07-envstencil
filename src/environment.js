import { parseEnv } from "node:util";
import { EnvStencilError } from "./errors.js";
import { assertValidKey, compareUtf8 } from "./keys.js";

export function parseEnvironmentKeys(source) {
  let keys;
  try {
    keys = Object.keys(parseEnv(source));
  } catch {
    throw new EnvStencilError(
      "INVALID_ENVIRONMENT_FILE",
      "environment file could not be parsed",
    );
  }

  for (const key of keys) {
    assertValidKey(key, "environment file");
  }
  keys.sort(compareUtf8);
  return keys;
}
