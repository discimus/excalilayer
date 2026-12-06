# packages/excalidraw/locales/AGENTS.md

## Scope

Translations for the editor UI. `en.json` is the source of truth; other locales are managed through the translation workflow (Crowdin).

## Rules

- Add or rename keys in `en.json` first, then update all code references.
- Do not hand-edit non-English locales unless the task explicitly requires it; translated strings may be overwritten by the translation sync.
- Keep key paths stable. Renaming a key requires updating every `t("...")` use.
- Use nested objects for feature groups and `snake_case`/existing suffix patterns (`_description`, `_button`, `_error`) consistently.
- Do not leave unused keys behind when removing a feature; prefer a separate cleanup change if the diff would be large.

## Coverage

`scripts/build-locales-coverage.js` generates `percentages.json` from the locale files. Run the repo script instead of editing that file by hand:

```sh
yarn locales-coverage
```

## Verify

- Search for the key in `packages/` and `excalidraw-app/` after renaming.
- Run typecheck; missing i18n keys should fail at the call site.
- If JSON changed, run `yarn test:other` (Prettier).
