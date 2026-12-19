import "server-only";

import { redirect } from "next/navigation";
import { api } from "./api";
import { getToken } from "./session";

export type Conversation = {
  id: number;
  title: string | null;
  isGroup: boolean;
  createdById: number | null;
  createdAt: string;
};

export async function getConversations(): Promise<Conversation[]> {
  const token = await getToken();

  if (!token) {
    redirect("/login");
  }

  const response = await api("/conversations", { token });

  if (response.status === 401) {
    redirect("/login");
  }

  if (!response.ok) {
    throw new Error(`API error ${response.status} on GET /conversations`);
  }

  return response.data as Conversation[];
}
