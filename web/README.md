# Web client (Next.js)

Browser client for the chat app. It only talks to the NestJS API in `api/`. No business logic or database access here (see the Architecture section in the root `CLAUDE.md`).

```bash
npm install
npm run dev        # http://localhost:3001 (the API uses 3000)
npm run lint
npm run format     # Prettier (CI runs format:check)
npm run typecheck  # generates route types first, then runs tsc
npm run build
npm run test:e2e   # Playwright E2E. Needs the API running: `docker compose up -d --build` in the repo root
```

First time only: `npx playwright install chromium` downloads the test browser.

- Pages live in `app/`. One folder per route, `page.tsx` is the screen, `layout.tsx` wraps it.
- Styling: Tailwind CSS. The colours are theme variables in `app/globals.css` (`bg-surface`, `text-muted`), with the same names as in the mobile app. Shared button and input classes are in `app/ui/field.tsx`. Light mode only.
- `app/ui/header.tsx` is the top bar (conversations, profile, log out) on every page that needs login.
- `AGENTS.md` is written by Next.js itself and tells AI assistants to read the docs for this Next.js version. Keep it.

## Pages
| Page | Login needed | What it does |
| --- | --- | --- |
| `/signup` | No | Create an account (`POST /auth/signup`) |
| `/login` | No | Log in (`POST /auth/login`). The JWT is stored in an httpOnly cookie |
| `/` | Yes | Sends you to `/conversations` |
| `/conversations` | Yes | The start page. The list is in `app/conversations/layout.tsx`: wide screens show it next to the open conversation, narrow screens one at a time. Shows who is logged in (`GET /users/me`) and their conversations (`GET /conversations`) |
| `/profile` | Yes | Change name and email (`PATCH /users/me`) or delete the account (`DELETE /users/me`) |
| `/conversations/new` | Yes | Search for people (`GET /users?search=`) and start a direct conversation (one person) or a group (two or more, with a title) (`POST /conversations`) |
| `/conversations/[id]` | Yes | Read the latest 50 messages and send one. Edit or delete your own messages. A group lists its people, and any participant can add more ("Add people" under "Details", `POST /conversations/:id/participants`). The creator can rename a group and delete the conversation. An admin also sees "Delete (moderator)" on other people's messages and on the conversation (only in conversations the admin is in; the API's `/admin/*` routes work on any). Someone outside the conversation gets "not found" |

Realtime: `app/realtime-refresh.tsx` listens to the API's socket.io events on `/conversations` and every page below it (it sits in their layout), and reloads the page's data (`router.refresh()`). The browser sends the httpOnly token cookie with the handshake, so no JavaScript reads the token. `PUBLIC_API_URL` is the API as the browser sees it: `/api` in production (Caddy, same origin). Without it, the browser connects to port 3000 on the same host (local development).

## How login works
- The forms call Server Actions in `app/actions.ts`. They run on the Next.js server and call the API with `lib/api.ts`.
- After login the token goes into an httpOnly cookie (`lib/session.ts`). JavaScript in the browser cannot read it.
- For pages that need login, Next.js reads the cookie and sends the token to the API as `Authorization: Bearer …`. The browser never talks to the API directly, so the API needs no CORS.
- `proxy.ts` sends visitors without a cookie to `/login` before the page renders. That check is optimistic: the API still verifies the token on every call (`lib/auth.ts`).
- `API_URL` sets the API address (default `http://localhost:3000`).
