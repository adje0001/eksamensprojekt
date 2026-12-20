import { SplashScreen, Stack } from "expo-router";
import { useEffect } from "react";
import { SessionProvider, useSession } from "@/lib/session";

// Keep the splash screen up until we know whether a token is stored
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SessionProvider>
      <RootNavigator />
    </SessionProvider>
  );
}

// Logged out, only login and signup exist. Logged in, only the app screens exist.
// When the token changes, Expo Router moves to the first screen the user may see.
function RootNavigator() {
  const { token, isLoading } = useSession();

  useEffect(() => {
    if (!isLoading) SplashScreen.hide();
  }, [isLoading]);

  // Until the stored token is read, the splash screen is still up. Showing the screens now
  // would first open login and then jump to the start screen.
  if (isLoading) return null;

  return (
    <Stack>
      <Stack.Protected guard={!!token}>
        <Stack.Screen name="index" options={{ title: "Chat app" }} />
        <Stack.Screen name="profile" options={{ title: "Edit profile" }} />
        <Stack.Screen name="conversations/new" options={{ title: "New conversation" }} />
        <Stack.Screen name="conversations/[id]" options={{ title: "Conversation" }} />
      </Stack.Protected>
      <Stack.Protected guard={!token}>
        <Stack.Screen name="login" options={{ title: "Log in" }} />
        <Stack.Screen name="signup" options={{ title: "Sign up" }} />
      </Stack.Protected>
    </Stack>
  );
}
