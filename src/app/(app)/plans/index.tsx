import { router } from 'expo-router';
import Head from 'expo-router/head';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { JoinSheet, StartSheet } from '@/components/plan-sheets';
import { Button, Dashes, Line, Screen, Title, Txt } from '@/components/ui';
import { usePlans, type Plan } from '@/lib/plans';

export default function Plans() {
  const { plans } = usePlans();
  const [sheet, setSheet] = useState<'start' | 'join' | null>(null);
  const now = plans.filter((plan) => !plan.archived);
  const away = plans.filter((plan) => plan.archived);

  return (
    <Screen tab>
      <Head>
        <title>Plans | Itergo</title>
      </Head>
      <View>
        <Title>Plans</Title>
        <Txt quiet style={styles.center}>
          Trips, and places for any day
        </Txt>
      </View>
      <Dashes />
      {now.length === 0 && (
        <Txt style={styles.center}>No plans yet. Start one, or join a friend&apos;s.</Txt>
      )}
      {now.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
      {away.length > 0 && <Txt bold>Put away</Txt>}
      {away.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
      <Button label="Start a plan" onPress={() => setSheet('start')} quiet />
      <Button label="Join with PIN" onPress={() => setSheet('join')} quiet />
      {sheet === 'start' && <StartSheet onClose={() => setSheet(null)} />}
      {sheet === 'join' && <JoinSheet onClose={() => setSheet(null)} />}
    </Screen>
  );
}

function PlanCard({ plan }: { plan: Plan }) {
  const { me, ideas } = usePlans();
  const names = plan.people.map((p) => (p.id === me ? 'You' : p.name)).join(', ');
  return (
    <>
      <Pressable
        role="link"
        aria-label={`Open ${plan.name}`}
        onPress={() => router.navigate(`/plans/${plan.id}`)}
        style={({ pressed }) => pressed && styles.dim}>
        <Line bold left={plan.name} />
        <Line left="Saved" right={ideas.filter((idea) => idea.planId === plan.id).length} />
        <Line left="People" right={names} />
      </Pressable>
      <Dashes />
    </>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  dim: { opacity: 0.6 },
});
