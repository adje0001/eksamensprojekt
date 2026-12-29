# CI and branch protection

## Checks on every pull request
`.github/workflows/ci.yml` runs seven jobs on every pull request to `main` and on every push to `main`. All must pass before merge.

1. **API:** lint, Prettier check, typecheck, unit tests, build, dependency audit. The integration tests need Postgres, so they run in the database job.
2. **Database:** creates the roles with the same script as Docker, runs the migrations, runs the API integration tests, checks for drift between entities and migrations, checks that `chat_app` cannot drop tables, and reverts and re-runs the migrations.
3. **Web:** lint, Prettier check, typecheck, build, dependency audit.
4. **Mobile:** lint, Prettier check, typecheck, `expo-doctor`, Jest tests (screens with a faked API, no simulator).
5. **E2E:** starts the database and API with Docker Compose, then runs the Playwright tests in `web/e2e/` in a real browser.
6. **Docker:** builds the API image and checks it runs as non-root.
7. **Production:** checks that `docker-compose.prod.yml` is valid with the keys in `.env.production.example`, that only `caddy` publishes ports (80 and 443) and that the `Caddyfile` is valid, then builds the web image and checks it runs as non-root.

## Quality and security checks
- **Prettier:** `npm run format:check` in the API, web and mobile jobs fails if a code file is not formatted. Fix it with `npm run format` in that app. Each app has its own `.prettierrc`: the API keeps its width of 100; web and mobile use 120, which changed the fewest lines when they were first formatted.
- **Dependency audit:** `npm audit --omit=dev --audit-level=high` in the API and web jobs fails if a package that runs in production has a known high or critical vulnerability.
  - `--omit=dev`: dev tools (Jest, ESLint, the Nest CLI) never reach the server; the Docker images install production packages only.
  - `high`: high and critical can be fixed straight away or block the merge. Low and moderate are often not reachable in our code and would make CI red for reasons we cannot act on; the weekly Dependabot updates usually bring their fixes anyway.
  - The audit reads GitHub's advisory database when CI runs, so a new advisory can make CI red without a code change. Then update the package (`npm audit fix`, or the Dependabot PR).
  - Mobile is not audited: the app on the phone only holds the JavaScript bundle, and the packages npm reports there are Expo's build tools on our own computers. Expo pins their versions per SDK, so a fix there comes with an Expo update (`npx expo install --fix`), done by hand.
- **Dependabot** (`.github/dependabot.yml`): every week, pull requests that update npm packages in `api`, `web` and `mobile`, the GitHub Actions in this workflow, and the `node` base image in the two Dockerfiles. For npm, minor and patch updates come as one PR per folder. Mobile only gets patches, and none for the packages the Expo SDK pins exactly (React, React Native and a few more), because they must match the SDK. The Docker images stay on Node 22. Each entry has at most 5 open update PRs. They go through the same CI and review as our own PRs.

None of this added or renamed a job, so the required status checks in the ruleset are unchanged.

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
