import { Link, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar } from "@/components/avatar";
import { colors, FormMessage, Screen, styles } from "@/components/form";
import { errorMessage } from "@/lib/api";
import { useApi, useRealtime, useSession } from "@/lib/session";
import { conversationTitle, type Conversation, type CurrentUser } from "@/lib/types";

// Start screen: who is logged in and their conversations
export default function Home() {
  const { signOut } = useSession();
  const call = useApi();
  const [user, setUser] = useState<CurrentUser>();
  const [conversations, setConversations] = useState<Conversation[]>();
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    const [me, list] = await Promise.all([call("/users/me"), call("/conversations")]);
    // 404: the account is gone, so log out (useApi already logs out on 401)
    if (me.status === 404) return signOut();
    if (!me.ok || !list.ok) return setError(errorMessage(me.ok ? list.data : me.data));
    setError(undefined);
    setUser(me.data);
    setConversations(list.data);
  }, [call, signOut]);

  // A new conversation or message from someone else shows right away
  useRealtime(load);

  // Load again each time the screen is shown, e.g. after creating or deleting a conversation
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Screen onRefresh={load}>
      {user && (
        <Text style={styles.small}>
          Logged in as {user.firstName} {user.lastName}
        </Text>
      )}
      <FormMessage error={error} />

      <View style={styles.row}>
        <Text style={styles.heading}>Conversations</Text>
        <Link href="/conversations/new" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="New conversation" style={styles.roundButton}>
            <SymbolView name={{ ios: "plus", android: "add" }} tintColor="#fff" size={22} />
          </Pressable>
        </Link>
      </View>

      {conversations?.length === 0 && <Text style={home.empty}>No conversations yet.</Text>}
      {conversations?.map((conversation) => {
        const title = conversationTitle(conversation, user?.id);
        return (
          <Link key={conversation.id} href={`/conversations/${conversation.id}`} asChild>
            <Pressable style={home.item}>
              <Avatar name={title} />
              <View style={home.itemText}>
                <Text style={home.title} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={styles.small}>{conversation.isGroup ? "Group" : "Direct"}</Text>
              </View>
            </Pressable>
          </Link>
        );
      })}
    </Screen>
  );
}

const home = StyleSheet.create({
  empty: { color: colors.muted, textAlign: "center", paddingVertical: 24 },
  item: { ...styles.person, paddingVertical: 4 },
  itemText: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: "600", color: colors.text },
});
