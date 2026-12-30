import { router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { IdeaList } from '@/components/idea-list';
import { PeopleSheet, SettingsSheet } from '@/components/plan-sheets';
import { Button, Dashes, Line, Screen, TextButton, Title, Txt } from '@/components/ui';
import { count, usePlans, wanted } from '@/lib/plans';

export default function PlanPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, plans, ideas } = usePlans();
  const [sheet, setSheet] = useState<'people' | 'settings' | null>(null);
  const plan = plans.find((p) => p.id === id);

  if (!plan) {
    return (
      <Screen tab>
        <Title>Not here</Title>
        <Txt style={styles.center}>This plan was deleted, or you are not in it any more.</Txt>
        <Button label="See my plans" onPress={() => router.navigate('/plans')} />
      </Screen>
    );
  }

  const inside = ideas.filter((idea) => idea.planId === id);
  const top = inside.reduce<(typeof inside)[0] | null>(
    (best, idea) => (wanted(idea) > (best ? wanted(best) : 0) ? idea : best),
    null,
  );
  const names = plan.people.map((p) => (p.id === me ? 'You' : p.name)).join(', ');
  const hint = plan.canEdit ? 'Tap Add with the first thing you think of.' : 'Only people who can add can start it.';

  return (
    <Screen tab>
      <Head>
        <title>{`${plan.name} | Itergo`}</title>
      </Head>
      <View>
        <View style={styles.top}>
          <TextButton label="Back" onPress={() => router.navigate('/plans')} />
          {plan.myRole === 'host' && (
            <TextButton label="Settings" onPress={() => setSheet('settings')} />
          )}
        </View>
        <Title>{plan.name}</Title>
        {plan.archived && (
          <Txt quiet style={styles.center}>
            Put away. You can read it but not change it.
          </Txt>
        )}
      </View>
      <Dashes />
      <Pressable
        role="button"
        aria-label={`People and PIN. ${names}`}
        onPress={() => setSheet('people')}
        style={({ pressed }) => pressed && styles.dim}>
        <Line left="People" right={names} />
        {plan.pin && !plan.archived && <Line left="PIN" right={plan.pin} />}
      </Pressable>
      <Dashes />
      {inside.length > 0 ? (
        <>
          <IdeaList ideas={inside} />
          <Dashes />
          <View>
            <Line bold left="Total" right={count(inside.length, 'place')} />
            {top && <Line left="Most wanted" right={top.name} />}
          </View>
        </>
      ) : (
        <View style={styles.none}>
          <Txt bold size={18}>
            Nothing here yet
          </Txt>
          <Txt style={styles.center}>{hint}</Txt>
        </View>
      )}
      {sheet === 'people' && <PeopleSheet plan={plan} onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet plan={plan} onClose={() => setSheet(null)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  center: { textAlign: 'center' },
  none: { alignItems: 'center', gap: 8, paddingVertical: 32 },
  dim: { opacity: 0.6 },
});
