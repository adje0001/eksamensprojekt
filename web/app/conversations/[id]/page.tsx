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
import { pageClass } from "../../ui/field";
import { RealtimeRefresh } from "../../realtime-refresh";
import { conversationTitle } from "../title";
import { AddPeopleForm } from "./add-people-form";
import {
  DeleteConversationButton,
  MessageItem,
  RenameForm,
  SendMessageForm,
} from "./conversation-forms";

// params is request data, so the part that reads it sits behind <Suspense> (cacheComponents)
export default function ConversationPage({ params }: PageProps<"/conversations/[id]">) {
  return (
    <main className={pageClass}>
      <Suspense fallback={<p>Loading…</p>}>
        <ConversationView params={params} />
      </Suspense>
      <Link href="/conversations" className="text-sm underline">
        Back to conversations
      </Link>
    </main>
  );
}

// Server time zone is UTC in Docker, so say which zone to show
const formatTime = (date: string) =>
  new Date(date).toLocaleString("en-GB", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Copenhagen",
  });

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

  return (
    <>
      <RealtimeRefresh apiUrl={process.env.PUBLIC_API_URL ?? null} />
      <h1 className="text-2xl font-semibold">{conversationTitle(conversation, user.id)}</h1>

      {conversation.isGroup && (
        <p className="text-sm">
          People:{" "}
          {conversation.participants
            .map((p) => (p.id === user.id ? "You" : `${p.firstName} ${p.lastName}`))
            .join(", ")}
        </p>
      )}

      {conversation.isGroup && isCreator && (
        <RenameForm title={conversation.title ?? ""} action={renameConversation.bind(null, conversationId)} />
      )}

      {messages.length === 0 ? (
        <p className="text-sm">No messages yet. Say hello.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {messages.map((message) => (
            <MessageItem
              key={message.id}
              body={message.body}
              senderName={message.senderId === null ? "Deleted user" : (names.get(message.senderId) ?? "Unknown")}
              time={formatTime(message.createdAt)}
              isMine={message.senderId === user.id}
              editAction={editMessage.bind(null, conversationId, message.id)}
              deleteAction={deleteMessage.bind(null, conversationId, message.id)}
              moderateAction={isAdmin ? moderateDeleteMessage.bind(null, message.id) : undefined}
            />
          ))}
        </ul>
      )}

      <SendMessageForm action={sendMessage.bind(null, conversationId)} />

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
    </>
  );
}
