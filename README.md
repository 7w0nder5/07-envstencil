# EnvStencil · Catch missing environment variables before deployment

Keep a list of required names in JSON. EnvStencil compares it with an environment file and prints the missing and unexpected names. Values stay out of the report and are never loaded into `process.env`.

[简体中文](README.zh-CN.md)

## Try a missing key

Run this with Node.js 22.21.0 or newer. The sample file defines only `NODE_ENV`, so the check exits with status 1.

```sh
node ./src/cli.js check ./examples/local.env --contract ./examples/env.contract.json
```

```json
{"missing":["DATABASE_URL"],"unexpected":[]}
```

## What does a passing file guarantee?

The sample omits `DATABASE_URL`. Add the key in a scratch copy and run again. A matching key set leaves the value and database connectivity unchecked.

[Example](examples/local.env) · [Contract](examples/env.contract.json) · [Parser](src/environment.js) · [Tests](tests/environment.test.js)

Run `npm run demo` from the source tree. The first temporary file omits `DATABASE_URL` and adds `DEPLOY_REGION`, so the check exits `1`. The second uses `DATABASE_URL=` and drops the extra key. It passes even though the URL is empty. The script checks both outputs and removes its temporary inputs. The test suite executes the same workflow and exact output, so this documented boundary cannot drift silently.

## Check your own configuration

For a deployment where a blank setting would break startup, append `--require-nonempty` to the check.

```sh
node ./src/cli.js check ./.env --contract ./env.contract.json --require-nonempty
```

For `DATABASE_URL=` and `NODE_ENV=production`, the contract below gives `{"missing":[],"unexpected":[],"empty":["DATABASE_URL"]}` and exit code 1. Only required names present in the file can appear in `empty`. The last parsed declaration wins. Quoted whitespace counts as blank, while `0` and `false` count as filled. Default checks keep the two-field result.

Create a contract such as `env.contract.json`:

```json
{
  "schemaVersion": 1,
  "keys": [
    "DATABASE_URL",
    "NODE_ENV"
  ]
}
```

Check one environment file:

```sh
node ./src/cli.js check ./.env --contract ./env.contract.json
```

To start a contract from an existing environment file, write the key-only output to a file and review it before using it in CI:

```sh
node ./src/cli.js contract ./.env.example > ./env.contract.json
```

This command parses only the selected file and writes sorted key names. It never writes environment values.

When installed from the repository, the same four invocation forms are available through the `envstencil` executable:

```text
envstencil check <env-file> --contract <contract.json> [--require-nonempty]
envstencil contract <env-file>
envstencil --help
envstencil --version
```

Arguments and options are positional and must appear exactly as shown.

## Contract format

The top-level object must contain exactly `schemaVersion` and `keys`; their input member order has no semantic effect. `schemaVersion` must use the exact JSON number token `1`. Numerically equivalent spellings such as `1.0` and `1e0` are rejected.

`keys` is an array of zero or more strings. Every string must match `^[A-Za-z_][A-Za-z0-9_]*$`, occur once, and be strictly increasing under raw UTF-8 byte comparison. EnvStencil rejects extra fields and duplicate JSON object member names at any depth. Contract JSON parsing has a maximum depth of 256.

## Parsing and file boundary

Environment syntax follows Node.js's stable [`util.parseEnv`](https://nodejs.org/download/release/v22.21.0/docs/api/util.html#utilparseenvcontent) implementation. Parsed environment keys must match the same key-name expression as contract keys. Repeated declarations follow `parseEnv` behavior: the last declaration becomes the parsed entry, and EnvStencil does not report the repetition separately.

`parseEnv` necessarily creates values briefly while parsing. EnvStencil retains only the resulting key names: it never prints or persists values, assigns them to `process.env`, or performs variable expansion.

The environment file and contract file must each be an ordinary leaf file, not a symbolic link. Symbolic links in parent path components may resolve normally. Each raw input may be at most 1,048,576 bytes; a larger file is rejected before parsing. Reads are bounded and the file type, size, device, inode, modification time, and change time are checked around the read. A change during the read is an error.

Both inputs must be strict UTF-8 and must not start with a UTF-8 BOM. The two reads run concurrently. Both original paths are checked again after the slower read finishes, before key comparison. When both reads fail, the environment-file diagnostic has fixed priority. Reading can update file access times. These checks reduce accidental races. Hostile concurrent filesystem changes remain outside EnvStencil's security boundary.

Generated contract JSON, including its final LF, is limited to the same 1,048,576-byte boundary. If it would be larger, `contract` exits with status `2` and leaves standard output empty, so every successful output remains readable by a later check.

## Output and exit codes

Every completed check writes one compact JSON object followed by LF. Object key order is fixed:

```json
{"missing":[],"unexpected":[]}
```

`contract` writes the same compact, LF-terminated form accepted by later checks:

```json
{"schemaVersion":1,"keys":["DATABASE_URL","NODE_ENV"]}
```

All arrays contain key names only and are sorted by raw UTF-8 bytes. Exit status is:

| Status | Meaning |
| ---: | --- |
| `0` | No differences or requested blank-value failures, or `contract`/`--help`/`--version` completed. |
| `1` | Key sets differ or the requested nonempty check found a blank required value. |
| `2` | Invocation, path, I/O, UTF-8, JSON, contract, or environment parsing failed. |

On status `2`, standard output is empty and standard error is one line in the form `envstencil: ...`. Diagnostics do not include environment values or raw upstream parser errors. They can include file paths.

## Security boundary

EnvStencil compares parsed key sets and optionally flags blank required values. It does not prove who created either file, whether values are safe or correct, or whether the contract is complete. A generated contract reflects only the selected environment file at read time and must be reviewed before use. Key names and file paths can themselves be sensitive. Protect result logs and contracts accordingly.

See [SECURITY.md](SECURITY.md) for vulnerability reporting guidance and the complete boundary.

## Related tools and deliberately narrow scope

EnvStencil uses Node.js [`util.parseEnv`](https://nodejs.org/download/release/v22.21.0/docs/api/util.html#utilparseenvcontent) as its environment parser and keeps its job narrower than these projects:

| Project | Scope documented by its official repository | EnvStencil's narrower scope |
| --- | --- | --- |
| [dotenv-linter](https://github.com/dotenv-linter/dotenv-linter) | Checks, fixes, and diffs `.env` files for lint problems. | Compares one parsed key set with one JSON contract and never fixes a file. |
| [dotenv-safe](https://github.com/rolodato/dotenv-safe) | Loads `.env`, reads required names from `.env.example`, and checks the resulting environment. | Does not load `process.env`; it compares only the selected file with an explicit JSON key list. |
| [dotenvx](https://github.com/dotenvx/dotenvx) | Loads environment configuration and supports encrypted `.env` values. | Does not load, encrypt, decrypt, run with, or otherwise manage values. |

EnvStencil is not a drop-in replacement for any of these tools.

## Non-goals

EnvStencil does not provide:

- type, default, format, or strength validation;
- variable expansion or `process.env` loading;
- contract inference from source code, directory scans, or profiles; generation reads one explicitly selected environment file;
- encryption, redaction, secret detection, or secret storage;
- duplicate environment declaration diagnostics;
- repair, file writes, or in-place updates;
- network access or standard-input file sources.

## Development

```sh
npm test
npm run test:coverage
npm run check
npm run test:package
npm pack --dry-run
```

The repository is licensed under the [MIT License](LICENSE). Release history is recorded in [CHANGELOG.md](CHANGELOG.md).


---

[Project index](https://github.com/7w0nder5)　·　[CI runs](https://github.com/7w0nder5/07-envstencil/actions)
