# Changelog

All notable changes to EnvStencil are recorded in this file.

## Unreleased

- Added `envstencil contract <env-file>` to produce a sorted, value-free contract from one explicitly selected environment file.

## 0.1.0 - 2026-12-02

- Added exact environment-key-set checks against an explicit JSON contract using stable Node.js `util.parseEnv` semantics.
- Added strict contract validation for schema version, key syntax, uniqueness, UTF-8 byte order, duplicate JSON members, and extra fields.
- Added bounded 1 MiB ordinary-file reads with symbolic-link rejection at the leaf, strict UTF-8 validation, BOM rejection, and file-change detection.
- Added deterministic value-free JSON results, fixed exit statuses, and sanitized one-line errors.
- Added release checks plus English and Chinese documentation for the security boundary and deliberately narrow scope.
