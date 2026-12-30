import Head from 'expo-router/head';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { IdeaGroups } from '@/components/idea-list';
import { Choices, Dashes, Field, Screen, TextButton, Title, Txt } from '@/components/ui';
import { categories, type Category } from '@/lib/categories';
import { count, search, usePlans } from '@/lib/plans';
import { supabase } from '@/lib/supabase';

export default function Saved() {
  const { name, ideas, plans } = usePlans();
  const [text, setText] = useState('');
  const [mine, setMine] = useState(false);
  const [category, setCategory] = useState<Category | null>(null);

  const used = (Object.keys(categories) as Category[]).filter(
    (key) => key === category || ideas.some((idea) => idea.category === key),
  );
  const found = search(ideas, plans, text).filter(
    (idea) => (!mine || !idea.planId) && (!category || idea.category === category),
  );
  const filtering = mine || category !== null || text.trim() !== '';

  function lookEverywhere() {
    setText('');
    setMine(false);
    setCategory(null);
  }

  return (
    <Screen tab>
      <Head>
        <title>Saved | Itergo</title>
      </Head>
      <View>
        <Title>Saved</Title>
        <Txt quiet style={styles.center}>
          Hi {name}, {count(ideas.length, 'thing')} so far
        </Txt>
      </View>
      {ideas.length > 0 && (
        <>
          <Field label="Search" value={text} onChangeText={setText} inputMode="search" />
          <Choices
            oneLine
            label="Show only"
            options={[
              { value: 'mine' as const, label: 'Just mine' },
              ...used.map((value) => ({ value, label: categories[value] })),
            ]}
            chosen={(value) => (value === 'mine' ? mine : value === category)}
            onChoose={(value) =>
              value === 'mine' ? setMine(!mine) : setCategory(value === category ? null : value)
            }
          />
        </>
      )}
      <Dashes />
      <IdeaGroups ideas={found} />
      {found.length === 0 && (
        <View style={styles.none}>
          <Txt bold size={18}>
            {filtering ? 'Nothing like that yet' : 'Nothing here yet'}
          </Txt>
          {filtering ? (
            <TextButton label="Look in everything" onPress={lookEverywhere} />
          ) : (
            <Txt style={styles.center}>
              Tap Add and drop in anything: a cafe, a reel, a trip you dream about.
            </Txt>
          )}
        </View>
      )}
      <View style={styles.end}>
        <Dashes />
        <TextButton label="Sign out" onPress={() => supabase.auth.signOut({ scope: 'local' })} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  none: { alignItems: 'center', gap: 8, paddingVertical: 32 },
  end: { marginTop: 'auto', gap: 8 },
});
