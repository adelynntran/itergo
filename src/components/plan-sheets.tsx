import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { removePhotos } from '@/lib/photo';
import { explainAnswer, usePlans, type Person, type Plan, type Role } from '@/lib/plans';
import { supabase } from '@/lib/supabase';

import { Barcode } from './barcode';
import { Button, Choices, Dashes, Field, Line, Problem, Sheet, TextButton, Txt } from './ui';

const roleNames: Record<Role, string> = { host: 'Host', editor: 'Can add', viewer: 'Can look' };
const guestRoles: { value: Role; label: string }[] = [
  { value: 'editor', label: 'Can add' },
  { value: 'viewer', label: 'Can look' },
];

export function StartSheet({ onClose }: { onClose: () => void }) {
  const { refresh } = usePlans();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    if (busy) return;
    if (!name.trim()) return setProblem('Give it a name first.');
    setBusy(true);
    const answer = await supabase.rpc('create_plan', { name });
    const mistake = explainAnswer(answer);
    setProblem(mistake);
    setBusy(false);
    if (mistake) return;
    await refresh();
    onClose();
    router.navigate(`/plans/${answer.data}`);
  }

  return (
    <Sheet title="Start a plan" onClose={onClose}>
      <Field
        label="Name it"
        placeholder="Anywhere, or just Date ideas"
        value={name}
        onChangeText={setName}
        onSubmitEditing={start}
        maxLength={80}
        autoFocus
      />
      <Problem>{problem}</Problem>
      <Button label="Start" onPress={start} busy={busy} />
    </Sheet>
  );
}

const pinProblems: Record<string, string> = {
  wrong_pin: "That PIN doesn't work. Ask your friend for the newest one.",
  too_many: 'Too many wrong tries. Wait 15 minutes and try again.',
};

export function JoinSheet({ onClose }: { onClose: () => void }) {
  const { refresh } = usePlans();
  const [pin, setPin] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function join() {
    if (busy) return;
    if (!/^\d{6}$/.test(pin)) return setProblem('A PIN has 6 numbers.');
    setBusy(true);
    const answer = await supabase.rpc('join_plan', { pin });
    const mistake = explainAnswer(answer) ?? pinProblems[answer.data?.problem] ?? null;
    setProblem(mistake);
    setBusy(false);
    if (mistake) return;
    await refresh();
    onClose();
    router.navigate(`/plans/${answer.data.plan}`);
  }

  return (
    <Sheet title="Join with PIN" onClose={onClose}>
      <Field
        label="Ask your friend for it"
        value={pin}
        onChangeText={(text) => setPin(text.replace(/\D/g, ''))}
        onSubmitEditing={join}
        inputMode="numeric"
        maxLength={6}
        autoFocus
      />
      <Problem>{problem}</Problem>
      <Button label="Join" onPress={join} busy={busy} />
    </Sheet>
  );
}

export function PeopleSheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const { me, act } = usePlans();
  const [problem, setProblem] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Person | null>(null);
  const host = plan.myRole === 'host';
  const invite = supabase.from('invites');
  const run = async (request: Parameters<typeof act>[0]) => setProblem(await act(request));

  async function leave() {
    const mistake = await act(
      supabase.from('members').delete().match({ plan_id: plan.id, user_id: me }),
    );
    setProblem(mistake);
    if (mistake) return;
    onClose();
    router.navigate('/plans');
  }

  if (chosen) {
    return (
      <ManagePerson
        plan={plan}
        person={plan.people.find(({ id }) => id === chosen.id) ?? chosen}
        onDone={() => setChosen(null)}
        onClose={onClose}
      />
    );
  }

  return (
    <Sheet title="People" onClose={onClose}>
      {plan.pin && !plan.archived && (
        <>
          <Txt>They join {plan.name} with this PIN</Txt>
          <Barcode text={plan.pin} />
          <Txt bold size={30} selectable style={{ textAlign: 'center', letterSpacing: 8 }}>
            {plan.pin}
          </Txt>
        </>
      )}
      {host && !plan.archived && (
        <>
          {plan.pin && (
            <Choices
              label="People who join"
              options={guestRoles}
              chosen={(role) => role === plan.joinAs}
              onChoose={(role) => run(invite.update({ role }).eq('plan_id', plan.id))}
            />
          )}
          <Button
            label={plan.pin ? 'Change the PIN' : 'Make a PIN'}
            onPress={() => run(supabase.rpc('new_pin', { plan: plan.id }))}
            quiet
          />
          {plan.pin && (
            <TextButton
              label="Stop letting people in"
              onPress={() => run(invite.delete().eq('plan_id', plan.id))}
            />
          )}
        </>
      )}
      <Problem>{problem}</Problem>
      <Dashes />
      <View>
        {plan.people.map((person) =>
          host && person.role !== 'host' ? (
            <TextButton
              key={person.id}
              label={`${person.name}: ${roleNames[person.role]}`}
              onPress={() => setChosen(person)}
            />
          ) : (
            <Line
              key={person.id}
              left={person.id === me ? 'You' : person.name}
              right={roleNames[person.role]}
            />
          ),
        )}
      </View>
      {!host && <TextButton label="Leave this plan" onPress={leave} />}
    </Sheet>
  );
}

type ManageProps = { plan: Plan; person: Person; onDone: () => void; onClose: () => void };

function ManagePerson({ plan, person, onDone, onClose }: ManageProps) {
  const { act } = usePlans();
  const [problem, setProblem] = useState<string | null>(null);
  const them = { plan_id: plan.id, user_id: person.id };

  async function remove() {
    const mistake = await act(supabase.from('members').delete().match(them));
    setProblem(mistake);
    if (!mistake) onDone();
  }

  return (
    <Sheet title={person.name} onClose={onClose}>
      <Choices
        label={`What ${person.name} can do`}
        options={guestRoles}
        chosen={(role) => role === person.role}
        onChoose={async (role) =>
          role !== person.role &&
          setProblem(await act(supabase.from('members').update({ role }).match(them)))
        }
      />
      <Txt quiet>Changing or removing someone also changes the PIN.</Txt>
      <Problem>{problem}</Problem>
      <Button label={`Remove ${person.name}`} onPress={remove} quiet />
      <TextButton label="Back to people" onPress={onDone} />
    </Sheet>
  );
}

export function SettingsSheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const { act, ideas } = usePlans();
  const [name, setName] = useState(plan.name);
  const [problem, setProblem] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const row = supabase.from('plans');

  async function run(request: Parameters<typeof act>[0], after: () => void) {
    const mistake = await act(request);
    setProblem(mistake);
    if (!mistake) after();
  }

  function rename() {
    if (!name.trim()) return setProblem('Give it a name first.');
    run(row.update({ name: name.trim() }).eq('id', plan.id), onClose);
  }

  const archive = () =>
    run(
      row.update({ archived_at: plan.archived ? null : new Date().toISOString() }).eq('id', plan.id),
      onClose,
    );

  async function remove() {
    if (!sure) return setSure(true);
    const photos = ideas.flatMap((i) => (i.planId === plan.id && i.photo ? [i.photo] : []));
    if (photos.length) await removePhotos(photos);
    run(row.delete().eq('id', plan.id), () => {
      onClose();
      router.navigate('/plans');
    });
  }

  return (
    <Sheet title="Plan settings" onClose={onClose}>
      <Field label="Name" value={name} onChangeText={setName} maxLength={80} />
      <Button label="Save name" onPress={rename} />
      <Problem>{problem}</Problem>
      <Dashes />
      <Txt quiet>
        {plan.archived
          ? 'This plan is put away. You can read it but not change it.'
          : 'Put it away to keep it without changing it.'}
      </Txt>
      <Button label={plan.archived ? 'Bring it back' : 'Put it away'} onPress={archive} quiet />
      <Dashes />
      <Txt quiet>Deleting removes everything in it, for everyone.</Txt>
      <Button label={sure ? 'Yes, delete it for good' : 'Delete plan'} onPress={remove} quiet />
    </Sheet>
  );
}
