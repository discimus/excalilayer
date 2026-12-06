# firebase-project/AGENTS.md

## Scope

Firebase configuration and security rules for the app's persistence, collaboration, and share-link storage.

## Read first

- `firebase.json` — rule/index entry points.
- `firestore.rules` — currently allows `get`/`write` for opaque documents but explicitly denies `list`.
- `storage.rules` — room and share-link file prefixes.
- `firestore.indexes.json` — indexes.

## Security invariants

- Never enable Firestore `list`. It can expose other users' room/share documents. The existing `allow list: if false` is intentional.
- `get`/`write` openness is only acceptable because payloads are opaque or encrypted; do not store plaintext scene content, names, or keys.
- Storage rules are scoped to `rooms/{room}` and `shareLinks/{shareLink}`. Do not broaden to `/{allPaths=**}`.
- Do not put secrets, service-account JSON, or private keys in this directory.
- Keep room/file ids unguessable; rules are not an authorization layer for plaintext data.
- Index changes must be justified and deployed with the matching query.

## Deployment

- Treat rule changes as production changes. Review the diff and deploy only when explicitly requested.
- Verify with emulator/rules tests if available; otherwise document the manual verification.
- Do not delete indexes or collections as part of an unrelated change.

## Verify

- Re-read the final rules for `list` exposure and wildcard matches.
- Confirm app code still uses the same document/storage paths.
