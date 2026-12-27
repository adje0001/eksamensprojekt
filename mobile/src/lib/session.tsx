import * as SecureStore from "expo-secure-store";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { api } from "./api";
import { connectRealtime, REALTIME_EVENTS } from "./realtime";

// The JWT from the API, kept in the phone's secure storage (Keychain / Keystore) so the user
// stays logged in after the app is closed. The API checks the token on every call.
const TOKEN_KEY = "token";

type Session = {
  token: string | null;
  isLoading: boolean;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  socket: Socket | null;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(TOKEN_KEY)
      .then(setToken)
      .finally(() => setIsLoading(false));
  }, []);

  // Realtime connection while logged in. Logging out closes it, so the device receives nothing.
  // A new login gives a new token, and with it a new connection.
  useEffect(() => {
    if (!token) return;
    const newSocket = connectRealtime(token);
    // Screens subscribe once it is connected (also after socket.io reconnects on its own)
    newSocket.on("connect", () => setSocket(newSocket));
    return () => {
      newSocket.disconnect();
      setSocket(null);
    };
  }, [token]);

  // useCallback keeps them the same between renders, so screens can use them in effects
  const signIn = useCallback(async (newToken: string) => {
    await SecureStore.setItemAsync(TOKEN_KEY, newToken);
    setToken(newToken);
  }, []);

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
  }, []);

  return <SessionContext value={{ token, isLoading, signIn, signOut, socket }}>{children}</SessionContext>;
}

export function useSession() {
  const session = use(SessionContext);
  if (!session) throw new Error("useSession must be used inside <SessionProvider>");
  return session;
}

// Calls onChange on every realtime event, e.g. to load the screen's data again.
// The app only listens: every change still goes through the HTTP routes.
export function useRealtime(onChange: () => void) {
  const { socket } = useSession();
  useEffect(() => {
    if (!socket) return;
    // "connect" again means socket.io reconnected (network, app back from the background).
    // Events sent in between are lost, so load again then too.
    const events = [...REALTIME_EVENTS, "connect"];
    for (const event of events) socket.on(event, onChange);
    return () => {
      for (const event of events) socket.off(event, onChange);
    };
  }, [socket, onChange]);
}

// Calls the API as the logged-in user. 401 means the token expired, so log out:
// the layout then shows the login screen.
export function useApi() {
  const { token, signOut } = useSession();
  return useCallback(
    async (path: string, options: { method?: string; body?: unknown } = {}) => {
      const res = await api(path, { ...options, token });
      if (res.status === 401) await signOut();
      return res;
    },
    [token, signOut],
  );
}
