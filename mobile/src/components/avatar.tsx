import { StyleSheet, Text, View } from "react-native";
import { colors } from "./form";

// The first letter in a circle. Decoration only, hidden from screen readers: the name is written next to it.
export function Avatar({ name, small }: { name: string; small?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[avatar.circle, small && avatar.small]}
    >
      <Text style={[avatar.letter, small && avatar.smallLetter]}>{name[0].toUpperCase()}</Text>
    </View>
  );
}

const avatar = StyleSheet.create({
  circle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  small: { width: 28, height: 28, borderRadius: 14 },
  letter: { color: colors.primary, fontSize: 18, fontWeight: "700" },
  smallLetter: { fontSize: 12 },
});
