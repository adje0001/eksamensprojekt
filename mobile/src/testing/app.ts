import * as SecureStore from "expo-secure-store";
import { renderRouter } from "expo-router/testing-library";
import Home from "@/app/index";
import RootLayout from "@/app/_layout";
import Login from "@/app/login";
import Profile from "@/app/profile";
import Signup from "@/app/signup";

// Test helpers: the real screens and layout, with the API and secure storage faked

// Secure storage in memory instead of the phone's Keychain / Keystore
const mockStore = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));

export const storedToken = () => SecureStore.getItemAsync("token");

beforeEach(() => {
  mockStore.clear();
  globalThis.fetch = jest.fn();
});

// The next API call answers with this status and JSON body
export function apiReplies(status: number, data: unknown = null) {
  jest.mocked(fetch).mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as Response);
}

// The request the API got as call number `index` (0 = first)
export function apiRequest(index: number) {
  const [url, init] = jest.mocked(fetch).mock.calls[index];
  return {
    url: String(url),
    method: init?.method,
    headers: init?.headers as Record<string, string>,
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
}

// Start the app as a logged-out or logged-in user
export async function renderApp({ token }: { token?: string } = {}) {
  if (token) mockStore.set("token", token);
  return renderRouter({ _layout: RootLayout, index: Home, login: Login, signup: Signup, profile: Profile });
}

export const ada = { id: 1, firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };
