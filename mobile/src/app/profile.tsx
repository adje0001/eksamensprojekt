import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Button, colors, Field, FormMessage, Screen, styles } from "@/components/form";
import { errorMessage } from "@/lib/api";
import { useApi, useSession } from "@/lib/session";

export default function Profile() {
  const { signOut } = useSession();
  const call = useApi();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    call("/users/me").then((res) => {
      // 404: the account is gone, so log out (useApi already logs out on 401)
      if (res.status === 404) return signOut();
      if (!res.ok) return setError(errorMessage(res.data));
      setFirstName(res.data.firstName);
      setLastName(res.data.lastName);
      setEmail(res.data.email);
    });
  }, [call, signOut]);

  async function save() {
    setPending(true);
    setMessage(undefined);
    const res = await call("/users/me", { method: "PATCH", body: { firstName, lastName, email } });
    setPending(false);
    if (res.status === 401) return;
    if (!res.ok) return setError(errorMessage(res.data));

    setError(undefined);
    setMessage("Profile saved");
  }

  async function deleteAccount() {
    const res = await call("/users/me", { method: "DELETE" });
    if (res.status === 401) return;
    // Anything but 404 that failed: keep the user logged in and say so, never claim success
    if (!res.ok && res.status !== 404) return setError(errorMessage(res.data));

    await signOut();
    if (res.ok) Alert.alert("Account deleted");
  }

  // A last check, because deleting cannot be undone
  function confirmDelete() {
    Alert.alert("Delete your account?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: deleteAccount },
    ]);
  }

  return (
    <Screen>
      <Field
        label="First name"
        value={firstName}
        onChangeText={setFirstName}
        autoCapitalize="words"
        autoComplete="given-name"
      />
      <Field
        label="Last name"
        value={lastName}
        onChangeText={setLastName}
        autoCapitalize="words"
        autoComplete="family-name"
      />
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <FormMessage error={error} message={message} />
      <Button title="Save changes" onPress={save} disabled={pending} />
      <Button title="Log out" onPress={signOut} secondary />

      {/* The dangerous action stands apart at the bottom, so it is not pressed by mistake */}
      <View style={profile.dangerZone}>
        <Text style={styles.small}>Deleting your account removes it for good.</Text>
        <Button title="Delete account" onPress={confirmDelete} danger />
      </View>
    </Screen>
  );
}

const profile = StyleSheet.create({
  dangerZone: { marginTop: "auto", paddingTop: 24, gap: 8, borderTopWidth: 1, borderTopColor: colors.border },
});
