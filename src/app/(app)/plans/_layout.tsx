import { Stack } from 'expo-router';

import { paper } from '@/theme';

export const unstable_settings = { anchor: 'index' };

export default function PlansLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: paper } }} />
  );
}
