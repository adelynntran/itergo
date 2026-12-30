import Svg, { Rect } from 'react-native-svg';

import { ink } from '@/theme';

// Code 39: nine bars and gaps per character, w is wide.
const CODES: Record<string, string> = {
  0: 'nnnwwnwnn',
  1: 'wnnwnnnnw',
  2: 'nnwwnnnnw',
  3: 'wnwwnnnnn',
  4: 'nnnwwnnnw',
  5: 'wnnwwnnnn',
  6: 'nnwwwnnnn',
  7: 'nnnwnnwnw',
  8: 'wnnwnnwnn',
  9: 'nnwwnnwnn',
  '*': 'nwnnwnwnn',
};

export function Barcode({ text }: { text: string }) {
  let x = 0;
  const bars: { x: number; width: number }[] = [];
  for (const letter of `*${text}*`) {
    [...CODES[letter]].forEach((size, i) => {
      const width = size === 'w' ? 5 : 2;
      if (i % 2 === 0) bars.push({ x, width });
      x += width;
    });
    x += 2;
  }
  return (
    <Svg width="100%" height={70} viewBox={`0 0 ${x - 2} 70`} preserveAspectRatio="none" aria-hidden>
      {bars.map((bar) => (
        <Rect key={bar.x} x={bar.x} width={bar.width} height={70} fill={ink} />
      ))}
    </Svg>
  );
}
