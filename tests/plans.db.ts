import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { connect, join } from './people.ts';

type Person = Awaited<ReturnType<typeof join>>;

let host: Person, editor: Person, viewer: Person, stranger: Person;
let plan: string, idea: string;

const DENIED = '42501';

async function startPlan(person: Person, name = 'Scotland') {
  const { data, error } = await person.client.rpc('create_plan', { name });
  assert.equal(error, null);
  return data as string;
}

async function pinOf(id: string, person = host) {
  const { data } = await person.client.from('invites').select('pin').eq('plan_id', id).maybeSingle();
  return data?.pin as string;
}

const enter = async (person: Person, pin: string) =>
  (await person.client.rpc('join_plan', { pin })).data as { plan?: string; problem?: string };

async function addIdea(person: Person, fields: object) {
  return person.client.from('ideas').insert(fields).select('id').single();
}

const wrongPinFor = (pin: string) => (pin === '000000' ? '000001' : '000000');

before(async () => {
  [host, editor, viewer, stranger] = await Promise.all(['Mai', 'Sam', 'Jo', 'Eve'].map(join));
  plan = await startPlan(host);
  const pin = await pinOf(plan);
  assert.deepEqual(await enter(editor, pin), { plan });
  assert.deepEqual(await enter(viewer, pin), { plan });
  const { error } = await host.client
    .from('members')
    .update({ role: 'viewer' })
    .match({ plan_id: plan, user_id: viewer.id });
  assert.equal(error, null);
  idea = (await addIdea(editor, { plan_id: plan, name: 'Loch Ness' })).data!.id;
});

describe('who sees what', () => {
  test('members see the plan, its people and its ideas', async () => {
    for (const { client } of [host, editor, viewer]) {
      const { data } = await client
        .from('plans')
        .select('name, members(role, profiles(name)), ideas(name)')
        .eq('id', plan)
        .single();
      assert.equal(data!.name, 'Scotland');
      assert.equal(data!.members.length, 3);
      assert.deepEqual(data!.ideas, [{ name: 'Loch Ness' }]);
    }
  });

  test('strangers and signed-out people see nothing', async () => {
    const tables = ['plans', 'members', 'invites', 'ideas', 'votes', 'comments', 'reactions'];
    for (const table of tables) {
      assert.deepEqual((await stranger.client.from(table).select()).data, [], table);
      assert.equal((await connect().from(table).select()).error?.code, DENIED, table);
    }
    const names = await stranger.client.from('profiles').select('name');
    assert.deepEqual(names.data, [{ name: 'Eve' }]);
  });

  test('something saved just for me stays mine', async () => {
    const mine = (await addIdea(host, { name: 'Cat cafe', category: 'food' })).data!.id;
    assert.deepEqual((await editor.client.from('ideas').select().eq('id', mine)).data, []);
    const steal = await editor.client.from('ideas').update({ plan_id: plan }).eq('id', mine).select();
    assert.deepEqual(steal.data, []);

    await host.client.from('ideas').update({ plan_id: plan }).eq('id', mine);
    assert.equal((await editor.client.from('ideas').select().eq('id', mine)).data!.length, 1);
    await host.client.from('ideas').delete().eq('id', mine);
  });

  test('viewers cannot see the PIN', async () => {
    assert.equal(await pinOf(plan, viewer), undefined);
    assert.match(await pinOf(plan, editor), /^\d{6}$/);
  });
});

describe('who changes what', () => {
  test('a viewer cannot add, change or delete ideas', async () => {
    const added = await addIdea(viewer, { plan_id: plan, name: 'Sneaky' });
    assert.equal(added.error?.code, DENIED);
    const ideas = viewer.client.from('ideas');
    assert.deepEqual((await ideas.update({ name: 'x' }).eq('id', idea).select()).data, []);
    assert.deepEqual((await ideas.delete().eq('id', idea).select()).data, []);
  });

  test('a viewer can vote and comment', async () => {
    const vote = await viewer.client.from('votes').insert({ idea_id: idea, kind: 'must' });
    assert.equal(vote.error, null);
    const talk = await viewer.client.from('comments').insert({ idea_id: idea, body: 'yes please' });
    assert.equal(talk.error, null);
  });

  test('a stranger cannot add, vote or comment', async () => {
    const tries = await Promise.all([
      addIdea(stranger, { plan_id: plan, name: 'Hi' }),
      stranger.client.from('votes').insert({ idea_id: idea, kind: 'up' }),
      stranger.client.from('comments').insert({ idea_id: idea, body: 'Hi' }),
    ]);
    for (const { error } of tries) assert.equal(error?.code, DENIED);
  });

  test('nobody can pretend to be someone else', async () => {
    const tries = await Promise.all([
      addIdea(editor, { plan_id: plan, name: 'Fake', added_by: host.id }),
      editor.client.from('votes').insert({ idea_id: idea, kind: 'up', user_id: host.id }),
      editor.client.from('comments').insert({ idea_id: idea, body: 'Fake', author: host.id }),
      editor.client.from('ideas').update({ added_by: host.id }).eq('id', idea),
    ]);
    for (const { error } of tries) assert.equal(error?.code, DENIED);
  });

  test('only the host changes roles, and nobody becomes host', async () => {
    const promote = (person: Person, target: Person, role: string) =>
      person.client
        .from('members')
        .update({ role })
        .match({ plan_id: plan, user_id: target.id })
        .select();
    assert.deepEqual((await promote(viewer, viewer, 'editor')).data, []);
    assert.deepEqual((await promote(editor, viewer, 'editor')).data, []);
    assert.equal((await promote(host, editor, 'host')).error?.code, DENIED);
    const direct = await stranger.client
      .from('members')
      .insert({ plan_id: plan, user_id: stranger.id, role: 'host' });
    assert.equal(direct.error?.code, DENIED);
  });

  test('only the host renames, archives or deletes the plan', async () => {
    for (const { client } of [editor, viewer, stranger]) {
      const renamed = await client.from('plans').update({ name: 'Mine' }).eq('id', plan).select();
      assert.deepEqual(renamed.data, []);
      assert.deepEqual((await client.from('plans').delete().eq('id', plan).select()).data, []);
    }
  });

  test('replies stay under the same idea', async () => {
    const other = (await addIdea(editor, { plan_id: plan, name: 'Skye' })).data!.id;
    const first = await editor.client
      .from('comments')
      .insert({ idea_id: idea, body: 'two nights?' })
      .select('id')
      .single();
    const reply = (idea_id: string) =>
      host.client.from('comments').insert({ idea_id, reply_to: first.data!.id, body: 'three' });
    assert.equal((await reply(idea)).error, null);
    assert.equal((await reply(other)).error?.code, '23503');
    const react = { comment_id: first.data!.id, emoji: '🎉' };
    assert.equal((await viewer.client.from('reactions').insert(react)).error, null);
    assert.equal((await stranger.client.from('reactions').insert(react)).error?.code, DENIED);
  });
});

describe('PINs', () => {
  test('five wrong tries lock you out, even with the right one', async () => {
    const guesser = await join('Guess');
    const pin = await pinOf(plan);
    for (let i = 0; i < 5; i++) {
      assert.deepEqual(await enter(guesser, wrongPinFor(pin)), { problem: 'wrong_pin' });
    }
    assert.deepEqual(await enter(guesser, pin), { problem: 'too_many' });
  });

  test('guessing all at once does not get around the limit', async () => {
    const guesser = await join('Fast');
    const wrong = wrongPinFor(await pinOf(plan));
    const answers = await Promise.all(Array.from({ length: 12 }, () => enter(guesser, wrong)));
    assert.equal(answers.filter((a) => a.problem === 'wrong_pin').length, 5);
  });

  test('a new PIN replaces the old one, and only the host can make it', async () => {
    const mine = await startPlan(host, 'Hanoi');
    const old = await pinOf(mine);
    const { data: fresh } = await host.client.rpc('new_pin', { plan: mine });
    assert.notEqual(fresh, old);
    const friend = await join('Friend');
    assert.deepEqual(await enter(friend, old), { problem: 'wrong_pin' });
    assert.deepEqual(await enter(friend, fresh), { plan: mine });
    assert.equal((await friend.client.rpc('new_pin', { plan: mine })).error?.code, DENIED);

    await host.client.from('invites').delete().eq('plan_id', mine);
    assert.deepEqual(await enter(await join('Late'), fresh), { problem: 'wrong_pin' });
  });

  test('someone removed or made viewer cannot use the PIN they knew', async () => {
    const mine = await startPlan(host, 'Huế');
    const friend = await join('Ex');
    const old = await pinOf(mine);
    await enter(friend, old);
    await host.client.from('members').delete().match({ plan_id: mine, user_id: friend.id });
    assert.deepEqual((await friend.client.from('plans').select().eq('id', mine)).data, []);
    assert.deepEqual(await enter(friend, old), { problem: 'wrong_pin' });
  });
});

describe('leaving, archiving, deleting', () => {
  test('people can leave but the host cannot', async () => {
    const mine = await startPlan(host, 'Rome');
    const friend = await join('Leaver');
    const pin = await pinOf(mine);
    await enter(friend, pin);
    const leave = ({ client, id }: Person) =>
      client.from('members').delete().match({ plan_id: mine, user_id: id }).select();
    assert.equal((await leave(friend)).data!.length, 1);
    assert.deepEqual((await leave(host)).data, []);
    assert.equal(await pinOf(mine), pin);
  });

  test('an archived plan can be read but not changed or joined', async () => {
    const mine = await startPlan(host, 'Old trip');
    const old = (await addIdea(host, { plan_id: mine, name: 'Museum' })).data!.id;
    await host.client.from('plans').update({ archived_at: new Date() }).eq('id', mine);
    assert.equal((await host.client.from('ideas').select().eq('id', old)).data!.length, 1);
    assert.equal((await addIdea(host, { plan_id: mine, name: 'x' })).error?.code, DENIED);
    const vote = await host.client.from('votes').insert({ idea_id: old, kind: 'up' });
    assert.equal(vote.error?.code, DENIED);
    assert.deepEqual(await enter(await join('Late'), await pinOf(mine)), { problem: 'wrong_pin' });
  });

  test('deleting a plan deletes what was in it', async () => {
    const mine = await startPlan(host, 'Gone');
    const gone = (await addIdea(host, { plan_id: mine, name: 'Museum' })).data!.id;
    await host.client.from('votes').insert({ idea_id: gone, kind: 'up' });
    await enter(await join('Guest'), await pinOf(mine));
    assert.equal((await host.client.from('plans').delete().eq('id', mine)).error, null);
    assert.deepEqual((await host.client.from('ideas').select().eq('id', gone)).data, []);
  });
});

describe('photos', () => {
  const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const bucket = ({ client }: Person) => client.storage.from('photos');

  test('only people in the plan can open a photo', async () => {
    const path = `${idea}/${crypto.randomUUID()}.jpg`;
    assert.equal((await bucket(editor).upload(path, photo)).error, null);
    const saved = await editor.client.from('ideas').update({ photo: path }).eq('id', idea);
    assert.equal(saved.error, null);
    assert.equal((await bucket(viewer).download(path)).error, null);
    assert.ok((await bucket(stranger).download(path)).error);
    assert.ok((await bucket(stranger).createSignedUrl(path, 60)).error);
    assert.ok((await connect().storage.from('photos').download(path)).error);
  });

  test('viewers and strangers cannot upload, and only pictures are allowed', async () => {
    const path = () => `${idea}/${crypto.randomUUID()}.jpg`;
    assert.ok((await bucket(viewer).upload(path(), photo)).error);
    assert.ok((await bucket(stranger).upload(path(), photo)).error);
    const page = new Blob(['<script>'], { type: 'text/html' });
    assert.ok((await bucket(editor).upload(path(), page)).error);
  });
});

describe('live updates', { timeout: 20_000 }, () => {
  const listen = async ({ client }: Person) => {
    const heard: string[] = [];
    await new Promise<void>((ready, fail) => {
      client
        .channel(crypto.randomUUID())
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'plans' }, (change) =>
          heard.push(change.new.id),
        )
        .on('system', {}, ({ status }) => status === 'ok' && ready())
        .subscribe((status, error) => error && fail(error));
    });
    return heard;
  };

  test('friends hear about a new idea, strangers do not', async () => {
    const [friend, outsider] = await Promise.all([listen(viewer), listen(stranger)]);
    await addIdea(editor, { plan_id: plan, name: 'Fresh idea' });
    for (let i = 0; i < 80 && !friend.length; i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 500));
    await Promise.all([viewer, stranger].map(({ client }) => client.removeAllChannels()));
    assert.ok(friend.includes(plan));
    assert.deepEqual(outsider, []);
  });
});
