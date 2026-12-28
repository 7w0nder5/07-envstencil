import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const npmExecPath = process.env.npm_execpath;
assert.equal(typeof npmExecPath, "string", "run this check through npm");

function runNpm(args, cacheDirectory, expectedStatus = 0) {
  const result = spawnSync(process.execPath, [npmExecPath, ...args], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
    env: {
      ...process.env,
      npm_config_audit: "false",
      npm_config_cache: cacheDirectory,
      npm_config_fund: "false",
      npm_config_update_notifier: "false",
    },
  });
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  assert.equal(
    result.status,
    expectedStatus,
    `npm ${args[0]} exited ${result.status}, expected ${expectedStatus}: ${result.stderr}`,
  );
  return result;
}

const temporaryRoot = await mkdtemp(join(tmpdir(), "envstencil-package-smoke-"));
const cacheDirectory = join(temporaryRoot, "cache");
const installDirectory = join(temporaryRoot, "install with spaces");
const packDirectory = join(temporaryRoot, "pack");
const workDirectory = join(temporaryRoot, "工作 area");

try {
  await Promise.all([
    mkdir(cacheDirectory),
    mkdir(installDirectory),
    mkdir(packDirectory),
    mkdir(workDirectory),
  ]);

  const packed = runNpm([
    "pack",
    "--ignore-scripts",
    "--json",
    "--pack-destination",
    packDirectory,
  ], cacheDirectory);
  const artifacts = JSON.parse(packed.stdout);
  assert.equal(artifacts.length, 1);
  const artifact = artifacts[0];
  assert.equal(artifact.name, "envstencil");
  assert.equal(artifact.version, "0.1.0");
  assert.equal(artifact.filename, "envstencil-0.1.0.tgz");
  assert.equal(artifact.entryCount, 12);
  assert.deepEqual(
    artifact.files.map(({ path }) => path).sort(),
    [
      "LICENSE",
      "README.md",
      "README.zh-CN.md",
      "package.json",
      "src/cli.js",
      "src/contract.js",
      "src/core.js",
      "src/environment.js",
      "src/errors.js",
      "src/input.js",
      "src/json.js",
      "src/keys.js",
    ],
  );

  const tarball = resolve(packDirectory, artifact.filename);
  assert.equal(dirname(tarball), resolve(packDirectory));
  runNpm([
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--offline",
    "--prefix",
    installDirectory,
    tarball,
  ], cacheDirectory);

  const installedPackageDirectory = join(installDirectory, "node_modules", artifact.name);
  const installedPackage = JSON.parse(await readFile(
    join(installedPackageDirectory, "package.json"),
    "utf8",
  ));
  assert.equal(installedPackage.bin.envstencil, "./src/cli.js");
  const installedCli = resolve(
    installedPackageDirectory,
    installedPackage.bin.envstencil,
  );
  assert.equal((await lstat(installedCli)).isFile(), true);
  const launcher = join(
    installDirectory,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "envstencil.cmd" : "envstencil",
  );
  const launcherStats = await lstat(launcher);
  assert.equal(launcherStats.isFile() || launcherStats.isSymbolicLink(), true);

  const runEnvStencil = (args, expectedStatus = 0) => {
    const command = `"${[launcher, ...args]
      .map((value) => `"${value.replaceAll('"', '""')}"`)
      .join(" ")}"`;
    const executable = process.platform === "win32" ? process.env.ComSpec : launcher;
    assert.equal(typeof executable, "string");
    const executableArgs = process.platform === "win32"
      ? ["/d", "/s", "/c", command]
      : args;
    const result = spawnSync(executable, executableArgs, {
      cwd: workDirectory,
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
      windowsVerbatimArguments: process.platform === "win32",
    });
    if (result.error) throw result.error;
    assert.equal(result.signal, null);
    assert.equal(
      result.status,
      expectedStatus,
      `installed envstencil exited ${result.status}, expected ${expectedStatus}: ${result.stderr}`,
    );
    return result;
  };

  const help = runEnvStencil(["--help"]);
  assert.equal(
    help.stdout,
    `Usage:
  envstencil check <env-file> --contract <contract.json> [--require-nonempty]
  envstencil contract <env-file>
  envstencil --help
  envstencil --version
`,
  );
  assert.equal(help.stderr, "");

  const version = runEnvStencil(["--version"]);
  assert.equal(version.stdout, "0.1.0\n");
  assert.equal(version.stderr, "");

  const environment = join(workDirectory, "values 秘密.env");
  const contract = join(workDirectory, "key contract.json");
  const firstSecret = "PACKAGE_SECRET_MUST_NOT_APPEAR_2B61";
  const secondSecret = "PACKAGE_SECRET_MUST_NOT_APPEAR_71D4";
  await writeFile(environment, `BETA=${firstSecret}\nALPHA=${secondSecret}\n`, "utf8");
  await writeFile(
    contract,
    '{"schemaVersion":1,"keys":["ALPHA","BETA"]}\n',
    "utf8",
  );

  const generated = runEnvStencil(["contract", environment]);
  assert.equal(
    generated.stdout,
    '{"schemaVersion":1,"keys":["ALPHA","BETA"]}\n',
  );
  assert.equal(generated.stderr, "");
  assert.equal(`${generated.stdout}${generated.stderr}`.includes(firstSecret), false);
  assert.equal(`${generated.stdout}${generated.stderr}`.includes(secondSecret), false);

  const matched = runEnvStencil(["check", environment, "--contract", contract]);
  assert.equal(matched.stdout, '{"missing":[],"unexpected":[]}\n');
  assert.equal(matched.stderr, "");
  await writeFile(environment, "ALPHA=0\nBETA=\n", "utf8");
  const strict = runEnvStencil(["check", environment, "--contract", contract, "--require-nonempty"], 1);
  assert.equal(strict.stdout, '{"missing":[],"unexpected":[],"empty":["BETA"]}\n');
  assert.equal(strict.stderr, "");
  assert.equal(`${matched.stdout}${matched.stderr}`.includes(firstSecret), false);
  assert.equal(`${matched.stdout}${matched.stderr}`.includes(secondSecret), false);

  await writeFile(environment, `EXTRA=${firstSecret}\nALPHA=${secondSecret}\n`, "utf8");
  const differed = runEnvStencil(
    ["check", environment, "--contract", contract],
    1,
  );
  assert.equal(
    differed.stdout,
    '{"missing":["BETA"],"unexpected":["EXTRA"]}\n',
  );
  assert.equal(differed.stderr, "");
  assert.equal(`${differed.stdout}${differed.stderr}`.includes(firstSecret), false);
  assert.equal(`${differed.stdout}${differed.stderr}`.includes(secondSecret), false);

  console.log("Installed package smoke checks passed for envstencil 0.1.0.");
} finally {
  await rm(temporaryRoot, { recursive: true, force: true });
}
