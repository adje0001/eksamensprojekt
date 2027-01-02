"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { clearToken, getToken, setToken } from "@/lib/session";
import type { Conversation, PublicUser } from "@/lib/types";

// What a form shows after a failed or successful submit. values refills the fields
// (React resets a form after its action runs). Passwords are never sent back.
export type FormState = {
  error?: string;
  message?: string;
  values?: Record<string, string>;
};

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

// The browser's address. The API rate-limits login and signup per client IP, and without this it
// would see the web server's address for every user. In production Caddy sets X-Forwarded-For to
// the real client (it drops one sent by the browser). Without Caddy (dev), Next.js only sets it from
// the socket if the browser sent none, so a browser could pick its own address: safe only behind Caddy.
const clientIp = async () => (await headers()).get("x-forwarded-for");

export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    firstName: field(formData, "firstName"),
    lastName: field(formData, "lastName"),
    email: field(formData, "email"),
  };
  const res = await api("/auth/signup", {
    method: "POST",
    forwardedFor: await clientIp(),
    body: {
      ...values,
      password: field(formData, "password"),
      confirmPassword: field(formData, "confirmPassword"),
    },
  });
  if (!res.ok) return { error: errorMessage(res.data), values };

  // redirect() throws, so it must stay outside any try/catch
  redirect("/login?created=1");
}

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email");
  const res = await api("/auth/login", {
    method: "POST",
    forwardedFor: await clientIp(),
    body: { email, password: field(formData, "password") },
  });
  if (!res.ok) return { error: errorMessage(res.data), values: { email } };

  await setToken(res.data.accessToken);
  redirect("/conversations");
}

export async function logout() {
  await clearToken();
  redirect("/login");
}

// Server Actions are public endpoints, so each one reads the token itself and lets the API
// decide. The user id is never taken from the form: the API takes it from the token.
async function requireToken() {
  const token = await getToken();
  if (!token) redirect("/login");
  return token;
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = await requireToken();

  const values = {
    firstName: field(formData, "firstName"),
    lastName: field(formData, "lastName"),
    email: field(formData, "email"),
  };
  const res = await api("/users/me", { method: "PATCH", body: values, token });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data), values };

  return { message: "Profile saved", values };
}

export async function deleteAccount(): Promise<FormState> {
  const token = await requireToken();

  const res = await api("/users/me", { method: "DELETE", token });
  // 401: the token expired. 404: the account is already gone. Either way, log out.
  if (res.status === 401 || res.status === 404) {
    await clearToken();
    redirect("/login");
  }
  // Anything else that failed: keep the user logged in and say so, never claim success
  if (!res.ok) return { error: errorMessage(res.data) };

  await clearToken();
  redirect("/login?deleted=1");
}

// Used by the new conversation form while the user searches, so it returns data, not a FormState
export async function searchUsers(search: string): Promise<PublicUser[]> {
  const token = await requireToken();
  const res = await api(`/users?search=${encodeURIComponent(search)}`, {
    token,
  });
  if (res.status === 401) redirect("/login");
  return res.ok ? res.data : [];
}

// One other person makes a direct conversation, more make a group. The API checks the rules
// (a group needs a title and at least two others, the creator is added automatically).
export async function createConversation(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = await requireToken();

  const participantIds = formData.getAll("participantIds").map(Number);
  const isGroup = participantIds.length > 1;
  const title = field(formData, "title");
  const res = await api("/conversations", {
    method: "POST",
    body: { isGroup, participantIds, ...(isGroup && { title }) },
    token,
  });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data), values: { title } };

  const conversation: Conversation = res.data;
  // The list is in a layout, which stays as it is on a redirect, so ask for a new one
  refresh();
  redirect(`/conversations/${conversation.id}`);
}

// The ids are bound with .bind() in the page, so they are not form fields.
// They still come from the browser, so the API checks that the user may change them.
export async function renameConversation(
  conversationId: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = await requireToken();
  const title = field(formData, "title");
  const res = await api(`/conversations/${conversationId}`, {
    method: "PATCH",
    body: { title },
    token,
  });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data), values: { title } };

  refresh();
  return { message: "Title saved", values: { title } };
}

// Invite people to a group. The API checks that the user is in it, that it is a group, and that
// nobody is in it already; then it adds them all, or nobody.
export async function addParticipants(
  conversationId: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = await requireToken();
  const userIds = formData.getAll("userIds").map(Number);
  const res = await api(`/conversations/${conversationId}/participants`, {
    method: "POST",
    body: { userIds },
    token,
  });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data) };

  refresh();
  return { message: userIds.length === 1 ? "1 person added" : `${userIds.length} people added` };
}

export async function deleteConversation(conversationId: number): Promise<FormState> {
  const token = await requireToken();
  const res = await api(`/conversations/${conversationId}`, {
    method: "DELETE",
    token,
  });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data) };

  refresh();
  redirect("/conversations");
}

// Moderation (admin only). The API answers 403 to anyone else, so these are safe to expose.
export async function moderateDeleteConversation(conversationId: number): Promise<FormState> {
  const token = await requireToken();
  const res = await api(`/admin/conversations/${conversationId}`, { method: "DELETE", token });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data) };

  refresh();
  redirect("/conversations");
}

export async function moderateDeleteMessage(messageId: string): Promise<FormState> {
  const token = await requireToken();
  const res = await api(`/admin/messages/${messageId}`, { method: "DELETE", token });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data) };

  refresh();
  return {};
}

export async function sendMessage(conversationId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const token = await requireToken();
  const body = field(formData, "body");
  const res = await api(`/conversations/${conversationId}/messages`, {
    method: "POST",
    body: { body },
    token,
  });
  if (res.status === 401) redirect("/login");
  // Keep the text on an error, so the user does not lose what they wrote
  if (!res.ok) return { error: errorMessage(res.data), values: { body } };

  refresh();
  return {};
}

export async function editMessage(
  conversationId: number,
  messageId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = await requireToken();
  const body = field(formData, "body");
  const res = await api(`/conversations/${conversationId}/messages/${messageId}`, {
    method: "PATCH",
    body: { body },
    token,
  });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data), values: { body } };

  refresh();
  return { message: "Saved" };
}

export async function deleteMessage(conversationId: number, messageId: string): Promise<FormState> {
  const token = await requireToken();
  const res = await api(`/conversations/${conversationId}/messages/${messageId}`, {
    method: "DELETE",
    token,
  });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return { error: errorMessage(res.data) };

  refresh();
  return {};
}
