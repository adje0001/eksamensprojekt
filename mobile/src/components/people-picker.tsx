import { useState } from "react";
import { Text, View } from "react-native";
import { Avatar } from "@/components/avatar";
import { Button, Field, FormMessage, styles } from "@/components/form";
import { errorMessage } from "@/lib/api";
import { useApi } from "@/lib/session";
import { fullName, type PublicUser } from "@/lib/types";

// "Find people": search users and pick some, with the picked ones listed below under `heading`.
// Used by "New conversation" and "Add people". hiddenIds are never shown in the results
// (the current user, or people already in the group).
export function PeoplePicker({
  hiddenIds,
  selected,
  onChange,
  heading,
}: {
  hiddenIds: (number | undefined)[];
  selected: PublicUser[];
  onChange: (selected: PublicUser[]) => void;
  heading: string;
}) {
  const call = useApi();
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<PublicUser[]>();
  const [error, setError] = useState<string>();

  const isSelected = (user: PublicUser) => selected.some((s) => s.id === user.id);
  // Filtered when rendering, so people that become hidden later disappear from old results too
  const shown = results?.filter((user) => !hiddenIds.includes(user.id));

  async function find() {
    const res = await call(`/users?search=${encodeURIComponent(search)}`);
    if (!res.ok) return setError(errorMessage(res.data));
    setError(undefined);
    setResults(res.data);
  }

  return (
    <>
      <Field
        label="Find people"
        value={search}
        onChangeText={setSearch}
        placeholder="Name or email"
        onSubmitEditing={find}
        returnKeyType="search"
      />
      <Button title="Search" onPress={find} secondary />
      <FormMessage error={error} />
      {shown?.length === 0 && <Text style={styles.intro}>No users found.</Text>}
      {shown?.map((user) => (
        <View key={user.id} style={styles.person}>
          <Avatar name={fullName(user)} />
          <Text style={styles.personName}>{fullName(user)}</Text>
          <Text
            style={[styles.textButton, isSelected(user) && styles.disabled]}
            accessibilityRole="button"
            accessibilityLabel={`Add ${fullName(user)}`}
            disabled={isSelected(user)}
            onPress={() => onChange([...selected, user])}
          >
            {isSelected(user) ? "Added" : "Add"}
          </Text>
        </View>
      ))}

      <Text style={styles.heading}>{heading}</Text>
      {selected.length === 0 && <Text style={styles.intro}>Nobody yet. Search and add someone above.</Text>}
      {selected.map((user) => (
        <View key={user.id} style={styles.person}>
          <Avatar name={fullName(user)} />
          <Text style={styles.personName}>{fullName(user)}</Text>
          <Text
            style={styles.textButton}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${fullName(user)}`}
            onPress={() => onChange(selected.filter((s) => s.id !== user.id))}
          >
            Remove
          </Text>
        </View>
      ))}
    </>
  );
}
