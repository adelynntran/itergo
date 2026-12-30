import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { printOf, usePhotoLink } from '@/lib/photo';
import { usePlans, type Idea } from '@/lib/plans';
import { supabase } from '@/lib/supabase';

import { useOpenIdea } from './open-idea';
import { Heart, Line, Problem, Txt } from './ui';

export const said = (idea: Idea) =>
  idea.note ? `${idea.adder}: ${idea.note}` : `${idea.adder} saved this`;

export function IdeaList({ ideas, numbered }: { ideas: Idea[]; numbered?: boolean }) {
  return (
    <View role="list">
      {ideas.map((idea, i) => (
        <Row key={idea.id} idea={idea} number={numbered ? i + 1 : undefined} />
      ))}
    </View>
  );
}

export function IdeaGroups({ ideas }: { ideas: Idea[] }) {
  const { plans } = usePlans();
  const groups = [{ id: null, name: 'Just you' }, ...plans].map(({ id, name }) => ({
    id,
    name,
    inside: ideas.filter((idea) => idea.planId === id),
  }));
  return groups
    .filter(({ inside }) => inside.length)
    .map(({ id, name, inside }) => (
      <View key={id ?? 'mine'} style={styles.group}>
        <Line bold left={name} right={inside.length} />
        <IdeaList ideas={inside} />
      </View>
    ));
}

function Row({ idea, number }: { idea: Idea; number?: number }) {
  const openIdea = useOpenIdea();
  return (
    <View role="listitem" style={styles.row}>
      <Pressable
        role="button"
        aria-label={`${idea.name}. ${said(idea)}`}
        onPress={() => openIdea(idea.id)}
        style={({ pressed }) => [styles.words, pressed && styles.dim]}>
        <Txt bold size={18}>
          {number && `${number} `}
          {idea.name}
        </Txt>
        <Txt quiet>{said(idea)}</Txt>
        {idea.photo && <Print path={idea.photo} />}
      </Pressable>
      {idea.planId && <VoteHeart idea={idea} />}
    </View>
  );
}

function Print({ path }: { path: string }) {
  const url = usePhotoLink(printOf(path));
  return (
    <View style={styles.print}>
      {url && <Image source={{ uri: url }} style={styles.fill} resizeMode="cover" />}
    </View>
  );
}

export function PhotoPrint({ path, name }: { path: string; name: string }) {
  const [real, setReal] = useState(false);
  const url = usePhotoLink(real ? path : printOf(path));
  return (
    <Pressable
      role="button"
      aria-label={`Photo of ${name}. Tap for ${real ? 'the print' : 'the real colours'}`}
      onPress={() => setReal(!real)}
      style={styles.photo}>
      {url && <Image source={{ uri: url }} style={styles.fill} resizeMode="cover" />}
    </Pressable>
  );
}

function VoteHeart({ idea }: { idea: Idea }) {
  const { me, plans, act } = usePlans();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const mine = idea.votes.some(({ user }) => user === me);
  const archived = plans.find(({ id }) => id === idea.planId)?.archived;

  async function toggle() {
    setBusy(true);
    const votes = supabase.from('votes');
    setProblem(
      await act(
        mine
          ? votes.delete().match({ idea_id: idea.id, user_id: me })
          : votes.insert({ idea_id: idea.id, kind: 'love' }),
      ),
    );
    setBusy(false);
  }

  return (
    <View style={styles.voteBox}>
      <Pressable
        role="button"
        aria-label={`Want ${idea.name}, ${idea.votes.length} so far`}
        aria-pressed={mine}
        disabled={busy || archived}
        onPress={toggle}
        style={[styles.vote, busy && styles.dim]}>
        <Heart full={mine} />
        <Txt>{idea.votes.length}</Txt>
      </Pressable>
      {problem && <Problem>Not saved</Problem>}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  words: { flex: 1, minHeight: 44, paddingVertical: 8, gap: 2 },
  print: { height: 96, marginTop: 6, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 2.4 },
  fill: { width: '100%', height: '100%' },
  voteBox: { alignItems: 'flex-end' },
  vote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    minWidth: 48,
    minHeight: 48,
  },
  dim: { opacity: 0.5 },
});
