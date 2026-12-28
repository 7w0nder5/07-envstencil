import { parseEnv } from "node:util";
import { EnvStencilError } from "./errors.js";
import { assertValidKey, compareUtf8 } from "./keys.js";

export function inspectEnvironment(source, requiredKeys) {
  let values;
  try {
    values = parseEnv(source);
  } catch {
    throw new EnvStencilError(
      "INVALID_ENVIRONMENT_FILE",
      "environment file could not be parsed",
    );
  }

  const keys = Object.keys(values);
  for (const key of keys) {
    assertValidKey(key, "environment file");
  }
  keys.sort(compareUtf8);
  if (!requiredKeys) return { keys };
  // Only disclose the names of required keys. Missing and unexpected keys
  // already have their own categories in the report.
  const empty = requiredKeys.filter((key) =>
    Object.hasOwn(values, key) && values[key].trim().length === 0);
  return { keys, empty };
}

export function parseEnvironmentKeys(source) {
  return inspectEnvironment(source).keys;
}
