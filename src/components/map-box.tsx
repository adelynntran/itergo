import type { ComponentProps } from 'react';
import { Platform, View } from 'react-native';

import { ink } from '@/theme';

import Map from './map';

type MapBoxProps = Omit<ComponentProps<typeof Map>, 'height' | 'dom'> & { height: number };

export function MapBox({ height, ...props }: MapBoxProps) {
  return (
    <View style={{ height, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: ink }}>
      <Map
        {...props}
        height={Platform.OS === 'web' ? '100%' : '100vh'}
        dom={{ scrollEnabled: false, style: { flex: 1 } }}
      />
    </View>
  );
}
