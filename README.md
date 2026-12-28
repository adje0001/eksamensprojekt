# Chat app: exam project

A chat app where you can write with other people, one to one or in a group.
Full-stack Applikationsudvikling med AI og Moderne Frontends, EK, winter 2026.

| Name                             | GitHub           |
| -------------------------------- | ---------------- |
| Adam Christian Pannicelli Jensen | `adje0001`       |
| Oliver Lindblad Larsen           | `oliverlindblad` |
| Filip Zachariassen               | `filzac98`       |

## Try it

Web: https://65.109.229.17/

Mobile: start Expo with `EXPO_PUBLIC_API_URL=https://65.109.229.17/api npm start` in `mobile/` and scan the QR code with Expo Go (see `mobile/README.md`).

| Email              | Password       | Role   |
| ------------------ | -------------- | ------ |
| `demo@example.com` | `adgangskode1` | `user` |

You can also sign up with your own account.

How to use it: sign up, log in, start a conversation with one person or a group, add more people to a group later, and write messages. You can edit or delete your own messages, and change or delete your account on the profile page.

Mobile: the same features as the web app except admin moderation, in Expo Go.

New, edited and deleted messages and conversations from others show by themselves (realtime), in the web app and on mobile.

## Status

| Feature                          | API  | Web     | Mobile  |
| -------------------------------- | ---- | ------- | ------- |
| Sign up, log in, log out         | Done | Done    | Done    |
| Edit profile, delete account     | Done | Done    | Done    |
| Conversations (direct and group) | Done | Done    | Done    |
| Messages (send, edit, delete)    | Done | Done    | Done    |
| Realtime messages                | Done | Done    | Done    |
| Add people to a group            | Done | Done    | Done    |
| Admin moderation (delete any message or conversation) | Done | Done | Not planned |
| Rate limiting on login and signup | Done | -      | -       |
| HTTPS (Caddy reverse proxy)      | Done | Done    | Done    |

## Run it locally

Needs Docker Desktop and Node.js 22.

```bash
git clone https://github.com/adje0001/eksamensprojekt.git
cd eksamensprojekt
cp .env.example .env          # set POSTGRES_PASSWORD, DB_ADMIN_PASSWORD, DB_APP_PASSWORD and JWT_SECRET
docker compose up -d --build  # database, migrations and API on http://localhost:3000

cd web && npm install && npm run dev  # web on http://localhost:3001
```

Mobile: `cd mobile && npm install && npm start`, then scan the QR code with Expo Go (phone on the same Wi-Fi). The app finds the API on the computer that runs Expo (port 3000), so start the API first.

## Architecture

```mermaid
flowchart LR
  browser["Browser"] --> web["web: Next.js"]
  web --> api["api: NestJS"]
  phone["Phone: Expo"] --> api
  api --> db[("PostgreSQL")]
```

All business logic and database access live in the API. Web and mobile only call the API, so the rules are written once and both clients follow them.

| Technology           | Why                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| NestJS + TypeScript  | Required by the course. Modules, controllers, services and DTOs keep the API structured          |
| Next.js + React      | Required by the course. The server calls the API, so the login token stays in an httpOnly cookie |
| React Native + Expo  | One mobile app for iOS and Android, tested with Expo Go                                          |
| PostgreSQL + TypeORM | Relational data (users, conversations, messages). The schema lives in migrations                 |
| JWT                  | The API issues a token at login and checks it on every request                                   |

## Folder structure

```
api/      NestJS API: one folder per feature (auth, users, conversations, messages, realtime)
web/      Next.js web app: one folder per page in app/
mobile/   Expo app: one file per screen in src/app/
db/       database roles
docs/     deployment, CI and AI setup
```

Naming: files in kebab-case (`create-message.dto.ts`), classes in PascalCase (`MessagesService`), database columns in snake_case (`created_at`). Branches are `feature/`, `fix/` or `chore/`.

## API

All routes except `/health` and `/auth/*` need a login token.

| Method             | Route                                    | Purpose                             |
| ------------------ | ---------------------------------------- | ----------------------------------- |
| POST               | `/auth/signup`, `/auth/login`            | Create an account, log in           |
| GET, PATCH, DELETE | `/users/me`                              | Own profile                         |
| GET                | `/users?search=`, `/users/:id`           | Find users                          |
| POST, GET          | `/conversations`                         | Start a conversation, list your own |
| GET, PATCH, DELETE | `/conversations/:id`                     | One conversation                    |
| POST               | `/conversations/:id/participants`        | Add people to a group (`userIds`)   |
| POST, GET          | `/conversations/:id/messages`            | Send, read the 50 newest            |
| PATCH, DELETE      | `/conversations/:id/messages/:messageId` | Edit, delete own message            |
| DELETE             | `/admin/messages/:messageId`             | Admin: delete any message           |
| DELETE             | `/admin/conversations/:id`               | Admin: delete any conversation      |

Conversations include their `participants` (id and name, never email).

Realtime: a socket.io connection on the same port. Connect with the login token (`io(url, { auth: { token } })`) to receive `conversation.created/updated/deleted` and `message.created/updated/deleted` for your own conversations. Mobile sends the token in `auth.token`. The web app cannot read its httpOnly cookie, so the browser sends the cookie with the handshake instead. Both apps only listen and load the data again; every change goes through the HTTP routes. Behind Caddy the path is `/api/socket.io/`.

## Users and roles

| Who         | May                                                                     |
| ----------- | ----------------------------------------------------------------------- |
| Visitor     | Sign up and log in                                                      |
| User        | Find other users, start conversations, edit or delete own account       |
| Participant | Read and send messages in the conversation, edit or delete own messages. Add people to a group |
| Creator     | Also rename a group and delete the conversation                         |
| Admin       | Also delete any message and any conversation (moderation), also ones they are not in |

Every user has the role `user` or `admin` in the database. The API puts it in the login token, and `RolesGuard` with `@Roles('admin')` (`api/src/auth/`) checks it on the `/admin/*` routes:

- No token or a bad token: `401`.
- A normal user on an admin route: `403`. The route exists, but their role may not use it.
- Someone who is not in a conversation, on the normal routes: `404`. Outsiders cannot even learn that a conversation exists.

The web app shows "Delete (moderator)" buttons to admins only, in the conversations they are in: the web page loads a conversation through the normal route, which answers `404` to outsiders. The API's admin routes work on any conversation. Hiding the buttons is just for the screen; the API enforces the role. The mobile app has no moderation.

Nobody can become admin through the API: signup rejects a `role` field. An admin is made with one SQL statement, run as the schema owner `chat_admin`. Locally, from the repo root (in production, see `docs/deploy.md`):

```bash
docker compose exec -T db psql -U chat_admin -d chatapp -v email='someone@example.com' <<'SQL'
UPDATE users SET role = 'admin' WHERE email = :'email';
SQL
```

It prints `UPDATE 1` (`UPDATE 0` means no user has that email). The user must log in again, because the role is read from the token. For the same reason, taking the role away (`SET role = 'user'`) takes effect when the token expires, after at most 1 hour, and so does deleting an admin's account: the API checks the token's signature and expiry, not the database. We chose that to keep one simple rule (the token says who you are and what you may do), and the token lives only 1 hour.

## Tests

```bash
cd api && npm test          # unit and integration tests (database must run)
cd web && npm run test:e2e  # Playwright in a real browser (API must run)
cd mobile && npm test       # Jest tests of the mobile screens
```

## AI setup

We use Claude Code. `CLAUDE.md` holds the project rules. `.claude/` holds skills (`/feature`, `/migration`, `/pr`), hooks and a reviewer agent. See [docs/ai-setup.md](docs/ai-setup.md).

## More documentation

- [web/README.md](web/README.md) and [mobile/README.md](mobile/README.md)
- [docs/deploy.md](docs/deploy.md): production server
- [docs/ci-and-branch-protection.md](docs/ci-and-branch-protection.md): CI and rules on `main`
- [db/init/README.md](db/init/README.md): database roles
