import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar } from "./avatar";
import { colors, styles } from "./form";

// One message. Holding your own message down opens a menu to edit or delete it.
export function MessageItem({
  body,
  senderName,
  time,
  showTime,
  isFirst,
  isLast,
  isMine,
  onEdit,
  onDelete,
}: {
  body: string;
  senderName: string;
  time: string;
  showTime: boolean;
  // First and last in a row of messages from the same person: the name is above the first one,
  // the avatar next to the last one
  isFirst: boolean;
  isLast: boolean;
  isMine: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  function openMenu() {
    Alert.alert("Your message", "Deleting cannot be undone.", [
      { text: "Edit", onPress: onEdit },
      { text: "Delete", style: "destructive", onPress: onDelete },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  return (
    <View style={isFirst ? bubble.first : bubble.next}>
      {showTime && <Text style={[styles.small, bubble.time]}>{time}</Text>}
      {isFirst && !isMine && <Text style={[styles.small, bubble.name]}>{senderName}</Text>}

      <View style={[bubble.row, isMine && bubble.rowMine]}>
        {!isMine && (isLast ? <Avatar name={senderName} small /> : <View style={bubble.noAvatar} />)}
        <Pressable
          // The side and colour say who sent it, which a screen reader cannot tell
          accessibilityLabel={`${isMine ? "You" : senderName}, ${time}: ${body}`}
          accessibilityHint={isMine ? "Hold to edit or delete" : undefined}
          onLongPress={isMine ? openMenu : undefined}
          style={({ pressed }) => [bubble.body, isMine && bubble.mine, pressed && isMine && bubble.pressed]}
        >
          <Text style={[bubble.text, isMine && bubble.textMine]}>{body}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Chat bubbles: your own messages on the right in blue, others on the left in light grey
const bubble = StyleSheet.create({
  first: { marginTop: 12 },
  next: { marginTop: 2 },
  time: { textAlign: "center", marginVertical: 8 },
  name: { marginLeft: 50, marginBottom: 4 },
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  rowMine: { justifyContent: "flex-end" },
  noAvatar: { width: 28 },
  body: {
    maxWidth: "75%",
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  mine: { backgroundColor: colors.primary },
  pressed: { opacity: 0.7 },
  text: { fontSize: 16, color: colors.text },
  textMine: { color: "#fff" },
});
