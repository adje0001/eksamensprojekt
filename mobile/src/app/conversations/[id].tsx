import { Link, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, FormMessage, Screen, styles } from "@/components/form";
import { MessageItem } from "@/components/message-item";
import { errorMessage } from "@/lib/api";
import { useApi, useRealtime } from "@/lib/session";
import { conversationTitle, fullName, type Conversation, type Message, type PublicUser } from "@/lib/types";

// A pause this long starts a new block with the time above it (same as the web app)
const PAUSE_MS = 15 * 60 * 1000;

const formatTime = (date: string) =>
  new Date(date).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const call = useApi();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [myId, setMyId] = useState<number>();
  const [conversation, setConversation] = useState<Conversation>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [names, setNames] = useState(new Map<number, string>());
  const [loadError, setLoadError] = useState<string>();

  const [body, setBody] = useState("");
  // Set while an old message is edited. Kept apart from body, so a half-written message is not lost.
  const [editing, setEditing] = useState<{ id: string; body: string }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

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
    setMessages(loaded);
    setNames(new Map(found.map((user) => [user.id, fullName(user)])));
  }, [call, id]);

  // New, edited and deleted messages from others show by themselves
  useRealtime(load);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Sends the new message, or saves the one being edited
  async function submit() {
    setPending(true);
    const res = editing
      ? await call(`/conversations/${id}/messages/${editing.id}`, { method: "PATCH", body: { body: editing.body } })
      : await call(`/conversations/${id}/messages`, { method: "POST", body: { body } });
    setPending(false);
    // Keep the text on an error, so the user does not lose what they wrote
    if (!res.ok) return setError(errorMessage(res.data));
    setError(undefined);
    if (editing) setEditing(undefined);
    else setBody("");
    await load();
  }

  async function deleteMessage(messageId: string) {
    const res = await call(`/conversations/${id}/messages/${messageId}`, { method: "DELETE" });
    if (!res.ok) return setError(errorMessage(res.data));
    setError(undefined);
    await load();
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

  const senderName = (senderId: number | null) =>
    senderId === null ? "Deleted user" : (names.get(senderId) ?? "Unknown");

  // Messages in a row from the same person are shown close together as one group
  const startsBlock = (i: number) =>
    i === 0 || Date.parse(messages[i].createdAt) - Date.parse(messages[i - 1].createdAt) > PAUSE_MS;
  const startsGroup = (i: number) => startsBlock(i) || messages[i].senderId !== messages[i - 1].senderId;

  const items = messages.map((message, i) => ({
    message,
    showTime: startsBlock(i),
    isFirst: startsGroup(i),
    isLast: i === messages.length - 1 || startsGroup(i + 1),
  }));
  const text = editing ? editing.body : body;

  return (
    // Moves the message field up together with the keyboard. React Native's own version only hears
    // about the keyboard afterwards, so the field lagged behind. The space for the home indicator
    // (insets.bottom) is hidden behind the keyboard then, so it is not added twice.
    <KeyboardAvoidingView
      behavior="translate-with-padding"
      keyboardVerticalOffset={headerHeight - insets.bottom}
      style={chat.container}
    >
      <Stack.Screen
        options={{
          title: conversationTitle(conversation, myId),
          // A direct conversation the user did not create has nothing to show there
          headerRight: () =>
            (conversation.isGroup || conversation.createdById === myId) && (
              <Link href={`/conversations/details?id=${conversation.id}`} style={styles.textButton}>
                Details
              </Link>
            ),
        }}
      />

      {messages.length === 0 ? (
        <View style={chat.empty}>
          <Text style={{ color: colors.muted }}>No messages yet. Say hello.</Text>
        </View>
      ) : (
        // inverted: the list starts at the bottom, with the newest message first in its data
        <FlatList
          inverted
          data={items.reverse()}
          keyExtractor={(item) => item.message.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={chat.list}
          renderItem={({ item: { message, ...position } }) => (
            <MessageItem
              {...position}
              body={message.body}
              senderName={senderName(message.senderId)}
              time={formatTime(message.createdAt)}
              isMine={message.senderId === myId}
              onEdit={() => {
                setEditing({ id: message.id, body: message.body });
                input.current?.focus();
              }}
              onDelete={() => deleteMessage(message.id)}
            />
          )}
        />
      )}

      <View style={[chat.composer, { paddingBottom: insets.bottom + 8 }]}>
        <FormMessage error={error} />
        {editing && (
          <View style={styles.row}>
            <Text style={styles.small}>Editing your message</Text>
            <Text style={styles.textButton} accessibilityRole="button" onPress={() => setEditing(undefined)}>
              Cancel
            </Text>
          </View>
        )}
        <View style={chat.inputRow}>
          <TextInput
            ref={input}
            accessibilityLabel={editing ? "Edit message" : "Message"}
            placeholder="Write a message"
            placeholderTextColor={colors.muted}
            value={text}
            onChangeText={(value) => (editing ? setEditing({ ...editing, body: value }) : setBody(value))}
            multiline
            style={chat.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={editing ? "Save" : "Send"}
            onPress={submit}
            disabled={pending || !text.trim()}
            style={[styles.roundButton, (pending || !text.trim()) && styles.disabled]}
          >
            <SymbolView
              name={editing ? { ios: "checkmark", android: "check" } : { ios: "arrow.up", android: "arrow_upward" }}
              tintColor="#fff"
              size={20}
            />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const chat = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  empty: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { paddingHorizontal: 12, paddingVertical: 12 },
  composer: { paddingHorizontal: 12, paddingTop: 8, gap: 8, borderTopWidth: 1, borderTopColor: colors.border },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    // iOS reads paddingTop, not paddingVertical, in a multiline field
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 16,
    color: colors.text,
  },
});
