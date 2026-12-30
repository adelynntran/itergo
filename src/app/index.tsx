import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';

import { Button, Problem, Screen, Title } from '@/components/ui';
import { supabase } from '@/lib/supabase';

type Profile = { name?: string; problem?: string };

async function getProfile(): Promise<Profile> {
  const { data, status } = await supabase.from('profiles').select('name').single();
  if (data) return { name: data.name };
  if (status === 0) return { problem: "Can't reach Itergo. Check your internet and try again." };
  return { problem: "Couldn't load your account. Try again." };
}

export default function Home() {
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    getProfile().then(setProfile);
  }, []);

  function retry() {
    setProfile(null);
    getProfile().then(setProfile);
  }

  return (
    <Screen>
      {!profile && <ActivityIndicator aria-label="Loading" />}
      {profile?.name && (
        <>
          <Title>Hi {profile.name}</Title>
          <Text style={{ fontSize: 16 }}>No plans yet.</Text>
        </>
      )}
      {profile?.problem && (
        <>
          <Problem>{profile.problem}</Problem>
          <Button label="Try again" onPress={retry} />
        </>
      )}
      <Button label="Sign out" onPress={() => supabase.auth.signOut({ scope: 'local' })} quiet />
    </Screen>
  );
}
