# packages/excalidraw/data/AGENTS.md

## Scope

Scene import/export, restore/normalization, reconciliation, encryption, filesystem access, and library persistence. This is compatibility-sensitive code: changes can corrupt saved documents or break collaboration.

## Read first

- `restore.ts` — normalizes untrusted/legacy data and repairs references.
- `json.ts` — `serializeAsJSON` and appState cleaning for export/database.
- `reconcile.ts` — merge rules for remote elements.
- `encryption.ts`, `encode.ts`, `filesystem.ts` — crypto/encoding/file I/O.
- `library.ts` — library persistence and migration.

## Invariants

- New element/appState fields need a default in creation, a normalization rule in restore, and a decision about server/export persistence.
- Preserve legacy data: unknown or missing fields must degrade safely, not crash or drop the whole document.
- `cleanAppStateForExport` vs `clearAppStateForDatabase` are different contracts. Do not swap them.
- Reconciliation must keep the highest version, preserve deletions, and avoid resurrecting deleted elements.
- Never log encryption keys, raw scene contents, or file contents.
- Keep the format backward-compatible; add migrations instead of rewriting old payloads in place.
- Treat files as binary and revoke object URLs when done.

## Security and privacy

- Encryption is end-to-end for collab/share paths; do not add plaintext fallbacks.
- Validate external URLs and file types using existing helpers.
- Do not write secrets or user content to analytics/Sentry.

## Tests

- Add round-trip tests for serialize -> restore.
- Add migration/normalization tests for each new field or legacy case.
- Add reconcile tests for version conflicts and deletions.

## Verify

```sh
yarn test:app --watch=false packages/excalidraw/tests/data/<file>
yarn test:typecheck
yarn test:code
```
