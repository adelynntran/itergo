import { useState } from 'react';
import { useWindowDimensions } from 'react-native';

import type { Spot } from '@/lib/plans';
import { whereAmI } from '@/lib/where';

import { MapBox } from './map-box';
import { Button, Problem, Sheet, TextButton, Txt } from './ui';

type PickerProps = { start: Spot | null; onPick: (spot: Spot) => void; onClose: () => void };

export function SpotPicker({ start, onPick, onClose }: PickerProps) {
  const { height } = useWindowDimensions();
  const [look, setLook] = useState(start);
  const [spot, setSpot] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);

  async function goToMe() {
    const here = await whereAmI();
    setProblem(here ? null : "Can't see where you are. Move the map instead.");
    if (here) setLook(here);
  }

  return (
    <Sheet still title="Where is it?" onClose={onClose}>
      <Txt>Move the map until the cross is on it.</Txt>
      <MapBox picking height={Math.min(300, Math.round(height * 0.34))} look={look} onMove={async (moved) => setSpot(moved)} />
      <TextButton label="Go to where I am" onPress={goToMe} />
      <Problem>{problem}</Problem>
      <Button
        label="Put it here"
        onPress={() => (spot ? onPick(spot) : setProblem('Move the map first.'))}
      />
    </Sheet>
  );
}
