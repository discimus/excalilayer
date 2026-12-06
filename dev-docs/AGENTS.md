# dev-docs/AGENTS.md

## Scope

Docusaurus documentation site: user docs, API docs, and codebase notes.

## Structure

- `docs/` — content (MDX/Markdown).
- `sidebars.js` — navigation; update it when adding a user-facing page.
- `docusaurus.config.js` — site config, nav/footer links.
- `static/` — static assets; do not edit generated output.

## Writing rules

- Prefer concise, task-oriented pages; link to related docs instead of duplicating them.
- Cross-cutting codebase docs belong in `docs/codebase/` (see `layers.mdx` for the expected depth and structure).
- Use relative doc links and stable headings.
- Keep code fences language-tagged and examples runnable.
- Do not include volatile line numbers, file counts, or generated inventories.
- Update docs when a user-facing contract or command changes.

## Formatting

- `yarn test:other` at the repo root uses Prettier for `md`, not `mdx`. Do not assume `.mdx` files are auto-formatted; match the surrounding style. Running a Markdown formatter on MDX can reflow prose and create noisy diffs.
- Keep one sentence per line only if the file already follows that style.

## Verify

```sh
yarn --cwd dev-docs typecheck
yarn --cwd dev-docs build
```

For link/nav changes, also run the dev server and check the affected pages.
