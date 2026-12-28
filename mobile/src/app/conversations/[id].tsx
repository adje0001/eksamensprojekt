import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Button, colors, Field, FormMessage, Screen, styles } from "@/components/form";
import { MessageItem } from "@/components/message-item";
import { errorMessage } from "@/lib/api";
import { useApi, useRealtime } from "@/lib/session";
import { conversationTitle, fullName, type Conversation, type Message, type PublicUser } from "@/lib/types";

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const call = useApi();
  const [myId, setMyId] = useState<number>();
  const [conversation, setConversation] = useState<Conversation>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [names, setNames] = useState(new Map<number, string>());
  const [loadError, setLoadError] = useState<string>();

  const [body, setBody] = useState("");
  const [sendError, setSendError] = useState<string>();
  const [title, setTitle] = useState("");
  const [renameResult, setRenameResult] = useState<{ error?: string; message?: string }>({});
  const [deleteError, setDeleteError] = useState<string>();

  // The API answers 404 if the user is not part of the conversation
  const load = useCallback(async () => {
    const [me, conv, list] = await Promise.all([
      call("/users/me"),
      call(`/conversations/${id}`),
      call(`/conversations/${id}/messages`),
    ]);
    if (!me.ok || !conv.ok || !list.ok) {
      return setLoadError(errorMessage((!conv.ok ? conv : !list.ok ? list : me).data));
    }

    // Messages only carry senderId, so look up each other sender's name once
    const loaded: Message[] = list.data;
    const otherIds = [...new Set(loaded.map((m) => m.senderId))].filter(
      (senderId): senderId is number => senderId !== null && senderId !== me.data.id,
    );
    const senders = await Promise.all(otherIds.map((senderId) => call(`/users/${senderId}`)));
    const found = senders.filter((res) => res.ok).map((res) => res.data as PublicUser);

    setLoadError(undefined);
    setMyId(me.data.id);
    setConversation(conv.data);
    setTitle(conv.data.title ?? "");
    setMessages(loaded);
    setNames(new Map(found.map((user) => [user.id, fullName(user)])));
  }, [call, id]);

  // New, edited and deleted messages from others show without pulling to refresh
  useRealtime(load);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function send() {
    const res = await call(`/conversations/${id}/messages`, { method: "POST", body: { body } });
    // Keep the text on an error, so the user does not lose what they wrote
    if (!res.ok) return setSendError(errorMessage(res.data));
    setSendError(undefined);
    setBody("");
    await load();
  }

  // Used by MessageItem: undefined when it worked, else the error to show
  async function editMessage(messageId: string, newBody: string) {
    const res = await call(`/conversations/${id}/messages/${messageId}`, { method: "PATCH", body: { body: newBody } });
    if (!res.ok) return errorMessage(res.data);
    await load();
  }

  async function deleteMessage(messageId: string) {
    const res = await call(`/conversations/${id}/messages/${messageId}`, { method: "DELETE" });
    if (!res.ok) return errorMessage(res.data);
    await load();
  }

  async function rename() {
    const res = await call(`/conversations/${id}`, { method: "PATCH", body: { title } });
    if (!res.ok) return setRenameResult({ error: errorMessage(res.data) });
    setRenameResult({ message: "Title saved" });
    await load();
  }

  // Deletes every message for every participant, and cannot be undone
  function confirmDeleteConversation() {
    Alert.alert("Delete this conversation for everyone?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const res = await call(`/conversations/${id}`, { method: "DELETE" });
          if (!res.ok) return setDeleteError(errorMessage(res.data));
          router.back();
        },
      },
    ]);
  }

  if (loadError) {
    return (
      <Screen onRefresh={load}>
        <Stack.Screen options={{ title: "Conversation" }} />
        <FormMessage error={loadError} />
      </Screen>
    );
  }
  if (!conversation) return <Stack.Screen options={{ title: "Conversation" }} />;

  const isCreator = conversation.createdById === myId;
  const senderName = (senderId: number | null) =>
    senderId === null ? "Deleted user" : senderId === myId ? "You" : (names.get(senderId) ?? "Unknown");

  return (
    <Screen onRefresh={load}>
      <Stack.Screen options={{ title: conversationTitle(conversation, myId) }} />

      {conversation.isGroup && (
        <View style={styles.field}>
          <Text>People: {conversation.participants.map((p) => (p.id === myId ? "You" : fullName(p))).join(", ")}</Text>
          <Button
            title="Add people"
            onPress={() => router.push(`/conversations/add-people?id=${conversation.id}`)}
            secondary
          />
        </View>
      )}

      {conversation.isGroup && isCreator && (
        <View style={[styles.card, styles.field]}>
          <Field label="Group title" value={title} onChangeText={setTitle} autoCapitalize="sentences" />
          <Button title="Rename" onPress={rename} />
          <FormMessage {...renameResult} />
        </View>
      )}

      {messages.length === 0 && <Text style={chat.empty}>No messages yet. Say hello.</Text>}
      {messages.map((message) => (
        <MessageItem
          key={message.id}
          body={message.body}
          senderName={senderName(message.senderId)}
          createdAt={message.createdAt}
          isMine={message.senderId === myId}
          onEdit={(newBody) => editMessage(message.id, newBody)}
          onDelete={() => deleteMessage(message.id)}
        />
      ))}

      <View style={[styles.card, styles.field, chat.composer]}>
        <Field label="Message" value={body} onChangeText={setBody} multiline autoCapitalize="sentences" />
        <FormMessage error={sendError} />
        <Button title="Send" onPress={send} disabled={!body.trim()} />
      </View>

      {isCreator && (
        <>
          <FormMessage error={deleteError} />
          <Button title="Delete conversation" onPress={confirmDeleteConversation} danger />
        </>
      )}
    </Screen>
  );
}

const chat = StyleSheet.create({
  empty: { color: colors.muted, textAlign: "center", paddingVertical: 24 },
  composer: { marginTop: 8 },
});
