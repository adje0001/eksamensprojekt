import Link from "next/link";
import { Suspense } from "react";
import { apiGet, getCurrentUser } from "@/lib/auth";
import type { Conversation } from "@/lib/types";
import { RealtimeRefresh } from "../realtime-refresh";
import { Avatar } from "../ui/avatar";
import { Header } from "../ui/header";
import { ConversationLink, Sidebar } from "./sidebar";
import { conversationTitle } from "./title";

// The list on the left, the open page on the right. A layout stays when the user moves between
// conversations, so the list is not loaded again and there is one realtime connection for both.
export default function ConversationsLayout({ children }: LayoutProps<"/conversations">) {
  return (
    <>
      <Header current="/conversations" />
      {/* Exactly the screen below the top bar (h-14), so the list and the page scroll separately */}
      <div className="flex h-[calc(100dvh-3.5rem)]">
        {/* The sidebar reads the URL, which is not known when the page is prerendered */}
        <Suspense fallback={<div className="hidden w-80 shrink-0 border-r border-border md:block" />}>
          <Sidebar>
            <header className="flex items-center justify-between">
              <h1 className="text-2xl font-bold">Conversations</h1>
              <Link
                href="/conversations/new"
                aria-label="New conversation"
                title="New conversation"
                className="flex size-10 items-center justify-center rounded-full bg-primary text-white hover:opacity-85"
              >
                {/* Drawn, not a "+" character: a font does not place that exactly in the middle */}
                <svg
                  aria-hidden
                  viewBox="0 0 20 20"
                  className="size-5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M10 4v12M4 10h12" />
                </svg>
              </Link>
            </header>
            <Suspense fallback={<p className="text-muted">Loading conversations…</p>}>
              <ConversationList />
            </Suspense>
          </Sidebar>
        </Suspense>
        <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </>
  );
}

async function ConversationList() {
  const [currentUser, conversations] = await Promise.all([getCurrentUser(), apiGet<Conversation[]>("/conversations")]);

  return (
    <>
      <RealtimeRefresh apiUrl={process.env.PUBLIC_API_URL ?? null} />
      <p className="text-sm text-muted">
        Logged in as {currentUser.firstName} {currentUser.lastName}
      </p>
      {conversations.length === 0 ? (
        <section className="rounded-2xl bg-surface p-6 text-center">
          <h2 className="font-semibold">No conversations yet</h2>
          <p className="mt-1 text-sm text-muted">Your conversations will appear here.</p>
        </section>
      ) : (
        <ul aria-label="Conversations" className="-mx-2 flex flex-col gap-1">
          {conversations.map((conversation) => {
            const title = conversationTitle(conversation, currentUser.id);
            return (
              <li key={conversation.id}>
                <ConversationLink id={conversation.id}>
                  <Avatar name={title} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{title}</p>
                    <p className="text-sm text-muted">{conversation.isGroup ? "Group" : "Direct"}</p>
                  </div>
                </ConversationLink>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
