import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VERSION } from "../src/cli.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function javascriptFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name, "en"))) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await javascriptFiles(target));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(target);
    }
  }
  return files;
}

const packagePath = path.join(root, "package.json");
const packageData = JSON.parse(await fs.readFile(packagePath, "utf8"));
const expected = {
  name: "envstencil",
  version: "0.1.0",
  private: true,
  engine: ">=22.21.0",
  bin: "./src/cli.js",
};

if (
  packageData.name !== expected.name
  || packageData.version !== expected.version
  || packageData.private !== expected.private
  || packageData.engines?.node !== expected.engine
  || packageData.bin?.envstencil !== expected.bin
  || VERSION !== expected.version
) {
  throw new Error("package metadata does not match the EnvStencil contract");
}

const files = [
  ...await javascriptFiles(path.join(root, "src")),
  ...await javascriptFiles(path.join(root, "scripts")),
];

for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    process.stderr.write(result.stderr);
    process.exitCode = 1;
    break;
  }
}
