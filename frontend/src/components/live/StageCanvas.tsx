import { useEffect, useRef } from 'react';
import { createStageRenderer } from '../../game/stage.js';
import type { StageCanvasProps } from '../../lib/types';

// Kept for the existing `import { type ToolState } from '.../StageCanvas'` path.
export type { ToolState } from '../../lib/types';

export function StageCanvas({ frameQueue, current, match, moves, fighters, tools, lastResult, stages }: StageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<any>(null);
  const matchRef = useRef(match);
  const roundRef = useRef<string | null>(null);
  const dirtyRef = useRef(true);
  const viewRef = useRef<any>({
    moves: {},
    fighters: [],
    current: null,
    match: null,
    lastResult: null,
    spriteTrack: { a: {}, b: {} },
    stageRegistry: null,
    ...tools,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const renderer = createStageRenderer({
      view: viewRef.current,
      stageCanvas: canvas,
      replayCanvas: document.createElement('canvas'),
    });
    rendererRef.current = renderer;
    // No stage preload here: the arena is chosen per match in draw(), so loading
    // one fixed plate at mount is what made every fight look the same venue.
    if (viewRef.current.match) renderer.ensureMatchFighters(viewRef.current.match);

    let raf = 0;
    let last = performance.now();
    let clock = 0;
    const loop = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      // Do not bank idle time while waiting for the next packet. Otherwise the
      // next six pictures are spent in two paints, followed by another gap.
      clock = frameQueue.current.length ? Math.min(clock + dt, 100) : 0;
      let played = 0;
      while (clock >= 1000 / 60 && frameQueue.current.length && played < 4) {
        clock -= 1000 / 60;
        played += 1;
        const frame = frameQueue.current.shift();
        if (!frame) break;
        current.current = frame;
        viewRef.current.current = frame;
        // Feed this frame's combat events into the impact layer so it can fire
        // the matching hit/block/ko sounds (fireSounds runs inside draw()).
        // Without this, the sound toggle exists but no hit cue ever fires.
        if (frame.events?.length) renderer.ingestLiveEvents(frame.events);
        if (frameQueue.current.length === 0) clock %= 1000 / 60;
      }
      if (played || dirtyRef.current) {
        renderer.draw(ctx, current.current, matchRef.current, canvas);
        dirtyRef.current = false;
      }
      // A KO result plays a short animated cinematic. Frames have stopped by
      // then, so keep repainting until the sequence settles.
      if (rendererRef.current?.isKoCinemaActive?.()) dirtyRef.current = true;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [current, frameQueue]);

  useEffect(() => {
    viewRef.current.moves = moves;
    dirtyRef.current = true;
  }, [moves]);

  useEffect(() => {
    viewRef.current.stageRegistry = stages;
    viewRef.current.fighters = fighters;
    dirtyRef.current = true;
  }, [fighters, stages]);

  useEffect(() => {
    Object.assign(viewRef.current, tools);
    dirtyRef.current = true;
  }, [tools]);

  useEffect(() => {
    viewRef.current.match = match;
    matchRef.current = match;
    viewRef.current.lastResult = lastResult;
    // The spectator reducer creates a new match object every 100 ms.
    // Only a genuine transition may discard in-flight effects or rewind frames.
    const id = JSON.stringify([match?.matchId, match?.round, match?.team?.round]);
    if (roundRef.current !== id) {
      roundRef.current = id;
      current.current = match?.lastFrame ?? null;
      viewRef.current.current = current.current;
      viewRef.current.spriteTrack = { a: {}, b: {} };
      rendererRef.current?.ensureMatchFighters(match);
      rendererRef.current?.resetFx();
      dirtyRef.current = true;
    }
    if (lastResult) dirtyRef.current = true;
  }, [match, lastResult, current]);

  return <canvas id="stage" ref={canvasRef} width={960} height={530} />;
}
