import { useState } from 'react';
import { Linking, View } from 'react-native';

import { categories, type Category } from '@/lib/categories';
import { removePhotos } from '@/lib/photo';
import { usePlans, type Idea, type VoteKind } from '@/lib/plans';
import { supabase } from '@/lib/supabase';

import { Comments } from './comments';
import { PhotoPrint, said } from './idea-list';
import { Button, Choices, Dashes, Field, Line, Problem, Sheet, TextButton, Txt } from './ui';

const votes: { value: VoteKind; label: string }[] = [
  { value: 'up', label: 'Sure' },
  { value: 'love', label: 'Love it' },
  { value: 'must', label: 'Must do' },
];

export function IdeaSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { ideas } = usePlans();
  const idea = ideas.find((i) => i.id === id);
  if (!idea) {
    return (
      <Sheet title="Gone" onClose={onClose}>
        <Txt>Someone deleted this one.</Txt>
      </Sheet>
    );
  }
  return (
    <Sheet title={idea.name} onClose={onClose}>
      <Details idea={idea} onDeleted={onClose} />
    </Sheet>
  );
}

function Details({ idea, onDeleted }: { idea: Idea; onDeleted: () => void }) {
  const { me, plans, act } = usePlans();
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const plan = plans.find((p) => p.id === idea.planId);
  const canEdit = plan ? plan.canEdit : idea.addedBy === me;
  const myVote = idea.votes.find(({ user }) => user === me)?.kind;

  async function vote(kind: VoteKind) {
    const table = supabase.from('votes');
    const mine = { idea_id: idea.id, user_id: me };
    if (kind === myVote) setProblem(await act(table.delete().match(mine)));
    else if (myVote) setProblem(await act(table.update({ kind }).match(mine)));
    else setProblem(await act(table.insert({ idea_id: idea.id, kind })));
  }

  if (editing) return <Edit idea={idea} onDone={() => setEditing(false)} onDeleted={onDeleted} />;

  return (
    <>
      {idea.photo && <PhotoPrint path={idea.photo} name={idea.name} />}
      <Txt>{said(idea)}</Txt>
      <View>
        <Line left="Category" right={categories[idea.category]} />
        <Line left="Kept in" right={plan?.name ?? 'Just you'} />
        {idea.place && <Line left="Where" right={idea.place} />}
      </View>
      {!idea.place && canEdit && <WhereIsThis idea={idea} />}
      {idea.link && <Button label="Open link" onPress={() => Linking.openURL(idea.link!)} quiet />}
      {canEdit && <Button label="Edit" onPress={() => setEditing(true)} quiet />}
      {plan && (
        <>
          <Dashes />
          <Txt bold>Do you want this one?</Txt>
          {!plan.archived && (
            <Choices
              label="Your vote"
              options={votes}
              chosen={(kind) => kind === myVote}
              onChoose={vote}
            />
          )}
          {votes.map(({ value, label }) => {
            const names = idea.votes.filter((v) => v.kind === value).map((v) => v.name);
            return names.length > 0 && <Line key={value} left={label} right={names.join(', ')} />;
          })}
          <Problem>{problem}</Problem>
          <Dashes />
          <Comments idea={idea} plan={plan} />
        </>
      )}
    </>
  );
}

function WhereIsThis({ idea }: { idea: Idea }) {
  const { act } = usePlans();
  const [place, setPlace] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    if (!place.trim()) return;
    setProblem(await act(supabase.from('ideas').update({ place: place.trim() }).eq('id', idea.id)));
  }

  return (
    <>
      <Field
        label="Where is this?"
        placeholder="A country is enough"
        value={place}
        onChangeText={setPlace}
        onSubmitEditing={save}
        maxLength={200}
      />
      {place.trim() !== '' && <Button label="Save place" onPress={save} quiet />}
      <Problem>{problem}</Problem>
    </>
  );
}

type EditProps = { idea: Idea; onDone: () => void; onDeleted: () => void };

function Edit({ idea, onDone, onDeleted }: EditProps) {
  const { me, plans, act } = usePlans();
  const [name, setName] = useState(idea.name);
  const [note, setNote] = useState(idea.note);
  const [place, setPlace] = useState(idea.place ?? '');
  const [category, setCategory] = useState(idea.category);
  const [planId, setPlanId] = useState(idea.planId);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  const homes = [
    ...(idea.addedBy === me ? [{ value: null, label: 'Just me' }] : []),
    ...plans.filter((p) => p.canEdit).map((p) => ({ value: p.id, label: p.name })),
  ];

  async function save() {
    if (!name.trim()) return setProblem('Write what it is first.');
    setBusy(true);
    const mistake = await act(
      supabase
        .from('ideas')
        .update({
          name: name.trim(),
          note: note.trim(),
          place: place.trim() || null,
          category,
          plan_id: planId,
        })
        .eq('id', idea.id),
    );
    setProblem(mistake);
    setBusy(false);
    if (!mistake) onDone();
  }

  async function remove() {
    if (!sure) return setSure(true);
    setBusy(true);
    if (idea.photo) await removePhotos([idea.photo]);
    const mistake = await act(supabase.from('ideas').delete().eq('id', idea.id));
    setBusy(false);
    if (mistake) setProblem(mistake);
    else onDeleted();
  }

  return (
    <>
      <Field label="Name" value={name} onChangeText={setName} maxLength={120} />
      <Field label="Note" value={note} onChangeText={setNote} maxLength={1000} multiline />
      <Field label="Where" value={place} onChangeText={setPlace} maxLength={200} />
      <Txt>Category</Txt>
      <Choices
        label="Category"
        options={Object.entries(categories).map(([value, label]) => ({
          value: value as Category,
          label,
        }))}
        chosen={(value) => value === category}
        onChoose={setCategory}
      />
      <Txt>Keep it in</Txt>
      <Choices
        label="Keep it in"
        options={homes}
        chosen={(id) => id === planId}
        onChoose={setPlanId}
      />
      <Problem>{problem}</Problem>
      <Button label="Save" onPress={save} busy={busy} />
      <TextButton label="Don't change it" onPress={onDone} />
      <Dashes />
      <Button
        label={sure ? 'Yes, delete it for good' : 'Delete'}
        onPress={remove}
        busy={busy}
        quiet
      />
    </>
  );
}
