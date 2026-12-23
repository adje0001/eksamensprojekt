import * as SecureStore from "expo-secure-store";
import { renderRouter } from "expo-router/testing-library";
import ConversationScreen from "@/app/conversations/[id]";
import AddPeople from "@/app/conversations/add-people";
import NewConversation from "@/app/conversations/new";
import Home from "@/app/index";
import RootLayout from "@/app/_layout";
import Login from "@/app/login";
import Profile from "@/app/profile";
import Signup from "@/app/signup";
import { API_URL } from "@/lib/api";

// Test helpers: the real screens and layout, with the API and secure storage faked

// Secure storage in memory instead of the phone's Keychain / Keystore
const mockStore = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));

export const storedToken = () => SecureStore.getItemAsync("token");

// The fake API: "METHOD /path" -> the answer. Screens call several routes at once,
// so answers are found by route, not by the order of the calls.
const routes = new Map<string, { status: number; data: unknown }>();

beforeEach(() => {
  mockStore.clear();
  routes.clear();
  globalThis.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const route = `${init?.method ?? "GET"} ${url.replace(API_URL, "")}`;
    const reply = routes.get(route);
    if (!reply) throw new Error(`No fake API answer for ${route}`);
    return { ok: reply.status < 300, status: reply.status, json: async () => reply.data } as Response;
  }) as jest.Mock;
});

// From now on, `route` answers with this status and JSON body
export function apiReplies(route: string, status: number, data: unknown = null) {
  routes.set(route, { status, data });
}

// Every request the fake API got for `route`, oldest first
export function apiRequests(route: string) {
  return jest
    .mocked(fetch)
    .mock.calls.filter(([url, init]) => `${init?.method ?? "GET"} ${String(url).replace(API_URL, "")}` === route)
    .map(([, init]) => ({
      headers: init?.headers as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    }));
}

// Start the app as a logged-out or logged-in user
export async function renderApp({ token }: { token?: string } = {}) {
  if (token) mockStore.set("token", token);
  return renderRouter({
    _layout: RootLayout,
    index: Home,
    login: Login,
    signup: Signup,
    profile: Profile,
    "conversations/new": NewConversation,
    "conversations/add-people": AddPeople,
    "conversations/[id]": ConversationScreen,
  });
}

export const ada = { id: 1, firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };
export const alan = { id: 2, firstName: "Alan", lastName: "Turing" };
export const grace = { id: 3, firstName: "Grace", lastName: "Hopper" };

// Logged in as Ada with these conversations on the start screen
export function loggedInAsAda(conversations: unknown[] = []) {
  apiReplies("GET /users/me", 200, ada);
  apiReplies("GET /conversations", 200, conversations);
  return renderApp({ token: "jwt-123" });
}
