import { usePathname } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddSheet } from '@/components/add-sheet';
import { IdeaSheet } from '@/components/idea-sheet';
import { OpenIdea } from '@/components/open-idea';
import { Button, Problem, Screen, TextButton, Txt } from '@/components/ui';
import { PlansProvider, usePlans } from '@/lib/plans';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { ink, maxWidth, paper } from '@/theme';

export default function AppLayout() {
  const { session } = useSession();
  if (!session) return null;
  return (
    <PlansProvider key={session.user.id} me={session.user.id}>
      <App />
    </PlansProvider>
  );
}

function App() {
  const { ready, problem, refresh } = usePlans();
  const [adding, setAdding] = useState(false);
  const [ideaId, setIdeaId] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const planId = usePathname().match(/^\/plans\/(.+)/)?.[1] ?? null;

  if (!ready) {
    return (
      <Screen>
        {problem ? (
          <>
            <Problem>{problem}</Problem>
            <Button label="Try again" onPress={refresh} />
            <TextButton
              label="Sign out"
              onPress={() => supabase.auth.signOut({ scope: 'local' })}
            />
          </>
        ) : (
          <ActivityIndicator aria-label="Loading" color={ink} />
        )}
      </Screen>
    );
  }

  return (
    <OpenIdea value={setIdeaId}>
      <Tabs style={styles.page}>
        <TabSlot style={styles.slot} />
        {problem && (
          <View style={styles.problem}>
            <View style={styles.shrink}>
              <Problem>{problem}</Problem>
            </View>
            <TextButton label="Try again" onPress={refresh} />
          </View>
        )}
        <TabList style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
          <TabTrigger name="saved" href="/" asChild>
            <Tab>Saved</Tab>
          </TabTrigger>
          <TabTrigger name="map" href="/map" asChild>
            <Tab>Map</Tab>
          </TabTrigger>
          <TabTrigger name="plans" href="/plans" asChild>
            <Tab>Plans</Tab>
          </TabTrigger>
          <View style={styles.add}>
            <Button label="Add" onPress={() => setAdding(true)} />
          </View>
        </TabList>
      </Tabs>
      {adding && <AddSheet planId={planId} onClose={() => setAdding(false)} />}
      {ideaId && <IdeaSheet key={ideaId} id={ideaId} onClose={() => setIdeaId(null)} />}
    </OpenIdea>
  );
}

type TabProps = PressableProps & { children: string; isFocused?: boolean };

function Tab({ children, isFocused, ...props }: TabProps) {
  return (
    <Pressable {...props} role="tab" aria-selected={!!isFocused} style={styles.tab}>
      <Txt bold={isFocused} size={17} style={isFocused && styles.here}>
        {children}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  slot: { flex: 1, minHeight: 0 },
  bar: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 4,
    width: '100%',
    maxWidth,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: 1.5,
    borderColor: ink,
  },
  tab: { minHeight: 52, paddingHorizontal: 8, justifyContent: 'center' },
  here: { textDecorationLine: 'underline' },
  add: { width: 84, marginLeft: 'auto' },
  problem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
    maxWidth,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  shrink: { flexShrink: 1 },
});
