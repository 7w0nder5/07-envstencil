#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkEnvironment, createEnvironmentContract } from "./core.js";
import { EnvStencilError } from "./errors.js";
import { MAX_INPUT_BYTES } from "./input.js";

export const HELP_TEXT = `Usage:
  envstencil check <env-file> --contract <contract.json> [--require-nonempty]
  envstencil contract <env-file>
  envstencil --help
  envstencil --version
`;

export const VERSION = "0.1.0";

function invocationError() {
  return new EnvStencilError(
    "INVALID_INVOCATION",
    "invalid invocation; run envstencil --help",
  );
}

export function parseArguments(argv) {
  if (argv.length === 1 && argv[0] === "--help") {
    return { command: "help" };
  }
  if (argv.length === 1 && argv[0] === "--version") {
    return { command: "version" };
  }
  if (
    (argv.length === 4 || (argv.length === 5 && argv[4] === "--require-nonempty"))
    && argv[0] === "check"
    && argv[1].length > 0
    && argv[2] === "--contract"
    && argv[3].length > 0
  ) {
    return { command: "check", environment: argv[1], contract: argv[3], requireNonempty: argv.length === 5 };
  }
  if (
    argv.length === 2
    && argv[0] === "contract"
    && argv[1].length > 0
  ) {
    return { command: "contract", environment: argv[1] };
  }
  throw invocationError();
}

export async function run(argv, streams = process) {
  try {
    const parsed = parseArguments(argv);
    if (parsed.command === "help") {
      streams.stdout.write(HELP_TEXT);
      return 0;
    }
    if (parsed.command === "version") {
      streams.stdout.write(`${VERSION}\n`);
      return 0;
    }
    if (parsed.command === "contract") {
      const contract = await createEnvironmentContract(parsed.environment);
      const output = `${JSON.stringify(contract)}\n`;
      if (Buffer.byteLength(output) > MAX_INPUT_BYTES) {
        throw new EnvStencilError(
          "CONTRACT_OUTPUT_TOO_LARGE",
          `generated contract exceeds ${MAX_INPUT_BYTES} bytes`,
        );
      }
      streams.stdout.write(output);
      return 0;
    }

    const result = await checkEnvironment(parsed.environment, parsed.contract, {
      requireNonempty: parsed.requireNonempty,
    });
    streams.stdout.write(`${JSON.stringify(result)}\n`);
    return Object.values(result).some((keys) => keys.length > 0) ? 1 : 0;
  } catch (error) {
    const message = error instanceof EnvStencilError
      ? error.message
      : "unexpected failure";
    streams.stderr.write(`envstencil: ${message}\n`);
    return 2;
  }
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exitCode = await run(process.argv.slice(2));
}
