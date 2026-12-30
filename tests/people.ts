import { loadEnvFile } from 'node:process';

import { createClient } from '@supabase/supabase-js';

loadEnvFile('.env.local');

export const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
export const key = process.env.EXPO_PUBLIC_SUPABASE_KEY!;
export const password = 'correct horse';

export const connect = () => createClient(url, key, { auth: { persistSession: false } });

export async function join(name: string) {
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
