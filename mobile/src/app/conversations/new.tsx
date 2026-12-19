import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Button, Field, FormMessage, Screen, styles } from "@/components/form";
import { errorMessage } from "@/lib/api";
import { useApi } from "@/lib/session";
import { fullName, type PublicUser } from "@/lib/types";

// One other person makes a direct conversation, more make a group. The API checks the rules
// (a group needs a title and at least two others, the creator is added automatically).
export default function NewConversation() {
  const call = useApi();
  const [myId, setMyId] = useState<number>();
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<PublicUser[]>();
  const [selected, setSelected] = useState<PublicUser[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    call("/users/me").then((res) => res.ok && setMyId(res.data.id));
  }, [call]);

  const isGroup = selected.length > 1;
  const isSelected = (user: PublicUser) => selected.some((s) => s.id === user.id);

  async function find() {
    const res = await call(`/users?search=${encodeURIComponent(search)}`);
    if (!res.ok) return setError(errorMessage(res.data));
    // The API adds the creator itself and rejects them in participantIds, so hide them here
    setResults((res.data as PublicUser[]).filter((user) => user.id !== myId));
  }

  async function create() {
    setPending(true);
    const res = await call("/conversations", {
      method: "POST",
      body: { isGroup, participantIds: selected.map((user) => user.id), ...(isGroup && { title }) },
    });
    setPending(false);
    if (!res.ok) return setError(errorMessage(res.data));

    // Replace, so "back" from the new conversation goes to the list, not to this form
    router.replace(`/conversations/${res.data.id}`);
  }

  return (
    <Screen>
      <Field label="Find people" value={search} onChangeText={setSearch} placeholder="Name or email" onSubmitEditing={find} returnKeyType="search" />
      <Button title="Search" onPress={find} />
      {results?.length === 0 && <Text>No users found.</Text>}
      {results?.map((user) => (
        <View key={user.id} style={styles.row}>
          <Text>{fullName(user)}</Text>
          <Text
            style={styles.textButton}
            accessibilityRole="button"
            accessibilityLabel={`Add ${fullName(user)}`}
            disabled={isSelected(user)}
            onPress={() => setSelected([...selected, user])}
          >
            {isSelected(user) ? "Added" : "Add"}
          </Text>
        </View>
      ))}

      <Text style={styles.heading}>With</Text>
      {selected.length === 0 && <Text>Nobody yet. Search and add someone above.</Text>}
      {selected.map((user) => (
        <View key={user.id} style={styles.row}>
          <Text>{fullName(user)}</Text>
          <Text
            style={styles.textButton}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${fullName(user)}`}
            onPress={() => setSelected(selected.filter((s) => s.id !== user.id))}
          >
            Remove
          </Text>
        </View>
      ))}
      {isGroup && <Field label="Group title" value={title} onChangeText={setTitle} autoCapitalize="sentences" />}
      <FormMessage error={error} />
      <Button
        title={isGroup ? "Create group" : "Start conversation"}
        onPress={create}
        disabled={pending || selected.length === 0}
      />
    </Screen>
  );
}
