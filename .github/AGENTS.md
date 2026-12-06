# .github/AGENTS.md

## Scope

GitHub Actions workflows, CI checks, releases, Docker publishing, and repository automation.

## Workflows

| Workflow | Purpose |
| --- | --- |
| `test.yml` | install + `yarn test:app` |
| `lint.yml` | `yarn test:other`, `test:code`, `test:typecheck` |
| `size-limit.yml` | bundle size budget |
| `sentry-production.yml` | release/sourcemap upload |
| `build-docker.yml`, `publish-docker.yml` | Docker images |
| `autorelease-excalidraw.yml` | release flow |
| `locales-coverage.yml` | translation coverage |
| `deploy-pages.yml` | docs deploy to GitHub Pages on push to `master` under `dev-docs/**`, or manual |
| `semantic-pr-title.yml`, `cancel.yml` | PR hygiene |

## Rules

- **Fork policy:** do not add `push` triggers to workflows except the docs-only `deploy-pages.yml`. Test/build/release/locale workflows are `workflow_dispatch` only; `cancel.yml` is PR-only. Restore any other push trigger only with explicit approval.
- Use Node 20.x in CI to match current workflow behavior.
- Run the same commands locally before changing a workflow: `yarn test:typecheck`, `yarn test:code`, `yarn test:other`, `yarn test:app --watch=false`.
- Do not weaken required checks or make failures non-blocking without an explicit request.
- Keep third-party actions pinned to a commit SHA; do not replace pins with floating tags.
- Never print secrets or use `pull_request_target` to run untrusted code with repository secrets.
- `sentry-production.yml` consumes Sentry secrets; changes there need extra review.
- Avoid adding broad path filters that skip validation for relevant changes.

## Verify

- Validate YAML syntax and action inputs.
- If a workflow command changes, confirm the corresponding root script exists.
- Do not trigger production deploys/releases from a local test run.
