import { execFileSync } from "node:child_process";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

// The API the web app talks to. Tests call it directly only to set up and clean up users.
export const API_URL = process.env.API_URL ?? "http://localhost:3000";
const PASSWORD = "Secret123!";

export function newUser(firstName = "Anna") {
  return {
    firstName,
    lastName: "Jensen",
    // randomUUID: Playwright runs tests in parallel processes, so a per-process counter could collide
    email: `e2e-${crypto.randomUUID()}@example.com`,
    password: PASSWORD,
  };
}

export type TestUser = ReturnType<typeof newUser>;

// Creates a user through the API, so tests that are not about signup start faster
export async function createUserViaApi(request: APIRequestContext, user: TestUser) {
  const res = await request.post(`${API_URL}/auth/signup`, {
    data: { ...user, confirmPassword: user.password },
  });

  expect(res.status()).toBe(201);

  return res.json();
}

// Logs in through the API and returns the token, or null if the login fails
async function tokenViaApi(request: APIRequestContext, user: TestUser): Promise<string | null> {
  const login = await request.post(`${API_URL}/auth/login`, {
    data: { email: user.email, password: user.password },
  });
  return login.ok() ? (await login.json()).accessToken : null;
}

// Deletes a user through the API. Ignores users that no longer exist (e.g. deleted by the test).
export async function deleteUserViaApi(request: APIRequestContext, user: TestUser) {
  const token = await tokenViaApi(request, user);
  if (!token) return;
  await request.delete(`${API_URL}/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

// Creates a direct conversation from one user to another through the API and returns its id
export async function createConversationViaApi(
  request: APIRequestContext,
  creator: TestUser,
  other: TestUser,
): Promise<number> {
  const token = await tokenViaApi(request, creator);
  const auth = { Authorization: `Bearer ${token}` };
  const search = await request.get(`${API_URL}/users`, { params: { search: other.email }, headers: auth });
  const [otherUser] = await search.json();
  const res = await request.post(`${API_URL}/conversations`, {
    data: { isGroup: false, participantIds: [otherUser.id] },
    headers: auth,
  });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

// Nobody can become admin through the API, so this runs the documented SQL statement as chat_admin
// in the Docker Compose database (repo root, one level up from web/). Needs the dev stack running.
export function makeAdminViaDb(user: TestUser) {
  const output = execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      "chat_admin",
      "-d",
      "chatapp",
      "-v",
      "ON_ERROR_STOP=1",
      "-v",
      `email=${user.email}`,
    ],
    { cwd: "..", input: "UPDATE users SET role = 'admin' WHERE email = :'email';", encoding: "utf8" },
  );
  expect(output.trim(), "the user to make admin must exist").toBe("UPDATE 1");
}

// Sends a message through the API and returns its text
export async function sendMessageViaApi(
  request: APIRequestContext,
  sender: TestUser,
  conversationId: number,
  body: string,
) {
  const res = await request.post(`${API_URL}/conversations/${conversationId}/messages`, {
    data: { body },
    headers: { Authorization: `Bearer ${await tokenViaApi(request, sender)}` },
  });
  expect(res.status()).toBe(201);
  return body;
}

// Fills in and submits the login form. Does not wait for the result,
// so tests can check both a successful and a failed login.
export async function submitLogin(page: Page, user: TestUser) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
}

// Logs in and waits for the conversations (the start page), so the cookie is set before the test goes on
export async function logInViaForm(page: Page, user: TestUser) {
  await submitLogin(page, user);
  await expect(page).toHaveURL("/conversations");
}
