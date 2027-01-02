import { Link, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { Button, Field, FormMessage, Screen, styles } from "@/components/form";
import { api, errorMessage } from "@/lib/api";
import { useSession } from "@/lib/session";

export default function Login() {
  const { signIn } = useSession();
  // Set by the signup screen after a new account is created
  const { created } = useLocalSearchParams<{ created?: string }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit() {
    setPending(true);
    const res = await api("/auth/login", { method: "POST", body: { email, password } });
    setPending(false);
    if (!res.ok) return setError(errorMessage(res.data));

    await signIn(res.data.accessToken);
    // Go to the start screen as a normal navigation, so it is focused and loads its data
    router.replace("/");
  }

  return (
    <Screen>
      <Text style={styles.heading}>Welcome back</Text>
      <Text style={styles.intro}>Log in to see your conversations.</Text>
      <FormMessage message={created ? "Account created. Log in." : undefined} />
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
      />
      <FormMessage error={error} />
      <Button title="Log in" onPress={submit} disabled={pending} />
      <Link href="/signup" style={styles.link}>
        No account? <Text style={styles.textButton}>Sign up</Text>
      </Link>
    </Screen>
  );
}
