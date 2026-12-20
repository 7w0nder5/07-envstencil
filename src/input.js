import { constants, promises as fs } from "node:fs";
import path from "node:path";
import { TextDecoder } from "node:util";
import { EnvStencilError, ioFailure, quotedPath } from "./errors.js";

export const MAX_INPUT_BYTES = 1_048_576;
const READ_BUFFER_BYTES = 64 * 1024;

function sameSnapshot(left, right) {
  return left.isFile() === right.isFile()
    && left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs;
}

async function inspect(target, label) {
  try {
    return await fs.lstat(target, { bigint: true });
  } catch (cause) {
    throw ioFailure("inspect", label, target, cause);
  }
}

function assertRegularFile(stats, label, target) {
  if (stats.isSymbolicLink() || !stats.isFile()) {
    throw new EnvStencilError(
      "INVALID_INPUT_FILE",
      `${label} must be a regular file and not a symbolic link: ${quotedPath(target)}`,
    );
  }
}

function assertSize(stats, label) {
  if (stats.size > BigInt(MAX_INPUT_BYTES)) {
    throw new EnvStencilError(
      "INPUT_TOO_LARGE",
      `${label} exceeds ${MAX_INPUT_BYTES} bytes`,
    );
  }
}

function changed(label) {
  return new EnvStencilError("INPUT_CHANGED", `${label} changed while being read`);
}

export async function readInputFile(input, label) {
  const snapshot = await readInputSnapshot(input, label);
  await verifyInputSnapshot(snapshot);
  return snapshot.text;
}

export async function verifyInputSnapshot({ requested, label, initialStats }) {
  const finalStats = await inspect(requested, label);
  if (!sameSnapshot(initialStats, finalStats)) throw changed(label);
}

export async function readInputSnapshot(input, label) {
  const requested = path.resolve(input);
  const initialStats = await inspect(requested, label);
  assertRegularFile(initialStats, label, requested);
  assertSize(initialStats, label);

  let resolved;
  try {
    resolved = await fs.realpath(requested);
  } catch (cause) {
    throw ioFailure("resolve", label, requested, cause);
  }

  const resolvedStats = await inspect(resolved, label);
  assertRegularFile(resolvedStats, label, resolved);
  assertSize(resolvedStats, label);
  if (!sameSnapshot(initialStats, resolvedStats)) {
    throw changed(label);
  }

  const noFollow = Number.isInteger(constants.O_NOFOLLOW) ? constants.O_NOFOLLOW : 0;
  let handle;
  let bytes;
  try {
    handle = await fs.open(resolved, constants.O_RDONLY | noFollow);
  } catch (cause) {
    throw ioFailure("open", label, resolved, cause);
  }

  try {
    const openedStats = await handle.stat({ bigint: true });
    const pathStats = await inspect(resolved, label);
    assertRegularFile(openedStats, label, resolved);
    assertRegularFile(pathStats, label, resolved);
    assertSize(openedStats, label);
    assertSize(pathStats, label);
    if (
      !sameSnapshot(initialStats, openedStats)
      || !sameSnapshot(openedStats, pathStats)
    ) {
      throw changed(label);
    }

    const expectedSize = Number(openedStats.size);
    const buffer = Buffer.allocUnsafe(Math.min(MAX_INPUT_BYTES + 1, expectedSize + 1));
    let total = 0;
    while (total < buffer.length) {
      const capacity = Math.min(READ_BUFFER_BYTES, buffer.length - total);
      const { bytesRead } = await handle.read(buffer, total, capacity, total);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > MAX_INPUT_BYTES) {
        throw new EnvStencilError(
          "INPUT_TOO_LARGE",
          `${label} exceeds ${MAX_INPUT_BYTES} bytes`,
        );
      }
    }

    const finalHandleStats = await handle.stat({ bigint: true });
    const finalPathStats = await inspect(resolved, label);
    assertRegularFile(finalHandleStats, label, resolved);
    assertRegularFile(finalPathStats, label, resolved);
    if (
      !sameSnapshot(openedStats, finalHandleStats)
      || !sameSnapshot(openedStats, finalPathStats)
      || BigInt(total) !== openedStats.size
    ) {
      throw changed(label);
    }

    try {
      await handle.close();
      handle = null;
    } catch (cause) {
      throw ioFailure("close", label, resolved, cause);
    }
    bytes = buffer.subarray(0, total);
  } catch (cause) {
    if (cause instanceof EnvStencilError) throw cause;
    throw ioFailure("read", label, resolved, cause);
  } finally {
    if (handle) {
      try {
        await handle.close();
      } catch {
        // Preserve the primary read or validation failure.
      }
    }
  }

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    throw new EnvStencilError("INPUT_BOM", `${label} must not start with a UTF-8 BOM`);
  }

  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    return { requested, label, initialStats, text };
  } catch (cause) {
    throw new EnvStencilError(
      "INVALID_INPUT_UTF8",
      `${label} is not valid UTF-8`,
      { cause },
    );
  }
}
