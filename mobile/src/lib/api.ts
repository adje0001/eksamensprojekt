import Constants from "expo-constants";

// The NestJS API. All data and all business rules live there (see Architecture in CLAUDE.md).
// EXPO_PUBLIC_API_URL points the app at another API, e.g. production behind Caddy:
//   EXPO_PUBLIC_API_URL=https://65.109.229.17/api npm start
// Without it (local development): on a phone, "localhost" is the phone itself. The API runs on the
// same computer as the Expo dev server, so use that computer's address (hostUri is "<ip>:<port>").
const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
export const API_URL = process.env.EXPO_PUBLIC_API_URL || `http://${host}:3000`;

type ApiOptions = { method?: string; body?: unknown; token?: string | null };

export async function api(path: string, { method = "GET", body, token }: ApiOptions = {}) {
  try {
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
  } catch {
    // fetch rejects when the phone cannot reach the API (API stopped, other Wi-Fi, no connection).
    // Answer like a failed request, so every screen shows the error instead of crashing.
    // Status 0: no HTTP answer at all, so it is never mistaken for 401 and does not log out.
    return { ok: false, status: 0, data: { message: "Could not connect to the server" } };
  }
}

// The API sends { message: string } or, for DTO validation errors, { message: string[] }
export function errorMessage(data: { message?: string | string[] } | null): string {
  const message = data?.message;
  if (Array.isArray(message)) return message.join(". ");
  return message ?? "Something went wrong. Please try again.";
}
