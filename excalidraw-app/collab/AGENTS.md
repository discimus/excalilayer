# excalidraw-app/collab/AGENTS.md

## Scope

Real-time collaboration: room lifecycle, WebSocket protocol, encrypted scene sync, ephemeral updates (pointer/viewport), and file transfer.

## Read first

- `Collab.tsx` — orchestration, scene reconciliation, user/room state.
- `Portal.tsx` — socket connection and encrypted broadcast.
- `../data/index.ts` — share/room links, syncable elements, file uploads.
- `../app_constants.ts` — `WS_EVENTS`, `WS_SUBTYPES`, limits.
- `tests/collab.test.tsx` — mocked collaboration harness.

## Invariants

- Treat all scene data as end-to-end encrypted. `Portal` encrypts broadcast payloads with the room key; do not add plaintext messages containing scene or user content.
- The room key belongs in the URL fragment. Never send it in a query string, analytics event, log, or error report.
- Remote scene updates apply with `CaptureUpdateAction.NEVER`; they must not create local undo entries.
- Preserve the broadcast contract: event names, payload shape, volatile vs non-volatile delivery, and throttling. Both ends must change together.
- Deletions are tombstoned for a limited time; do not resurrect deleted elements during reconcile.
- Username/pointer presence is ephemeral and local; do not persist it as document state.

## Lifecycle

- Create/join/leave must handle socket errors, reconnects, and tab sync.
- File uploads are retried/throttled through the existing manager; respect size limits and `FILE_UPLOAD_MAX_BYTES`.
- Clean up sockets/listeners on unmount and when switching rooms.
- Do not follow users or show presence outside the configured room.

## Security/privacy

- Never log decrypted payloads, keys, or full scene contents.
- Keep origin/URL validation for share and iframe paths.
- Report security-relevant behavior changes in the PR description.

## Tests

- Add tests for protocol changes, deduplication, reconnect, and tombstone behavior.
- Mock Firebase/WebSocket layers; never require network access.

## Verify

```sh
yarn test:app --watch=false excalidraw-app/tests/collab.test.tsx
yarn test:typecheck
yarn test:code
```
