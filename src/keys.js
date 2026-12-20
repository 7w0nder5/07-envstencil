import { EnvStencilError } from "./errors.js";

export const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function compareUtf8(left, right) {
  // Valid environment keys are ASCII, whose code-unit and UTF-8 byte orders match.
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function assertValidKey(key, label) {
  if (!KEY_PATTERN.test(key)) {
    throw new EnvStencilError("INVALID_KEY", `${label} contains an invalid key name`);
  }
}
