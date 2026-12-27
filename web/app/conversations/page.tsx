import Link from "next/link";
import { Suspense } from "react";
import { apiGet, getCurrentUser } from "@/lib/auth";
import type { Conversation } from "@/lib/types";
import { buttonClass, pageClass } from "../ui/field";
import { conversationTitle } from "./title";
import { RealtimeRefresh } from "../realtime-refresh";

export default function ConversationsPage() {
    return (
        <main className={pageClass}>
            <header className="flex items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold">Conversations</h1>
                    <p className="text-sm text-zinc-500">
                        Your direct and group conversations.
                    </p>
                </div>

                <Link href="/conversations/new" className={buttonClass}>
                    New conversation
                </Link>
            </header>

            <Suspense fallback={<p>Loading conversations…</p>}>
                <ConversationList />
            </Suspense>
        </main>
    );
}

async function ConversationList() {
    const [currentUser, conversations] = await Promise.all([
        getCurrentUser(),
        apiGet<Conversation[]>("/conversations"),
    ]);

    return (
        <>
            <RealtimeRefresh apiUrl={process.env.PUBLIC_API_URL ?? null} />
            {conversations.length === 0 ? (
            <section className="rounded border border-dashed p-6 text-center">
                <h2 className="font-medium">No conversations yet</h2>
                <p className="mt-1 text-sm text-zinc-500">
                    Your conversations will appear here.
                </p>
            </section>
            ) : (
        <ul className="flex flex-col divide-y divide-zinc-300 rounded border border-zinc-300 dark:divide-zinc-700 dark:border-zinc-700">
            {conversations.map((conversation) => (
                <li key={conversation.id}>
                    <Link
                        href={`/conversations/${conversation.id}`}
                        className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    >
                        <div>
                            <h2 className="font-medium">
                                {conversationTitle(conversation, currentUser.id)}
                            </h2>
                            <p className="text-sm text-zinc-500">
                                {conversation.isGroup
                                    ? "Group conversation"
                                    : "Direct conversation"}
                            </p>
                        </div>

                        <time
                            className="text-sm text-zinc-500"
                            dateTime={conversation.createdAt}
                        >
                            {new Date(conversation.createdAt).toLocaleDateString()}
                        </time>
                    </Link>
                </li>
            ))}
        </ul>
            )}
        </>
    );
}
