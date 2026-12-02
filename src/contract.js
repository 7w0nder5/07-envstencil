import { EnvStencilError } from "./errors.js";
import { parseStrictJson } from "./json.js";
import { assertValidKey, compareUtf8 } from "./keys.js";

const TOP_LEVEL_FIELDS = ["schemaVersion", "keys"];

function requireObject(node) {
  if (node?.type !== "object") {
    throw new EnvStencilError("INVALID_CONTRACT_SCHEMA", "contract must be an object");
  }
  return node;
}

function requireExactFields(node) {
  if (
    node.members.length !== TOP_LEVEL_FIELDS.length
    || TOP_LEVEL_FIELDS.some((field) => !node.byKey.has(field))
  ) {
    throw new EnvStencilError(
      "INVALID_CONTRACT_SCHEMA",
      "contract must contain exactly schemaVersion and keys",
    );
  }
}

function memberValue(node, key) {
  return node.byKey.get(key).value;
}

export function parseContract(source) {
  const root = requireObject(parseStrictJson(source));
  requireExactFields(root);

  const versionNode = memberValue(root, "schemaVersion");
  if (versionNode.type !== "number" || versionNode.raw !== "1") {
    throw new EnvStencilError(
      "INVALID_CONTRACT_SCHEMA",
      "contract schemaVersion must be the number 1",
    );
  }

  const keysNode = memberValue(root, "keys");
  if (keysNode.type !== "array") {
    throw new EnvStencilError("INVALID_CONTRACT_SCHEMA", "contract keys must be an array");
  }

  const keys = [];
  const seen = new Set();
  for (const node of keysNode.items) {
    if (node.type !== "string") {
      throw new EnvStencilError(
        "INVALID_CONTRACT_SCHEMA",
        "every contract key must be a string",
      );
    }
    assertValidKey(node.value, "contract");
    if (seen.has(node.value)) {
      throw new EnvStencilError("DUPLICATE_CONTRACT_KEY", "contract keys must be unique");
    }
    if (keys.length > 0 && compareUtf8(keys.at(-1), node.value) >= 0) {
      throw new EnvStencilError(
        "UNSORTED_CONTRACT_KEYS",
        "contract keys must be strictly increasing by UTF-8 bytes",
      );
    }
    seen.add(node.value);
    keys.push(node.value);
  }

  return keys;
}
