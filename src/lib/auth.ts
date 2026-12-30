import { supabase } from './supabase';

const MIN_PASSWORD = 8;

type Fields = { name?: string; email: string; password: string };

export function checkFields({ name, email, password }: Fields) {
  if (name !== undefined && !name.trim()) return 'What should we call you?';
  if (name && name.trim().length > 60) return 'That name is a bit long. Keep it under 60 letters.';
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "That email doesn't look right.";
  if (!password) return 'Type your password.';
  if (name !== undefined && password.length < MIN_PASSWORD) {
    return `Use at least ${MIN_PASSWORD} characters for your password.`;
  }
  return null;
}

const messages: Record<string, string> = {
  invalid_credentials: 'Wrong email or password.',
  user_already_exists: 'That email already has an account. Try signing in.',
  email_address_invalid: "That email doesn't look right.",
  weak_password: 'Pick a stronger password.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes.',
};

export function explain(error: { name?: string; code?: string; status?: number }) {
  if (error.name === 'AuthRetryableFetchError' && !error.status) {
    return "Can't reach Itergo. Check your internet and try again.";
  }
  return messages[error.code ?? ''] ?? 'Something went wrong. Try again.';
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  return error && explain(error);
}

export async function signUp(name: string, email: string, password: string) {
  const { error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { name: name.trim() } },
  });
  return error && explain(error);
}
