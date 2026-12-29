# Exam Project (EK, winter 2026)

Shared codebase for three separately examined courses: Development Environments (DE), Databases 2 (DB2) and Fullstack. Reports and code comments are in English.

Scenario: own project. A chat app with users, 1:1 and group conversations, and messages.

## Stack

- API: NestJS 12 (MVC) + TypeScript 6, ESM, in `api/`. Required by the Fullstack course
- Web: Next.js 16 (React, App Router, Tailwind) in `web/`. Required by the Fullstack course. Has signup, login, logout, profile, conversations and messages, updated in realtime
- Mobile: React Native + Expo SDK 58 (Expo Router, TypeScript) in `mobile/`. Same features as the web app except admin moderation: account, profile, conversations and messages, updated in realtime
- Node 22 with npm 10 everywhere (`.nvmrc`). Each app has its own `package.json` and `engine-strict=true`
- Database: PostgreSQL 17 + TypeORM
- Containers: Docker + Docker Compose (dev), Hetzner VPS Ubuntu (prod). In prod, Caddy (`Caddyfile`) is the only public service: HTTPS on the server's IP, `/api/*` to the API, the rest to the web app
- Version control: GitHub + GitHub Flow
- CI: GitHub Actions (`.github/workflows/ci.yml`): seven jobs. API, database (migrations, integration tests, drift), web, mobile, E2E, Docker image, production compose. The API and web jobs also run `npm audit` (high, production packages); the API, web and mobile jobs run `prettier --check`. Dependabot (`.github/dependabot.yml`) opens weekly update PRs. See `docs/ci-and-branch-protection.md`
- Tests: Jest + Supertest (API), Playwright (web E2E), Jest + jest-expo + React Native Testing Library (mobile, faked API, no E2E)
- Lint and format: ESLint, Prettier (`.prettierrc` in each app: width 100 in `api/`, 120 in `web/` and `mobile/`)
- Project management: GitHub Projects (Kanban), user stories, MoSCoW

## Architecture

- `api/` (NestJS) is the only backend. All business logic and all database access live there.
- `web/` (Next.js) and `mobile/` (Expo) are clients. Both call the API over HTTP. Neither talks to the database.
- `web/` is the only web client. Expo can also build for the browser, but we do not use that: `mobile/` targets iOS and Android only.
- Do not put business logic or DB access in Next.js Route Handlers or Server Actions. Mobile could not use it, and rules would have to be enforced twice.
- Realtime messages: a WebSocket gateway in Nest (`@nestjs/websockets` + socket.io) in `api/src/realtime/`. Clients only listen and load their data again; every change goes through the HTTP routes. Mobile sends the JWT in `auth.token` (`mobile/src/lib/realtime.ts`). Web sends the httpOnly cookie with the handshake (`web/app/realtime-refresh.tsx`, `PUBLIC_API_URL`); the API accepts the cookie only from `WEB_ORIGIN`.
- Auth: JWT issued by the API. Web keeps it in an httpOnly cookie. Mobile keeps it in `expo-secure-store`.
- Roles: `user` or `admin`, in the token. `@Roles('admin')` + `RolesGuard` (`api/src/auth/`) protect the moderation routes in `api/src/admin/` (403 for others). Admins are made with SQL only (README, "Users and roles").
- Rate limiting: login and signup only, per client IP (`api/src/auth/rate-limit.guard.ts`, `AUTH_RATE_LIMIT`, default 10 a minute). Web forwards the browser's IP in `X-Forwarded-For`.
- Shared types: copy DTO shapes into each client for now. Add a shared package only if copying becomes a real problem.
- Scope (MoSCoW): Must = API (auth, conversations, messages, realtime, roles) + full web client + mobile client with the same features except admin moderation. Could = push notifications, images, typing indicator.

## Layout

- Root: `api/`, `web/`, `mobile/`, `db/`, `docs/`. Do not add folders named `client/` or `app/` at the root.
- `api/src/main.ts`: starts the Nest app. `api/src/setup.ts`: HTTP settings shared with tests
- `api/src/app.module.ts`: root module, imports every feature module and the DB connection
- `api/src/<feature>/`: one folder per feature: `<feature>.module.ts`, `.controller.ts`, `.service.ts`, `entities/<name>.entity.ts`, `dto/`, and `.spec.ts` unit tests next to the code
- `api/src/migrations/`: TypeORM migrations. The source of truth for the schema
- `api/src/db/`: DB config, app options (chat_app), admin data source (chat_admin, CLI only)
- `api/test/`: integration tests (`*.integration.spec.ts`, Nest app over HTTP with Supertest)
- `db/init/`: runs once in the Postgres container. Creates roles only, never tables
- `web/app/`: Next.js routes. One folder per route with `page.tsx` (and `layout.tsx` where needed)
- `mobile/src/app/`: Expo Router screens, one file per screen. Other mobile code goes in `mobile/src/`, outside `app/`
- `web/AGENTS.md`, `mobile/AGENTS.md`: written by the frameworks. Read before changing that app. Keep them

## Commands

Run npm commands inside the app folder (`api/`, `web/` or `mobile/`). The API needs the DB running first (`docker compose up -d db`).

- Web: `npm run dev` (http://localhost:3001, the API uses 3000), `npm run lint`, `npm run format`, `npm run typecheck`, `npm run build`
- Mobile: `npm start` (Expo Go), `npm run lint`, `npm run format`, `npm run typecheck`, `npm test`, `npx expo-doctor`. Add packages with `npx expo install <pkg>`

API:

- Everything in Docker: `docker compose up --build` (from repo root)
- API on your own computer: `npm run dev` (nest start --watch)
- New Nest feature: `npx nest g resource <name>` (then add the `.js` suffixes and tests)
- Lint / format / typecheck / build: `npm run lint`, `npm run format`, `npm run typecheck`, `npm run build`
- Tests: `npm test` (all), `npm run test:unit`, `npm run test:integration`
- New migration from entity changes: `npm run migration:generate -- src/migrations/<Name>`
- Run / revert / list migrations: `npm run migration:run`, `npm run migration:revert`, `npm run migration:show`

## NestJS conventions (match what the course teaches)

- ESM project (`"type": "module"`): relative imports end in `.js`, e.g. `import { UsersService } from './users.service.js'`.
- MVC: controllers handle HTTP only, services hold the logic, entities model the data. Controllers never talk to the DB directly.
- Validate input with DTOs and class-validator. Never trust `req.body` directly.
- Register entities in the feature module with `TypeOrmModule.forFeature()` and add new entities to `api/src/db/config.ts`.

## Keep it simple

Applies to all code: TypeScript, SQL, Docker, YAML and shell.

- Write the simplest code that solves the task and is efficient enough. No overengineering.
- No abstractions, helpers, generics or design patterns "for later". Add them when a second real use appears.
- Prefer the framework's built-in way (NestJS, TypeORM, Next.js, Expo) over custom solutions or extra libraries.
- Short functions, clear names, few comments. A comment explains why, not what.
- Do not add a dependency if a few lines of code do the job.
- If a simpler solution is possible, say so and choose it.
- Apply DRY to real duplication: extract shared code when the same logic appears a second time, not before.

## Rules

- Never commit directly to `main`. Work on `feature/<name>`, `fix/<name>` or `chore/<name>` and open a PR.
- Every feature ships with tests. New routes need a happy-path test and a denied-access test.
- The schema lives in TypeORM migrations only. Never use `synchronize: true`. Never add tables in `db/init/`.
- Never edit a migration that has been merged to main. Write a new one.
- Entities and migrations must match. CI fails on drift.
- Use parameterised queries only. Never build SQL with string interpolation.
- Wrap multi-step writes that must succeed together in `dataSource.transaction()`.
- Add an index on columns used for filtering. DESC or other special indexes go in the migration by hand, with `@Index(name, { synchronize: false })` on the entity.
- Never return `password_hash` in API responses.
- Secrets live in `.env` (git-ignored) locally and in GitHub Secrets in CI. Never hardcode or log them.
- Containers run as a non-root user (`USER` in every Dockerfile).
- Do not expose the Postgres port publicly in production compose files.
- Keep changes small and explainable. Every group member must be able to explain the code at an individual oral exam.

## Database roles

- `chat_admin`: owns the schema. Used only by migrations (`api/src/db/admin-data-source.ts`).
- `chat_app`: used by the running API (`api/src/db/data-source.ts`). Data only, no DDL. Gets rights on new tables automatically via default privileges.
- `claude_ro`: read-only, dev database only. For an optional Postgres MCP server (not in `.mcp.json`, see `docs/ai-setup.md`).

## Docs

- `docs/requirements.md`: user stories, acceptance tests, MoSCoW and tasks. The board is GitHub Project #1; every PR says `Closes #<issue>`.
- `docs/ai-setup.md`: how this Claude Code setup works and how to use it.
- `docs/ci-and-branch-protection.md`: the CI jobs and the rules on `main`.
- `docs/deploy.md`: production runbook.
- `db/init/README.md`: database roles and init scripts.
