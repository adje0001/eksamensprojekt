import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Text, View } from "react-native";
import { Avatar } from "@/components/avatar";
import { Button, Field, FormMessage, Screen, styles } from "@/components/form";
import { errorMessage } from "@/lib/api";
import { useApi } from "@/lib/session";
import { fullName, type Conversation } from "@/lib/types";

// The things people rarely do in a conversation, opened from its header with ?id=<conversation id>:
// see who is in it, add people, rename it and delete it. The API checks who may do what.
export default function ConversationDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const call = useApi();
  const [myId, setMyId] = useState<number>();
  const [conversation, setConversation] = useState<Conversation>();
  const [title, setTitle] = useState("");
  const [loadError, setLoadError] = useState<string>();
  const [renameResult, setRenameResult] = useState<{ error?: string; message?: string }>({});
  const [deleteError, setDeleteError] = useState<string>();

  const load = useCallback(async () => {
    const [me, conv] = await Promise.all([call("/users/me"), call(`/conversations/${id}`)]);
    if (!me.ok || !conv.ok) return setLoadError(errorMessage((conv.ok ? me : conv).data));
    setLoadError(undefined);
    setMyId(me.data.id);
    setConversation(conv.data);
    setTitle(conv.data.title ?? "");
  }, [call, id]);

  // Load again when the user comes back from "Add people"
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function rename() {
    const res = await call(`/conversations/${id}`, { method: "PATCH", body: { title } });
    setRenameResult(res.ok ? { message: "Title saved" } : { error: errorMessage(res.data) });
  }

  // Deletes every message for every participant, and cannot be undone
  function confirmDelete() {
    Alert.alert("Delete this conversation for everyone?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const res = await call(`/conversations/${id}`, { method: "DELETE" });
          if (!res.ok) return setDeleteError(errorMessage(res.data));
          // Past the conversation, which no longer exists, to the list
          router.dismissTo("/");
        },
      },
    ]);
  }

  if (!conversation) {
    return (
      <Screen onRefresh={load}>
        <FormMessage error={loadError} />
      </Screen>
    );
  }

  const isCreator = conversation.createdById === myId;

  return (
    <Screen onRefresh={load}>
      <FormMessage error={loadError} />

      {conversation.isGroup && isCreator && (
        <>
          <Field label="Group title" value={title} onChangeText={setTitle} autoCapitalize="sentences" />
          <FormMessage {...renameResult} />
          <Button title="Rename" onPress={rename} disabled={!title.trim()} />
        </>
      )}

      {conversation.isGroup && (
        <>
          <Text style={styles.heading}>People</Text>
          {conversation.participants.map((person) => (
            <View key={person.id} style={styles.person}>
              <Avatar name={fullName(person)} />
              <Text style={styles.personName}>{person.id === myId ? "You" : fullName(person)}</Text>
            </View>
          ))}
          <Button title="Add people" onPress={() => router.push(`/conversations/add-people?id=${id}`)} secondary />
          {!isCreator && <Text style={styles.small}>Only the person who created the group can rename it.</Text>}
        </>
      )}

      {isCreator && (
        <View style={styles.dangerZone}>
          <FormMessage error={deleteError} />
          <Text style={styles.small}>Deleting removes the conversation for everyone in it.</Text>
          <Button title="Delete conversation" onPress={confirmDelete} danger />
        </View>
      )}
    </Screen>
  );
}
