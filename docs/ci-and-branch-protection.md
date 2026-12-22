# CI and branch protection

## Checks on every pull request
`.github/workflows/ci.yml` runs seven jobs on every pull request to `main` and on every push to `main`. All must pass before merge.

1. **API:** lint, typecheck, unit tests, build. The integration tests need Postgres, so they run in the database job.
2. **Database:** creates the roles with the same script as Docker, runs the migrations, runs the API integration tests, checks for drift between entities and migrations, checks that `chat_app` cannot drop tables, and reverts and re-runs the migrations.
3. **Web:** lint, typecheck, build.
4. **Mobile:** lint, typecheck, `expo-doctor`, Jest tests (screens with a faked API, no simulator).
5. **E2E:** starts the database and API with Docker Compose, then runs the Playwright tests in `web/e2e/` in a real browser.
6. **Docker:** builds the API image and checks it runs as non-root.
7. **Production:** checks that `docker-compose.prod.yml` is valid with the keys in `.env.production.example`, that only `caddy` publishes ports (80 and 443) and that the `Caddyfile` is valid, then builds the web image and checks it runs as non-root.

## Branch protection on `main`
GitHub enforces our GitHub Flow with a ruleset called **Protect main** (Settings → Rules). It applies to everyone, including repo admins. There is no bypass.

| Rule | What it means for us |
| --- | --- |
| Require a pull request | Nobody can push straight to `main`. Every change goes through a `feature/`, `fix/` or `chore/` branch and a PR |
| 1 approving review | Another group member must approve the PR. You cannot approve your own PR |
| Required status checks | All seven CI jobs, including the E2E tests and the production checks, must be green before the merge button works |
| Block force pushes | The history of `main` cannot be rewritten |
| Block deletion | `main` cannot be deleted |

Why: `CLAUDE.md` and the `/pr` skill already said "review and green CI before merge". Before the ruleset, that was only a convention, and several PRs were merged with no review. Now the platform enforces it.

See it in action: a direct push to `main` is rejected with `GH013: Repository rule violations found`, and an open PR without approval shows "Review required".

Settings we chose on purpose:
- An approval stays valid when new commits are pushed to the PR. That is simpler for a group of three. "Dismiss stale approvals" can make it stricter.
- A branch does not have to be up to date with `main` before merging, so we do not have to merge `main` into every branch.

Inspect the ruleset from the terminal: `gh api repos/adje0001/eksamensprojekt/rulesets`
