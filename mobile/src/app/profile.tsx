import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { Button, Field, FormMessage, Screen } from "@/components/form";
import { api, errorMessage } from "@/lib/api";
import { useSession } from "@/lib/session";

export default function Profile() {
  const { token, signOut } = useSession();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api("/users/me", { token }).then((res) => {
      if (res.status === 401 || res.status === 404) return signOut();
      if (!res.ok) return setError(errorMessage(res.data));
      setFirstName(res.data.firstName);
      setLastName(res.data.lastName);
      setEmail(res.data.email);
    });
  }, [token, signOut]);

  async function save() {
    setPending(true);
    setMessage(undefined);
    const res = await api("/users/me", { method: "PATCH", body: { firstName, lastName, email }, token });
    setPending(false);
    if (res.status === 401) return signOut();
    if (!res.ok) return setError(errorMessage(res.data));

    setError(undefined);
    setMessage("Profile saved");
  }

  async function deleteAccount() {
    const res = await api("/users/me", { method: "DELETE", token });
    // Anything but 401/404 that failed: keep the user logged in and say so, never claim success
    if (!res.ok && res.status !== 401 && res.status !== 404) return setError(errorMessage(res.data));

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
      <Field label="First name" value={firstName} onChangeText={setFirstName} autoCapitalize="words" autoComplete="given-name" />
      <Field label="Last name" value={lastName} onChangeText={setLastName} autoCapitalize="words" autoComplete="family-name" />
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <FormMessage error={error} message={message} />
      <Button title="Save changes" onPress={save} disabled={pending} />
      <Button title="Delete account" onPress={confirmDelete} danger />
    </Screen>
  );
}
