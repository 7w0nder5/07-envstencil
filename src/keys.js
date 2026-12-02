import { EnvStencilError } from "./errors.js";

export const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function compareUtf8(left, right) {
  return Buffer.compare(Buffer.from(left, "utf8"), Buffer.from(right, "utf8"));
}

export function assertValidKey(key, label) {
  if (!KEY_PATTERN.test(key)) {
    throw new EnvStencilError("INVALID_KEY", `${label} contains an invalid key name`);
  }
}
