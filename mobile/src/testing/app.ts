import * as SecureStore from "expo-secure-store";
import { act, renderRouter } from "expo-router/testing-library";
import * as socketIo from "socket.io-client";
import ConversationScreen from "@/app/conversations/[id]";
import AddPeople from "@/app/conversations/add-people";
import ConversationDetails from "@/app/conversations/details";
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

// The keyboard is native code, so the tests use the package's own fake
jest.mock("react-native-keyboard-controller", () => jest.requireActual("react-native-keyboard-controller/jest"));

// Fake socket.io: each io() call gives a socket that the test can send server events to
type FakeSocket = {
  url: string;
  options: { path?: string; auth?: { token?: string } };
  connected: boolean;
  serverSends: (event: string, data: unknown) => void;
};
jest.mock("socket.io-client", () => {
  const sockets: unknown[] = [];
  const io = jest.fn((url: string, options: object) => {
    const handlers = new Map<string, Set<(data: unknown) => void>>();
    const socket = {
      url,
      options,
      connected: true,
      on: (event: string, handler: (data: unknown) => void) => {
        if (!handlers.has(event)) handlers.set(event, new Set());
        handlers.get(event)!.add(handler);
        // The fake server accepts every connection right away
        if (event === "connect") Promise.resolve().then(() => handler(undefined));
      },
      off: (event: string, handler: (data: unknown) => void) => handlers.get(event)?.delete(handler),
      disconnect: () => {
        socket.connected = false;
      },
      serverSends: (event: string, data: unknown) => handlers.get(event)?.forEach((handler) => handler(data)),
    };
    sockets.push(socket);
    return socket;
  });
  return { io, sockets };
});
const allSockets = (socketIo as unknown as { sockets: FakeSocket[] }).sockets;

// The sockets the app has open right now
export const openSockets = () => allSockets.filter((socket) => socket.connected);

// The API sends a realtime event to the logged-in user
export async function serverSends(event: string, data: unknown) {
  await act(async () => openSockets().forEach((socket) => socket.serverSends(event, data)));
}

// The fake API: "METHOD /path" -> the answer. Screens call several routes at once,
// so answers are found by route, not by the order of the calls.
const routes = new Map<string, { status: number; data: unknown }>();

beforeEach(() => {
  mockStore.clear();
  routes.clear();
  allSockets.length = 0;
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
    "conversations/details": ConversationDetails,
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
