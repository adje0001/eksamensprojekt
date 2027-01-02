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
// can pull down to load again.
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
  secondary,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, danger && styles.danger, secondary && styles.secondary, disabled && styles.disabled]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text>
    </Pressable>
  );
}

// The same colours as the web app (web/app/globals.css), so the two apps look alike
export const colors = {
  background: "#ffffff", // white
  surface: "#f4f4f5", // zinc-100
  border: "#e4e4e7", // zinc-200
  text: "#18181b", // zinc-900
  muted: "#71717a", // zinc-500
  primary: "#2563eb", // blue-600: buttons and your own messages
  primarySoft: "#dbeafe", // blue-100: avatars
  danger: "#dc2626", // red-600
  success: "#15803d", // green-700, dark enough to read as small text
};

export const styles = StyleSheet.create({
  screen: { flexGrow: 1, gap: 14, padding: 20, backgroundColor: colors.background },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: "600", color: colors.text },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
  },
  error: { color: colors.danger },
  message: { color: colors.success },
  button: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  danger: { backgroundColor: colors.danger },
  secondary: { backgroundColor: colors.surface },
  secondaryText: { color: colors.text },
  disabled: { opacity: 0.4 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  link: { color: colors.muted, textAlign: "center", paddingVertical: 8 },
  textButton: { color: colors.primary, fontSize: 16, fontWeight: "600" },
  intro: { fontSize: 16, color: colors.muted },
  heading: { fontSize: 22, fontWeight: "700", color: colors.text },
  small: { fontSize: 12, color: colors.muted },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  person: { flexDirection: "row", alignItems: "center", gap: 12 },
  personName: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.text },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  // Stands apart at the bottom, so it is not pressed by mistake
  dangerZone: { marginTop: "auto", paddingTop: 24, gap: 8, borderTopWidth: 1, borderTopColor: colors.border },
});
