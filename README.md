# EnvStencil

EnvStencil compares the exact key set parsed from one environment file with an explicit JSON contract. It reports missing and unexpected key names in deterministic order without printing environment values.

The project is a zero-runtime-dependency Node.js command-line tool. It does not modify either input, populate `process.env`, expand variables, or send data over the network.

Chinese documentation: [README.zh-CN.md](README.zh-CN.md)

## Quick start

EnvStencil requires Node.js 22.21.0 or newer.

```sh
git clone https://github.com/7w0nder5/07-envstencil.git
cd 07-envstencil
npm ci --ignore-scripts
node ./src/cli.js --help
```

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

When installed from the repository, the same three invocation forms are available through the `envstencil` executable:

```text
envstencil check <env-file> --contract <contract.json>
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

Both inputs must be strict UTF-8 and must not start with a UTF-8 BOM. Reading can update file access times. These checks reduce accidental races but do not make EnvStencil a sandbox for a hostile concurrently changing file system.

## Output and exit codes

Every completed check writes one compact JSON object followed by LF. Object key order is fixed:

```json
{"missing":[],"unexpected":[]}
```

The arrays contain key names only and are sorted by raw UTF-8 bytes. Exit status is:

| Status | Meaning |
| ---: | --- |
| `0` | The key sets match, or `--help`/`--version` completed. |
| `1` | The check completed and the key sets differ. |
| `2` | Invocation, path, I/O, UTF-8, JSON, contract, or environment parsing failed. |

On status `2`, standard output is empty and standard error is one line in the form `envstencil: ...`. Diagnostics do not include environment values or raw upstream parser errors. They can include file paths.

## Security boundary

EnvStencil proves only that two parsed key sets match. It does not prove who created either file, whether values are safe or correct, or whether the contract is complete. Key names and file paths can themselves be sensitive; protect result logs and contracts accordingly.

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

- value, type, default, format, or strength validation;
- variable expansion or `process.env` loading;
- contract inference from source code, directory scans, or profiles;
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
