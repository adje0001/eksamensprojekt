import * as SecureStore from "expo-secure-store";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";

// The JWT from the API, kept in the phone's secure storage (Keychain / Keystore) so the user
// stays logged in after the app is closed. The API checks the token on every call.
const TOKEN_KEY = "token";

type Session = {
  token: string | null;
  isLoading: boolean;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    SecureStore.getItemAsync(TOKEN_KEY)
      .then(setToken)
      .finally(() => setIsLoading(false));
  }, []);

  // useCallback keeps them the same between renders, so screens can use them in effects
  const signIn = useCallback(async (newToken: string) => {
    await SecureStore.setItemAsync(TOKEN_KEY, newToken);
    setToken(newToken);
  }, []);

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
  }, []);

  return <SessionContext value={{ token, isLoading, signIn, signOut }}>{children}</SessionContext>;
}

export function useSession() {
  const session = use(SessionContext);
  if (!session) throw new Error("useSession must be used inside <SessionProvider>");
  return session;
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
