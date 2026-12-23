# Mobile client (React Native + Expo)

iOS/Android client for the chat app. Status: sign up, log in, log out, profile, conversations (direct and group) and messages, like the web app. No realtime yet: pull down to load again. It only talks to the NestJS API in `api/`. No business logic or database access here (see the Architecture section in the root `CLAUDE.md`).

```bash
npm install
npm start          # scan the QR code with Expo Go on your phone (same network as your computer)
npm run lint
npm run typecheck
npx expo-doctor    # checks dependencies and config
npm test           # Jest tests in src/__tests__/
```

- A group screen lists its people and has "Add people" (`src/app/conversations/add-people.tsx`), which uses the same search as "New conversation" (`src/components/people-picker.tsx`).
- Screens live in `src/app/` (Expo Router: one file per screen, `_layout.tsx` defines navigation).
- Other code (components, hooks) goes in `src/`, outside `src/app/`.
- The JWT is kept in `expo-secure-store` (`src/lib/session.tsx`). `_layout.tsx` shows login and signup without a token, the other screens with one.
- Styling uses React Native's `StyleSheet`, no Tailwind (NativeWind does not support this Expo SDK yet). Shared colours and styles are in `src/components/form.tsx`, with the same zinc colours as the web app. The app is light mode only (`userInterfaceStyle` in `app.json`).
- The API address (`src/lib/api.ts`): by default the computer running the Expo dev server, port 3000. The phone must be on the same Wi-Fi.
- To use the production API instead, set `EXPO_PUBLIC_API_URL` when starting Expo:

  ```bash
  EXPO_PUBLIC_API_URL=https://65.109.229.17/api npm start
  ```

  Expo puts `EXPO_PUBLIC_` variables into the app when it bundles, so restart `npm start` after changing it. The phone then needs internet, not the same Wi-Fi. The app is shown in Expo Go only, there is no app store build.
- Realtime (not used by the app yet): connect socket.io to `https://65.109.229.17` with `path: "/api/socket.io/"` and `auth: { token }`. Do not put `/api` in the URL: socket.io reads a path in the URL as a namespace.
- Tests render the real screens and layout with `renderRouter`, with `fetch` and secure storage faked (`src/testing/app.ts`). The fake API answers by route (`apiReplies("GET /conversations", 200, [...])`), because screens make several calls at once. `fireEvent` is async in RNTL 14, so always `await` it.
- Add packages with `npx expo install <package>`, not `npm install`, so versions match the Expo SDK.
- `AGENTS.md` comes from the Expo template and tells AI assistants to read the docs for this Expo SDK. Keep it.
