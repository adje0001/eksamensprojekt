import { router } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { Button, Field, FormMessage, Screen, styles } from "@/components/form";
import { api, errorMessage } from "@/lib/api";

export default function Signup() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit() {
    setPending(true);
    // The API checks every rule (password length, matching passwords, unique email)
    const res = await api("/auth/signup", {
      method: "POST",
      body: { firstName, lastName, email, password, confirmPassword },
    });
    setPending(false);
    if (!res.ok) return setError(errorMessage(res.data));

    router.replace({ pathname: "/login", params: { created: "1" } });
  }

  return (
    <Screen>
      <Text style={styles.heading}>Create an account</Text>
      <Text style={styles.intro}>Then you can start chatting.</Text>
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
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
      <Field
        label="Confirm password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      <FormMessage error={error} />
      <Button title="Sign up" onPress={submit} disabled={pending} />
    </Screen>
  );
}
