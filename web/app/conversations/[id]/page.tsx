import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { apiGet, getCurrentUser } from "@/lib/auth";
import type { Conversation, Message, PublicUser } from "@/lib/types";
import {
  addParticipants,
  deleteConversation,
  deleteMessage,
  editMessage,
  moderateDeleteConversation,
  moderateDeleteMessage,
  renameConversation,
  sendMessage,
} from "../../actions";
import { Avatar } from "../../ui/avatar";
import { textButtonClass } from "../../ui/field";
import { conversationTitle } from "../title";
import { AddPeopleForm } from "./add-people-form";
import { DeleteConversationButton, MessageItem, RenameForm, SendMessageForm } from "./conversation-forms";

// params is request data, so the part that reads it sits behind <Suspense> (cacheComponents)
export default function ConversationPage({ params }: PageProps<"/conversations/[id]">) {
  return (
    // As tall as the pane, so only the messages scroll
    <main className="flex h-full flex-col px-4">
      <Suspense fallback={<p className="py-4 text-muted">Loading…</p>}>
        <ConversationView params={params} />
      </Suspense>
    </main>
  );
}

// Server time zone is UTC in Docker, so say which zone to show
const formatTime = (date: string) =>
  new Date(date).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Copenhagen",
  });

// A pause this long starts a new block with the time above it
const PAUSE_MS = 15 * 60 * 1000;

async function ConversationView({ params }: { params: PageProps<"/conversations/[id]">["params"] }) {
  const { id } = await params;
  // The API answers 400 for an id that is not a number. Show "not found" instead of an error page.
  if (!/^\d+$/.test(id)) notFound();
  const conversationId = Number(id);

  // The API answers 404 if the user is not part of the conversation, so apiGet shows "not found"
  const [user, conversation, messages] = await Promise.all([
    getCurrentUser(),
    apiGet<Conversation>(`/conversations/${conversationId}`),
    apiGet<Message[]>(`/conversations/${conversationId}/messages`),
  ]);

  // Messages only carry senderId, so look up each other sender's name once
  const otherSenderIds = [...new Set(messages.map((m) => m.senderId))].filter(
    (senderId): senderId is number => senderId !== null && senderId !== user.id,
  );
  const senders = await Promise.all(otherSenderIds.map((senderId) => apiGet<PublicUser>(`/users/${senderId}`)));
  const names = new Map(senders.map((s) => [s.id, `${s.firstName} ${s.lastName}`]));
  names.set(user.id, "You");

  const isCreator = conversation.createdById === user.id;
  // Admins get moderation buttons. Hiding them is only UX: the API enforces the role.
  const isAdmin = user.role === "admin";
  const canDelete = isCreator || isAdmin;
  const title = conversationTitle(conversation, user.id);

  // Messages in a row from the same person are shown close together as one group
  const startsBlock = (i: number) =>
    i === 0 || Date.parse(messages[i].createdAt) - Date.parse(messages[i - 1].createdAt) > PAUSE_MS;
  const startsGroup = (i: number) => startsBlock(i) || messages[i].senderId !== messages[i - 1].senderId;

  return (
    <>
      <header className="flex items-center gap-3 border-b border-border py-3">
        <Link href="/conversations" aria-label="Back to conversations" className="px-2 text-2xl text-primary md:hidden">
          ‹
        </Link>
        <Avatar name={title} />
        <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h2>

        {/* Rarely used, so it is folded away. The browser opens and closes <details> by itself. */}
        {(conversation.isGroup || canDelete) && (
          <details className="relative">
            <summary className={`${textButtonClass} list-none text-primary`}>Details</summary>
            <div className="absolute top-full right-0 z-10 mt-3 flex max-h-[70dvh] w-80 flex-col gap-5 overflow-y-auto rounded-2xl border border-border bg-background p-4 shadow-lg">
              {conversation.isGroup && (
                <p className="text-sm">
                  People:{" "}
                  {conversation.participants
                    .map((p) => (p.id === user.id ? "You" : `${p.firstName} ${p.lastName}`))
                    .join(", ")}
                </p>
              )}
              {conversation.isGroup && !isCreator && (
                <p className="text-sm text-muted">Only the person who created the group can rename it.</p>
              )}
              {conversation.isGroup && isCreator && (
                <RenameForm title={conversation.title ?? ""} action={renameConversation.bind(null, conversationId)} />
              )}
              {conversation.isGroup && (
                <AddPeopleForm
                  participantIds={conversation.participants.map((p) => p.id)}
                  action={addParticipants.bind(null, conversationId)}
                />
              )}
              {isCreator && <DeleteConversationButton action={deleteConversation.bind(null, conversationId)} />}
              {!isCreator && isAdmin && (
                <DeleteConversationButton
                  action={moderateDeleteConversation.bind(null, conversationId)}
                  label="Delete conversation (moderator)"
                />
              )}
            </div>
          </details>
        )}
      </header>

      {/* flex-col-reverse makes the browser start at the bottom, so the newest message shows first
          and stays in view when a new one arrives. The list inside keeps its normal order. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto py-4">
        {messages.length === 0 ? (
          <p className="m-auto text-muted">No messages yet. Say hello.</p>
        ) : (
          <ul aria-label="Chat history" className="flex flex-col">
            {messages.map((message, i) => (
              <MessageItem
                key={message.id}
                body={message.body}
                senderName={message.senderId === null ? "Deleted user" : (names.get(message.senderId) ?? "Unknown")}
                time={formatTime(message.createdAt)}
                showTime={startsBlock(i)}
                isFirst={startsGroup(i)}
                isLast={i === messages.length - 1 || startsGroup(i + 1)}
                isMine={message.senderId === user.id}
                editAction={editMessage.bind(null, conversationId, message.id)}
                deleteAction={deleteMessage.bind(null, conversationId, message.id)}
                moderateAction={isAdmin ? moderateDeleteMessage.bind(null, message.id) : undefined}
              />
            ))}
          </ul>
        )}
      </div>

      <SendMessageForm action={sendMessage.bind(null, conversationId)} />
    </>
  );
}
