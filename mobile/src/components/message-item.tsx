import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { Field, FormMessage, styles } from "./form";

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
    <View style={[styles.card, isMine && styles.mine]}>
      <Text style={styles.small}>
        {senderName} · {formatTime(createdAt)}
      </Text>

      {editing ? (
        <>
          <Field label="Edit message" value={draft} onChangeText={setDraft} multiline autoCapitalize="sentences" />
          <View style={styles.row}>
            <Text style={styles.textButton} accessibilityRole="button" onPress={save}>
              Save
            </Text>
            <Text style={styles.textButton} accessibilityRole="button" onPress={() => setEditing(false)}>
              Cancel
            </Text>
          </View>
        </>
      ) : (
        <Text>{body}</Text>
      )}

      {isMine && !editing && (
        <View style={styles.row}>
          <Text
            style={styles.textButton}
            accessibilityRole="button"
            onPress={() => {
              setDraft(body);
              setEditing(true);
            }}
          >
            Edit
          </Text>
          <Text style={[styles.textButton, styles.error]} accessibilityRole="button" onPress={confirmDelete}>
            Delete
          </Text>
        </View>
      )}
      <FormMessage error={error} />
    </View>
  );
}
