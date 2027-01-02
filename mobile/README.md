# Mobile client (React Native + Expo)

iOS/Android client for the chat app. Status: sign up, log in, log out, profile, conversations (direct and group) and messages, like the web app. New messages and conversations show by themselves (realtime). Pulling down the conversation list or a conversation's details loads again. It only talks to the NestJS API in `api/`. No business logic or database access here (see the Architecture section in the root `CLAUDE.md`).

```bash
npm install
npm start          # scan the QR code with Expo Go on your phone (same network as your computer)
npm run lint
npm run format     # Prettier (CI runs format:check)
npm run typecheck
npx expo-doctor    # checks dependencies and config
npm test           # Jest tests in src/__tests__/
```

- The chat screen (`src/app/conversations/[id].tsx`) starts at the newest message (an inverted `FlatList`) and keeps the message field above the keyboard (`KeyboardAvoidingView` from `react-native-keyboard-controller`, which follows the keyboard smoothly and is included in Expo Go). Hold your own message down to edit or delete it.
- "Details" in the chat's header (`src/app/conversations/details.tsx`) lists the people, renames a group and deletes the conversation. It also has "Add people" (`src/app/conversations/add-people.tsx`), which uses the same search as "New conversation" (`src/components/people-picker.tsx`).
- Screens live in `src/app/` (Expo Router: one file per screen, `_layout.tsx` defines navigation).
- Other code (components, hooks) goes in `src/`, outside `src/app/`.
- The JWT is kept in `expo-secure-store` (`src/lib/session.tsx`). `_layout.tsx` shows login and signup without a token, the other screens with one.
- Styling uses React Native's `StyleSheet`, no Tailwind (NativeWind does not support this Expo SDK yet). Shared colours and styles are in `src/components/form.tsx`, with the same colours as the web app (`web/app/globals.css`). The app is light mode only (`userInterfaceStyle` in `app.json`).
- The API address (`src/lib/api.ts`): by default the computer running the Expo dev server, port 3000. The phone must be on the same Wi-Fi.
- To use the production API instead, set `EXPO_PUBLIC_API_URL` when starting Expo:

  ```bash
  EXPO_PUBLIC_API_URL=https://65.109.229.17/api npm start
  ```

  Expo puts `EXPO_PUBLIC_` variables into the app when it bundles, so restart `npm start` after changing it. The phone then needs internet, not the same Wi-Fi. The app is shown in Expo Go only, there is no app store build.
- Realtime (`src/lib/realtime.ts`): `SessionProvider` opens a socket.io connection with the token in `auth.token` while logged in, and closes it on logout. Screens call `useRealtime(load)` to load again on every event. With `https://65.109.229.17/api` the socket connects to `https://65.109.229.17` with `path: "/api/socket.io/"`: `/api` must not be in the URL, because socket.io reads a path in the URL as a namespace.
- Tests fake socket.io too: `serverSends("message.created", ...)` in `src/testing/app.ts` sends an event to the app.
- Tests render the real screens and layout with `renderRouter`, with `fetch` and secure storage faked (`src/testing/app.ts`). The fake API answers by route (`apiReplies("GET /conversations", 200, [...])`), because screens make several calls at once. `fireEvent` is async in RNTL 14, so always `await` it.
- Add packages with `npx expo install <package>`, not `npm install`, so versions match the Expo SDK.
- `AGENTS.md` comes from the Expo template and tells AI assistants to read the docs for this Expo SDK. Keep it.
