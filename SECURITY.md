# Security policy

## Supported release

Security fixes are applied to the current `0.1.x` release line.

## Reporting a vulnerability

Do not attach real environment files, contracts, logs, key names, paths, or values to a public issue. If GitHub offers private vulnerability reporting for this repository, use that channel. If it is unavailable, open a public issue containing no sensitive data and request a private contact channel.

Include the EnvStencil version, Node.js version, operating system, exact command shape with neutral paths, exit code, and the smallest synthetic reproduction that contains no real secrets or sensitive key names.

## Security boundary

- EnvStencil has no runtime dependencies, network calls, telemetry, file writes, repair operation, or `process.env` mutation.
- It compares the key set parsed from one explicitly named environment file with one explicitly named JSON contract. The `contract` command can copy a selected file's sorted key names into the contract shape, but it does not infer whether that set is complete.
- The environment and contract leaves must be ordinary files and not symbolic links. Symbolic links in parent path components are allowed to resolve.
- Each input is bounded to 1,048,576 raw bytes and must be strict UTF-8 without a UTF-8 BOM. Contract JSON rejects duplicate object member names, extra top-level fields, invalid keys, duplicate keys, and unsorted keys.
- File identity, type, size, modification time, and change time are checked around bounded reads. These checks detect ordinary changes but do not provide a sandbox against a hostile concurrently changing file system.
- Node.js `util.parseEnv` necessarily materializes environment values in process memory during parsing. EnvStencil extracts the key names and does not intentionally retain, print, persist, expand, or load values. JavaScript does not guarantee immediate memory zeroing, so do not use the tool in a process or on a host where transient memory exposure is outside your threat model.
- Completed results contain key names. I/O diagnostics can contain file paths. Both can disclose sensitive structure even though values and raw upstream parser errors are omitted.
- Reading inputs can update their file-system access times.

EnvStencil does not validate value presence, type, format, strength, or safety; encrypt or redact secrets; identify secret material; authenticate either input; or prove the origin of a file. Do not use it as the sole control for reviewing or protecting environment configuration.
