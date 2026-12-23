import Link from "next/link";
import { Suspense } from "react";
import { apiGet, getCurrentUser } from "@/lib/auth";
import type { Conversation } from "@/lib/types";
import { logout } from "./actions";
import { conversationTitle } from "./conversations/title";
import { RealtimeRefresh } from "./realtime-refresh";
import { buttonClass, pageClass } from "./ui/field";

// Start page: who is logged in and their conversations. Needs login: proxy.ts redirects when
// there is no cookie, and getCurrentUser() redirects when the API rejects the token.
export default function Home() {
  return (
    <main className={pageClass}>
      <h1 className="text-2xl font-semibold">Chat app</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Welcome />
        <Conversations />
      </Suspense>
    </main>
  );
}

async function Welcome() {
  const user = await getCurrentUser();
  return (
    <div className="flex flex-wrap items-center gap-4">
      <p>
        Logged in as {user.firstName} {user.lastName}
      </p>

      <Link href="/conversations" className="underline">
        View conversations
      </Link>

      <Link href="/profile" className="underline">
        Edit profile
      </Link>

      <form action={logout}>
        <button type="submit" className={buttonClass}>
          Log out
        </button>
      </form>
    </div>
  );
}

async function Conversations() {
  const [user, conversations] = await Promise.all([
    getCurrentUser(),
    apiGet<Conversation[]>("/conversations"),
  ]);
  return (
    <section className="flex flex-col gap-3">
      {/* Read here, while rendering per request, so the value is the one the server runs with */}
      <RealtimeRefresh apiUrl={process.env.PUBLIC_API_URL ?? null} />
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Conversations</h2>
        <Link href="/conversations/new" className={buttonClass}>
          New conversation
        </Link>
      </div>
      {conversations.length === 0 ? (
        <p className="text-sm">No conversations yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-300 rounded border border-zinc-300 dark:divide-zinc-700 dark:border-zinc-700">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <Link
                href={`/conversations/${conversation.id}`}
                className="flex justify-between px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <span>{conversationTitle(conversation, user.id)}</span>
                <span className="text-sm text-zinc-500">{conversation.isGroup ? "Group" : "Direct"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
