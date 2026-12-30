import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import UPNG from 'upng-js';

import { supabase } from './supabase';

const PRINT = { width: 480, height: 200 };
const INK = [35, 30, 24];

export type Photo = { full: ArrayBuffer; print: ArrayBuffer };

// Black dots on clear paper, like a receipt printer (Floyd–Steinberg).
export function dither(rgba: Uint8Array, width: number, height: number) {
  const light = new Float32Array(width * height);
  let low = 255;
  let high = 0;
  for (let i = 0; i < light.length; i++) {
    light[i] = 0.3 * rgba[4 * i] + 0.59 * rgba[4 * i + 1] + 0.11 * rgba[4 * i + 2];
    low = Math.min(low, light[i]);
    high = Math.max(high, light[i]);
  }
  const out = new Uint8Array(rgba.length);
  for (let i = 0; i < light.length; i++) light[i] = ((light[i] - low) / (high - low || 1)) ** 0.85 * 255;
  for (let i = 0; i < light.length; i++) {
    const x = i % width;
    const dark = light[i] < 128;
    const error = light[i] - (dark ? 0 : 255);
    if (x + 1 < width) light[i + 1] += (error * 7) / 16;
    if (i + width < light.length) {
      if (x > 0) light[i + width - 1] += (error * 3) / 16;
      light[i + width] += (error * 5) / 16;
      if (x + 1 < width) light[i + width + 1] += error / 16;
    }
    if (dark) out.set([...INK, 255], 4 * i);
  }
  return out;
}

const read = async (uri: string) => (await fetch(uri)).arrayBuffer();

export async function pickPhoto(): Promise<Photo | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (picked.canceled) return null;
  const { uri, width, height } = picked.assets[0];

  // Saving a fresh copy also drops the hidden location inside the original.
  const full = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1600) full.resize(width > height ? { width: 1600 } : { height: 1600 });
  const jpeg = await (await full.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

  const cropHeight = Math.min(height, (width * PRINT.height) / PRINT.width);
  const cropWidth = (cropHeight * PRINT.width) / PRINT.height;
  const small = await ImageManipulator.manipulate(uri)
    .crop({
      originX: (width - cropWidth) / 2,
      originY: (height - cropHeight) / 2,
      width: cropWidth,
      height: cropHeight,
    })
    .resize(PRINT)
    .renderAsync();
  const png = UPNG.decode(await read((await small.saveAsync({ format: SaveFormat.PNG })).uri));
  const dots = dither(new Uint8Array(UPNG.toRGBA8(png)[0]), png.width, png.height);

  return {
    full: await read(jpeg.uri),
    print: UPNG.encode([dots.buffer as ArrayBuffer], png.width, png.height, 0),
  };
}

export const printOf = (path: string) => path.replace(/\.jpg$/, '.png');

export async function uploadPhoto(ideaId: string, photo: Photo) {
  const path = `${ideaId}/${Date.now().toString(36)}.jpg`;
  const bucket = supabase.storage.from('photos');
  const saved = await Promise.all([
    bucket.upload(path, photo.full, { contentType: 'image/jpeg' }),
    bucket.upload(printOf(path), photo.print, { contentType: 'image/png' }),
  ]);
  return saved.some(({ error }) => error) ? null : path;
}

export const removePhotos = (paths: string[]) =>
  supabase.storage.from('photos').remove(paths.flatMap((path) => [path, printOf(path)]));

const HOUR = 3600;
const links = new Map<string, { url: string; until: number }>();

export function usePhotoLink(path: string | null) {
  const [link, setLink] = useState<{ path: string; url: string } | null>(null);

  useEffect(() => {
    if (!path) return;
    let gone = false;
    (async () => {
      let known = links.get(path);
      if (!known || known.until < Date.now()) {
        const { data } = await supabase.storage.from('photos').createSignedUrl(path, HOUR);
        if (!data) return;
        known = { url: data.signedUrl, until: Date.now() + (HOUR - 300) * 1000 };
        links.set(path, known);
      }
      if (!gone) setLink({ path, url: known.url });
    })();
    return () => {
      gone = true;
    };
  }, [path]);

  return link && link.path === path ? link.url : null;
}
