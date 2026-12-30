import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { categories, type Category } from '@/lib/categories';
import { pickPhoto, removePhotos, uploadPhoto } from '@/lib/photo';
import { usePlans, type Idea, type Spot, type VoteKind } from '@/lib/plans';
import { supabase } from '@/lib/supabase';

import { Comments } from './comments';
import { PhotoPrint, said } from './idea-list';
import { SpotPicker } from './spot-picker';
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
      <Details idea={idea} onClose={onClose} />
    </Sheet>
  );
}

function Details({ idea, onClose }: { idea: Idea; onClose: () => void }) {
  const { me, plans, act } = usePlans();
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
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

  async function putOnMap({ lat, lng }: Spot) {
    setPicking(false);
    setProblem(await act(supabase.from('ideas').update({ lat, lng }).eq('id', idea.id)));
  }

  function showOnMap() {
    onClose();
    router.navigate(`/map?at=${idea.id}`);
  }

  if (editing) return <Edit idea={idea} onDone={() => setEditing(false)} onDeleted={onClose} />;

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
      {idea.spot && (
        <>
          <Button label="Show on map" onPress={showOnMap} quiet />
          <Button label="Directions" onPress={() => Linking.openURL(directions(idea.spot!))} quiet />
        </>
      )}
      {canEdit && (
        <TextButton
          label={idea.spot ? 'Move it on the map' : 'Put it on the map'}
          onPress={() => setPicking(true)}
        />
      )}
      {picking && (
        <SpotPicker start={idea.spot} onPick={putOnMap} onClose={() => setPicking(false)} />
      )}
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

const directions = ({ lat, lng }: Spot) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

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

  async function changePhoto() {
    try {
      const photo = await pickPhoto();
      if (!photo) return;
      setBusy(true);
      const path = await uploadPhoto(idea.id, photo);
      const mistake = path
        ? await act(supabase.from('ideas').update({ photo: path }).eq('id', idea.id))
        : "The photo didn't upload. Try again.";
      if (!mistake && idea.photo) await removePhotos([idea.photo]);
      setProblem(mistake);
    } catch {
      setProblem("That photo didn't open. Try another one.");
    }
    setBusy(false);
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
      <Button
        label={idea.photo ? 'Change the photo' : 'Add a photo'}
        onPress={changePhoto}
        busy={busy}
        quiet
      />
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
