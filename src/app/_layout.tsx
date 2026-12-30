import { NotoSansMono_400Regular } from '@expo-google-fonts/noto-sans-mono/400Regular';
import { NotoSansMono_700Bold } from '@expo-google-fonts/noto-sans-mono/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator } from 'react-native';

import { Screen } from '@/components/ui';
import { SessionProvider, useSession } from '@/lib/session';
import { ink } from '@/theme';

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
  const [fontsReady, fontProblem] = useFonts({ NotoSansMono_400Regular, NotoSansMono_700Bold });

  if (loading || !(fontsReady || fontProblem)) {
    return (
      <Screen>
        <ActivityIndicator aria-label="Loading" color={ink} />
      </Screen>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" options={{ title: 'Sign in | Itergo' }} />
        <Stack.Screen name="sign-up" options={{ title: 'Sign up | Itergo' }} />
      </Stack.Protected>
    </Stack>
  );
}
