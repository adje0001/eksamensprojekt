import Constants from "expo-constants";

// The NestJS API. All data and all business rules live there (see Architecture in CLAUDE.md).
// On a phone, "localhost" is the phone itself. In development the API runs on the same computer
// as the Expo dev server, so use that computer's address (hostUri is "<ip>:<port>").
const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
export const API_URL = `http://${host}:3000`;

type ApiOptions = { method?: string; body?: unknown; token?: string | null };

export async function api(path: string, { method = "GET", body, token }: ApiOptions = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

// The API sends { message: string } or, for DTO validation errors, { message: string[] }
export function errorMessage(data: { message?: string | string[] } | null): string {
  const message = data?.message;
  if (Array.isArray(message)) return message.join(". ");
  return message ?? "Something went wrong. Please try again.";
}
