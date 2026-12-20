import { useState, type ReactNode } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

// Parts shared by the screens

// The iOS header is see-through and the screen starts behind it. "automatic" moves the content
// down below the header, so the first field is not hidden under it. With onRefresh the user
// can pull down to load again (there are no realtime updates in the app yet).
export function Screen({ children, onRefresh }: { children: ReactNode; onRefresh?: () => Promise<void> }) {
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    await onRefresh?.();
    setRefreshing(false);
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh && <RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      {children}
    </ScrollView>
  );
}

export function Field({ label, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} autoCapitalize="none" style={styles.input} {...props} />
    </View>
  );
}

export function FormMessage({ error, message }: { error?: string; message?: string }) {
  if (error) return <Text style={styles.error}>{error}</Text>;
  if (message) return <Text style={styles.message}>{message}</Text>;
  return null;
}

export function Button({
  title,
  onPress,
  disabled,
  danger,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, danger && styles.danger, disabled && styles.disabled]}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  screen: { flexGrow: 1, gap: 12, padding: 24 },
  field: { gap: 4 },
  label: { fontSize: 14, fontWeight: "500" },
  input: { borderWidth: 1, borderColor: "#a1a1aa", borderRadius: 6, padding: 10, fontSize: 16 },
  error: { color: "#dc2626" },
  message: { color: "#16a34a" },
  button: { backgroundColor: "#18181b", borderRadius: 6, padding: 12, alignItems: "center" },
  danger: { backgroundColor: "#dc2626" },
  disabled: { opacity: 0.5 },
  buttonText: { color: "#fff", fontWeight: "600" },
  link: { textDecorationLine: "underline", textAlign: "center" },
  textButton: { textDecorationLine: "underline" },
  heading: { fontSize: 18, fontWeight: "600" },
  small: { fontSize: 12, color: "#71717a" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  card: { borderWidth: 1, borderColor: "#d4d4d8", borderRadius: 6, padding: 12, gap: 6 },
  mine: { alignSelf: "flex-end", backgroundColor: "#f4f4f5" },
});
