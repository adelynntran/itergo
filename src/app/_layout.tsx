import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator } from 'react-native';

import { Screen } from '@/components/ui';
import { SessionProvider, useSession } from '@/lib/session';

export default function Layout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Screens />
    </SessionProvider>
  );
}

function Screens() {
  const { session, loading } = useSession();

  if (loading) {
    return (
      <Screen>
        <ActivityIndicator aria-label="Loading" />
      </Screen>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="index" options={{ title: 'Itergo' }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" options={{ title: 'Sign in | Itergo' }} />
        <Stack.Screen name="sign-up" options={{ title: 'Sign up | Itergo' }} />
      </Stack.Protected>
    </Stack>
  );
}
