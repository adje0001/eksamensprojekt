import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { colors, Field, FormMessage, styles } from "./form";

// Answers undefined when it worked, or the error to show
type Action = () => Promise<string | undefined>;

const formatTime = (date: string) =>
  new Date(date).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });

// One message. The sender can edit it in place or delete it.
export function MessageItem({
  body,
  senderName,
  createdAt,
  isMine,
  onEdit,
  onDelete,
}: {
  body: string;
  senderName: string;
  createdAt: string;
  isMine: boolean;
  onEdit: (body: string) => ReturnType<Action>;
  onDelete: Action;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(body);
  const [error, setError] = useState<string>();

  async function save() {
    const result = await onEdit(draft);
    setError(result);
    if (!result) setEditing(false);
  }

  function confirmDelete() {
    Alert.alert("Delete this message?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => setError(await onDelete()) },
    ]);
  }

  return (
    <View style={[bubble.wrapper, isMine && bubble.wrapperMine]}>
      <Text style={styles.small}>
        {senderName} · {formatTime(createdAt)}
      </Text>

      {editing ? (
        <View style={[styles.card, bubble.editing]}>
          <Field label="Edit message" value={draft} onChangeText={setDraft} multiline autoCapitalize="sentences" />
          <View style={styles.row}>
            <Text style={styles.textButton} accessibilityRole="button" onPress={save}>
              Save
            </Text>
            <Text style={styles.textButton} accessibilityRole="button" onPress={() => setEditing(false)}>
              Cancel
            </Text>
          </View>
        </View>
      ) : (
        <View style={[bubble.body, isMine && styles.mine]}>
          <Text style={[bubble.text, isMine && bubble.textMine]}>{body}</Text>
        </View>
      )}

      {isMine && !editing && (
        <View style={bubble.actions}>
          <Text
            style={styles.small}
            accessibilityRole="button"
            onPress={() => {
              setDraft(body);
              setEditing(true);
            }}
          >
            Edit
          </Text>
          <Text style={[styles.small, styles.error]} accessibilityRole="button" onPress={confirmDelete}>
            Delete
          </Text>
        </View>
      )}
      <FormMessage error={error} />
    </View>
  );
}

// Chat bubbles: your own messages on the right in dark, others on the left in light grey
const bubble = StyleSheet.create({
  wrapper: { alignSelf: "flex-start", maxWidth: "80%", gap: 4 },
  wrapperMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  body: { backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  text: { fontSize: 16, color: colors.text },
  textMine: { color: "#fff" },
  editing: { alignSelf: "stretch", minWidth: 260 },
  actions: { flexDirection: "row", gap: 16 },
});
