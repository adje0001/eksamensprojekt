import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import {
    getConversations,
    type Conversation,
} from "@/lib/conversations";
import { RealtimeRefresh } from "../realtime-refresh";
import { conversationTitle } from "./title";

export default function ConversationsPage() {
    return (
        <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 p-6">
            <header>
                <h1 className="text-2xl font-semibold">Conversations</h1>
                <p className="text-sm text-gray-600">
                    Your direct and group conversations.
                </p>
            </header>

            <Suspense fallback={<p>Loading conversations…</p>}>
                <ConversationList />
            </Suspense>
        </main>
    );
}

async function ConversationList() {
    const [user, conversations] = await Promise.all([
        getCurrentUser(),
        getConversations(),
    ]);

    return (
        <>
            {/* Reloads the list when a conversation or message changes. Rendered in one place,
                so the first conversation arriving does not reconnect the socket. */}
            <RealtimeRefresh apiUrl={process.env.PUBLIC_API_URL ?? null} />
            {conversations.length === 0 ? (
                <EmptyList />
            ) : (
                <ul className="flex flex-col gap-3">
                    {conversations.map((conversation) => (
                        <ConversationItem
                            key={conversation.id}
                            conversation={conversation}
                            currentUserId={user.id}
                        />
                    ))}
                </ul>
            )}
        </>
    );
}

function EmptyList() {
    return (
        <section className="rounded border border-dashed p-6 text-center">
            <h2 className="font-medium">No conversations yet</h2>
            <p className="mt-1 text-sm text-gray-600">
                Your conversations will appear here.
            </p>
        </section>
    );
}

function ConversationItem({
    conversation,
    currentUserId,
}: {
    conversation: Conversation;
    currentUserId: number;
}) {
    const name = conversationTitle(conversation, currentUserId);

    return (
        <li className="rounded border p-4">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h2 className="font-medium">{name}</h2>
                    <p className="text-sm text-gray-600">
                        {conversation.isGroup
                            ? "Group conversation"
                            : "Direct conversation"}
                    </p>
                </div>

                <time
                    className="text-sm text-gray-500"
                    dateTime={conversation.createdAt}
                >
                    {new Date(conversation.createdAt).toLocaleDateString()}
                </time>
            </div>
        </li>
    );
}
