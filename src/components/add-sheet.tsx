import { router, usePathname } from 'expo-router';
import { useState } from 'react';

import { guessCategory } from '@/lib/categories';
import { pickPhoto, uploadPhoto, type Photo } from '@/lib/photo';
import { explainAnswer, usePlans } from '@/lib/plans';
import { supabase } from '@/lib/supabase';

import { Button, Choices, Field, Problem, Sheet, Txt } from './ui';

const LINK = /https?:\/\/\S+/i;

const nameForLink = (link: string) =>
  /instagram|tiktok|facebook|youtu/i.test(link) ? 'A reel' : 'A link';

export function AddSheet({ planId, onClose }: { planId: string | null; onClose: () => void }) {
  const { plans, refresh } = usePlans();
  const open = plans.filter((plan) => plan.canEdit);
  const [text, setText] = useState('');
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [keepIn, setKeepIn] = useState(open.some(({ id }) => id === planId) ? planId : null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const path = usePathname();

  const link = text.match(LINK)?.[0] ?? null;

  async function choosePhoto() {
    try {
      setPhoto((await pickPhoto()) ?? photo);
    } catch {
      setProblem("That photo didn't open. Try another one.");
    }
  }

  async function add() {
    if (busy) return;
    if (!text.trim() && !photo) return setProblem('Write what it is first.');
    setBusy(true);
    setProblem(null);
    const written = text.replace(LINK, '').trim();
    const name = (written || (link ? nameForLink(link) : 'A photo')).slice(0, 120);
    const answer = await supabase
      .from('ideas')
      .insert({
        plan_id: keepIn,
        name,
        note: note.trim(),
        link,
        place: place.trim() || null,
        category: guessCategory(`${name} ${note}`),
      })
      .select('id')
      .single();
    const mistake = explainAnswer(answer);
    if (mistake) {
      setProblem(mistake);
      setBusy(false);
      return;
    }
    const id = answer.data!.id;
    if (photo) {
      const saved = await uploadPhoto(id, photo);
      if (saved) await supabase.from('ideas').update({ photo: saved }).eq('id', id);
    }
    await refresh();
    onClose();
    const visible = path === '/' || path === `/plans/${keepIn}`;
    if (!visible) router.navigate(keepIn ? `/plans/${keepIn}` : '/');
  }

  return (
    <Sheet title="Add something" onClose={onClose}>
      <Field
        label="What did you find?"
        placeholder="A place, a link, any idea"
        value={text}
        onChangeText={(typed) => {
          setText(typed);
          setProblem(null);
        }}
        maxLength={2000}
        autoFocus
      />
      <Field
        label={link ? 'Where is this?' : 'Where is it, if you know'}
        placeholder="Loch Ness, or just Scotland"
        value={place}
        onChangeText={setPlace}
        maxLength={200}
      />
      <Field label="Note, if you want" value={note} onChangeText={setNote} maxLength={1000} />
      <Button label={photo ? 'Photo added' : 'Add a photo'} onPress={choosePhoto} quiet />
      <Txt>Keep it in</Txt>
      <Choices
        label="Keep it in"
        options={[{ value: null, label: 'Just me' }, ...open.map((p) => ({ value: p.id, label: p.name }))]}
        chosen={(id) => id === keepIn}
        onChoose={setKeepIn}
      />
      <Problem>{problem}</Problem>
      <Button label="Add it" onPress={add} busy={busy} />
    </Sheet>
  );
}
