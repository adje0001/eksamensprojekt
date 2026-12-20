import { Link, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { FormMessage, Screen, styles } from "@/components/form";
import { errorMessage } from "@/lib/api";
import { useApi, useSession } from "@/lib/session";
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

  // Load again each time the screen is shown, e.g. after creating or deleting a conversation
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Screen onRefresh={load}>
      {user && (
        <Text>
          Logged in as {user.firstName} {user.lastName}
        </Text>
      )}
      <View style={styles.row}>
        <Link href="/profile" style={styles.textButton}>
          Edit profile
        </Link>
        <Text style={styles.textButton} accessibilityRole="button" onPress={signOut}>
          Log out
        </Text>
      </View>
      <FormMessage error={error} />

      <View style={styles.row}>
        <Text style={styles.heading}>Conversations</Text>
        <Link href="/conversations/new" style={styles.textButton}>
          New conversation
        </Link>
      </View>
      {conversations?.length === 0 && <Text>No conversations yet.</Text>}
      {conversations?.map((conversation) => (
        <Link key={conversation.id} href={`/conversations/${conversation.id}`} style={styles.card}>
          <Text>{conversationTitle(conversation)}</Text>
          <Text style={styles.small}> · {conversation.isGroup ? "Group" : "Direct"}</Text>
        </Link>
      ))}
    </Screen>
  );
}
