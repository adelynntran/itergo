'use dom';

import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';

import type { DOMProps } from 'expo/dom';
import maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';

import type { Spot } from '@/lib/plans';

const STYLE = 'https://tiles.openfreemap.org/styles/positron';

export type Pin = Spot & { id: string; name: string };

type MapProps = {
  height: string;
  pins?: Pin[];
  me?: Spot | null;
  look?: Spot | null;
  picking?: boolean;
  onOpen?: (id: string) => Promise<void>;
  onMove?: (spot: Spot) => Promise<void>;
  dom?: DOMProps;
};

const NO_PINS: Pin[] = [];

export default function Map({ height, pins = NO_PINS, me, look, picking, onOpen, onMove }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const handlers = useRef({ onOpen, onMove });
  const first = useRef(look);

  useEffect(() => {
    handlers.current = { onOpen, onMove };
  });

  useEffect(() => {
    let made: maplibregl.Map;
    try {
      made = new maplibregl.Map({
        container: box.current!,
        style: STYLE,
        center: first.current ?? [10, 30],
        zoom: first.current ? 13 : 0.8,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: false },
      });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    made.touchZoomRotate.disableRotation();
    made.on('style.load', () => setFailed(false));
    made.on('error', () => !made.isStyleLoaded() && setFailed(true));
    made.on('moveend', () => {
      const { lat, lng } = made.getCenter().wrap();
      handlers.current.onMove?.({ lat, lng });
    });
    setMap(made);
    return () => made.remove();
  }, []);

  useEffect(() => {
    if (!map) return;
    const markers = pins.map((pin, i) => {
      const button = document.createElement('button');
      const tag = document.createElement('span');
      const name = document.createElement('b');
      button.className = 'pin';
      button.ariaLabel = `${i + 1} ${pin.name}`;
      name.textContent = ` ${pin.name}`;
      tag.append(`${i + 1}`, name);
      button.append(tag);
      button.onclick = () => handlers.current.onOpen?.(pin.id);
      return new maplibregl.Marker({ element: button, anchor: 'bottom' }).setLngLat(pin).addTo(map);
    });

    // Names that would cover another tag shrink to their number.
    const tidy = () => {
      const buttons = markers.map((marker) => marker.getElement());
      buttons.forEach((button) => button.classList.remove('short'));
      const boxes = buttons.map((button) => button.firstElementChild!.getBoundingClientRect());
      buttons.forEach((button, i) => {
        const covers = boxes.some(
          (other, j) =>
            i !== j &&
            boxes[i].left < other.right &&
            other.left < boxes[i].right &&
            boxes[i].top < other.bottom &&
            other.top < boxes[i].bottom,
        );
        button.classList.toggle('short', covers);
      });
    };

    if (pins.length && !first.current) {
      const bounds = new maplibregl.LngLatBounds();
      pins.forEach((pin) => bounds.extend(pin));
      map.fitBounds(bounds, { padding: 70, maxZoom: 14, animate: false });
    }
    tidy();
    map.on('moveend', tidy);
    return () => {
      map.off('moveend', tidy);
      markers.forEach((marker) => marker.remove());
    };
  }, [map, pins]);

  useEffect(() => {
    if (!map || !look) return;
    first.current = look;
    map.jumpTo({ center: look, zoom: 14 });
  }, [map, look]);

  useEffect(() => {
    if (!map || !me) return;
    const dot = document.createElement('div');
    dot.className = 'me';
    dot.role = 'img';
    dot.ariaLabel = 'You are here';
    const marker = new maplibregl.Marker({ element: dot }).setLngLat(me).addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, me]);

  return (
    <div className="itergo-map" style={{ height }}>
      <div ref={box} />
      {picking && <div className="cross" />}
      {failed && <p className="failed">The map didn&apos;t load. Check your internet.</p>}
    </div>
  );
}
