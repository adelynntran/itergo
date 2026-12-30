import assert from 'node:assert/strict';
import { loadEnvFile } from 'node:process';
import { before, test } from 'node:test';

import { createClient } from '@supabase/supabase-js';

loadEnvFile('.env.local');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY!;
const password = 'correct horse';

const connect = () => createClient(url, key, { auth: { persistSession: false } });

async function join(name: string) {
  const client = connect();
  const email = `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`;
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: { name } },
  });
  if (error) throw error;
  return { client, email, id: data.user!.id };
}

let mai: Awaited<ReturnType<typeof join>>;
let sam: Awaited<ReturnType<typeof join>>;

before(async () => {
  [mai, sam] = await Promise.all([join('Mai'), join('Sam')]);
});

test('signing up saves the name', async () => {
  const { data } = await mai.client.from('profiles').select('name');
  assert.deepEqual(data, [{ name: 'Mai' }]);
});

test('the wrong password is refused', async () => {
  const { data, error } = await connect().auth.signInWithPassword({
    email: mai.email,
    password: 'wrong horse',
  });
  assert.equal(error?.code, 'invalid_credentials');
  assert.equal(data.session, null);
});

test('the right password works', async () => {
  const { data } = await connect().auth.signInWithPassword({ email: mai.email, password });
  assert.equal(data.user?.id, mai.id);
});

test('short passwords are refused', async () => {
  const { error } = await connect().auth.signUp({
    email: `short-${crypto.randomUUID()}@example.com`,
    password: 'seven77',
    options: { data: { name: 'Short' } },
  });
  assert.equal(error?.code, 'weak_password');
});

test('an account needs a name', async () => {
  const { error } = await connect().auth.signUp({
    email: `blank-${crypto.randomUUID()}@example.com`,
    password,
    options: { data: { name: '   ' } },
  });
  assert.ok(error);
});

test("nobody can read or change someone else's profile", async () => {
  const read = await sam.client.from('profiles').select().eq('id', mai.id);
  assert.deepEqual(read.data, []);

  const change = await sam.client
    .from('profiles')
    .update({ name: 'Hacked' })
    .eq('id', mai.id)
    .select();
  assert.deepEqual(change.data, []);

  const { data } = await mai.client.from('profiles').select('name').single();
  assert.equal(data?.name, 'Mai');
});

test('signed-out people see nothing', async () => {
  const { data, error } = await connect().from('profiles').select();
  assert.equal(data, null);
  assert.equal(error?.code, '42501');
});

test('profiles cannot be moved to another account', async () => {
  const { error } = await mai.client.from('profiles').update({ id: sam.id }).eq('id', mai.id);
  assert.equal(error?.code, '42501');
});
