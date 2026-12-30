import { Link } from 'expo-router';
import { useState } from 'react';

import { Button, Field, Problem, Screen, Title } from '@/components/ui';
import { checkFields, signUp } from '@/lib/auth';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    const mistake = checkFields({ name, email, password });
    setProblem(mistake);
    if (mistake) return;

    setBusy(true);
    setProblem(await signUp(name, email, password));
    setBusy(false);
  }

  return (
    <Screen>
      <Title>Make an account</Title>
      <Field label="Name" value={name} onChangeText={setName} autoComplete="name" />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        inputMode="email"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={submit}
        autoComplete="new-password"
        placeholder="At least 8 characters"
        secureTextEntry
      />
      <Problem>{problem}</Problem>
      <Button label="Sign up" onPress={submit} busy={busy} />
      <Link href="/sign-in" replace style={{ fontSize: 16, paddingVertical: 12 }}>
        Already have an account? Sign in
      </Link>
    </Screen>
  );
}
