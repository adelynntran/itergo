import { useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IdeaList } from '@/components/idea-list';
import { MapBox } from '@/components/map-box';
import { useOpenIdea } from '@/components/open-idea';
import { Choices, Line, Problem, TextButton, Title, Txt } from '@/components/ui';
import { categories, type Category } from '@/lib/categories';
import { usePlans, type Spot } from '@/lib/plans';
import { whereAmI } from '@/lib/where';
import { maxWidth, paper } from '@/theme';

export default function MapPage() {
  const { at } = useLocalSearchParams<{ at?: string }>();
  const { ideas } = usePlans();
  const openIdea = useOpenIdea();
  const { height } = useWindowDimensions();
  const [category, setCategory] = useState<Category | null>(null);
  const [me, setMe] = useState<Spot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const used = (Object.keys(categories) as Category[]).filter((key) =>
    ideas.some((idea) => idea.category === key),
  );
  const shown = useMemo(
    () => ideas.filter((idea) => !category || idea.category === category),
    [ideas, category],
  );
  const placed = useMemo(() => shown.filter((idea) => idea.spot), [shown]);
  const lost = shown.filter((idea) => !idea.spot);
  const pins = useMemo(
    () => placed.map(({ id, name, spot }) => ({ id, name, ...spot! })),
    [placed],
  );
  const asked = ideas.find((idea) => idea.id === at)?.spot;
  const lat = me?.lat ?? asked?.lat;
  const lng = me?.lng ?? asked?.lng;
  const look = useMemo(
    () => (lat === undefined || lng === undefined ? null : { lat, lng }),
    [lat, lng],
  );

  async function nearMe() {
    const here = await whereAmI();
    setProblem(here ? null : "Can't see where you are. Allow location and try again.");
    if (here) setMe(here);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <Head>
        <title>Map | Itergo</title>
      </Head>
      <View style={styles.top}>
        <Title>Map</Title>
        <TextButton label="Near me" onPress={nearMe} />
      </View>
      {used.length > 0 && (
        <View style={styles.sides}>
          <Choices
            oneLine
            label="Show only"
            options={used.map((value) => ({ value, label: categories[value] }))}
            chosen={(value) => value === category}
            onChoose={(value) => setCategory(value === category ? null : value)}
          />
        </View>
      )}
      <MapBox
        key={at}
        height={Math.round(height * 0.4)}
        pins={pins}
        me={me}
        look={look}
        onOpen={async (id) => openIdea(id)}
      />
      <ScrollView contentContainerStyle={styles.list}>
        <Problem>{problem}</Problem>
        {placed.length > 0 ? (
          <IdeaList numbered ideas={placed} />
        ) : (
          <Txt style={styles.center}>
            Nothing on the map yet. Tap Add, then pick a spot or say you&apos;re there now.
          </Txt>
        )}
        {lost.length > 0 && (
          <View>
            <Line bold left="Not on the map yet" right={lost.length} />
            <IdeaList ideas={lost} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper, width: '100%', maxWidth, alignSelf: 'center' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
  sides: { paddingHorizontal: 20 },
  list: { padding: 20, gap: 16 },
  center: { textAlign: 'center' },
});
