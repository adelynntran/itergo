import * as Location from 'expo-location';

import type { Spot } from './plans';

export async function whereAmI(): Promise<Spot | null> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const { coords } = await Location.getCurrentPositionAsync();
    return { lat: coords.latitude, lng: coords.longitude };
  } catch {
    return null;
  }
}
