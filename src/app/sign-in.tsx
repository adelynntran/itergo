import { Link } from 'expo-router';
import { useState } from 'react';

import { Button, Field, Problem, Screen, Title } from '@/components/ui';
import { checkFields, signIn } from '@/lib/auth';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    const mistake = checkFields({ email, password });
    setProblem(mistake);
    if (mistake) return;

    setBusy(true);
    setProblem(await signIn(email, password));
    setBusy(false);
  }

  return (
    <Screen>
      <Title>Sign in</Title>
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
        autoComplete="current-password"
        secureTextEntry
      />
      <Problem>{problem}</Problem>
      <Button label="Sign in" onPress={submit} busy={busy} />
      <Link href="/sign-up" replace style={{ fontSize: 16, paddingVertical: 12 }}>
        New here? Make an account
      </Link>
    </Screen>
  );
}
