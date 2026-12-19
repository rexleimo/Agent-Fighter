import { describe, expect, it } from 'vitest';
import { timeline } from '../hooks/usePlayback';
import { camera } from './stage/depth.js';
import { selectFrame } from '@web/sprite.js';

describe('spectator projection', () => {
  it('keeps six frames per tick and a partial KO tick', () => {
    const tick = (frames: number[]) => ({
      frames: frames.map(frame => ({ frame })), actions: { a: '', b: '' }, events: [], observation: {},
    });
    const track = timeline([tick([1, 2, 3, 4, 5, 6]), tick([7, 8])]);
    expect(track.frames.map(f => f.frame.frame)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(track.offsets).toEqual([0, 6]);
  });
  it('keeps the fighting plane in view for either corner', () => {
    for (const a of [40, 200, 480, 860, 920]) {
      for (const b of [40, 320, 500, 920]) {
        const view = camera({ a: { x: a }, b: { x: b } });
        for (const x of [a, b]) {
          expect(x * view.scale + view.x).toBeGreaterThanOrEqual(103.99);
          expect(x * view.scale + view.x).toBeLessThanOrEqual(856.01);
        }
      }
    }
  });
  it('separates impact, topple and landing', () => {
    const pose = (contactFreeze: number) => selectFrame({ clips: {} }, { state: 'knockdown', y: 0, vy: 0, wakeup: 21, contactFreeze }, 0);
    expect(pose(6).clipId).toBe('hitstun');
    expect(pose(2)).toEqual({ clipId: 'knockdown', idx: 0 });
    expect(pose(0)).toEqual({ clipId: 'knockdown', idx: 1 });
  });
});
