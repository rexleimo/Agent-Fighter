import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReplayTick } from '../lib/types';

export function timeline(ticks: ReplayTick[]) {
  const offsets: number[] = [];
  const frames = ticks.flatMap((tick, index) =>
    tick.frames.map((frame) => ({ index, frame })));
  frames.forEach(({ index }, i) => { offsets[index] ??= i; });
  return { frames, offsets };
}

export function usePlayback(ticks: ReplayTick[] | undefined) {
  const { frames, offsets } = useMemo(() => timeline(ticks ?? []), [ticks]);
  const [position, setPosition] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const cursor = useRef(0);
  const last = Math.max(0, frames.length - 1);
  function seek(next: number) {
    cursor.current = Math.max(0, Math.min(next, last));
    setPosition(cursor.current);
  }
  function toggle() {
    if (!playing && position === last) seek(0);
    setPlaying(!playing);
  }
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let then = performance.now();
    let fraction = 0;
    function update(now: number) {
      fraction += Math.min(100, now - then) * speed * 0.06;
      then = now;
      const steps = Math.floor(fraction);
      fraction -= steps;
      if (steps) seek(cursor.current + steps);
      if (cursor.current >= last) setPlaying(false);
      else raf = requestAnimationFrame(update);
    }
    raf = requestAnimationFrame(update);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, last]);
  return {
    frame: frames[position]?.frame, index: frames[position]?.index ?? 0, playing, toggle, speed, setSpeed,
    start: () => { seek(0); setPlaying(true); },
    pause: () => setPlaying(false),
    step: (delta: number) => { setPlaying(false); seek(position + delta); },
    jump: (index: number) => { setPlaying(false); seek(offsets[index] ?? 0); },
  };
}
