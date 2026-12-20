import { Link } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { Button, FormMessage, Screen, styles } from "@/components/form";
import { api, errorMessage } from "@/lib/api";
import { useSession } from "@/lib/session";
import type { CurrentUser } from "@/lib/types";

// Start screen: who is logged in. Conversations come in the next PR.
export default function Home() {
  const { token, signOut } = useSession();
  const [user, setUser] = useState<CurrentUser>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    api("/users/me", { token }).then((res) => {
      // 401: the token expired. 404: the account is gone. Either way, log out.
      if (res.status === 401 || res.status === 404) return signOut();
      if (!res.ok) return setError(errorMessage(res.data));
      setUser(res.data);
    });
  }, [token, signOut]);

  return (
    <Screen>
      {user && (
        <Text>
          Logged in as {user.firstName} {user.lastName}
        </Text>
      )}
      <FormMessage error={error} />
      <Link href="/profile" style={styles.link}>
        Edit profile
      </Link>
      <Button title="Log out" onPress={signOut} />
    </Screen>
  );
}
