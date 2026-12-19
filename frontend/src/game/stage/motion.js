import { bloom } from './depth.js';
import { GROUND } from './shared.js';

const charged = new Set(['super', 'special', 'ex', 'dp', 'fireball']);

// A tapered ribbon along the real attack side. The trace is visual only;
// the box and the floating contact point still come from the kernel.
function slash(c, radius, thickness, start, end, color) {
  c.fillStyle = color;
  c.beginPath();
  const span = end - start;
  for (let i = 0; i <= 18; i++) {
    const a = start + span * i / 18;
    c.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
  }
  for (let i = 18; i >= 0; i--) {
    const a = start + span * i / 18;
    const r = radius - thickness * Math.sin(Math.PI * i / 18);
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.fill();
}

export function drawMotion(c, f, pal, t) {
  const dir = f.facing || 1;
  const move = f.moveId;
  const phase = f.phase || {};
  const skill = charged.has(move);
  const speed = Math.abs(f.vx);
  c.save();
  c.translate(f.x, GROUND + f.y);
  c.scale(dir, 1);
  c.globalCompositeOperation = 'lighter';
  if (f.state === 'dash' || f.state === 'dodge' || speed >= 8) {
    const sign = f.state === 'dodge' ? -1 : 1;
    for (let i = 0; i < 12; i++) {
      const p = ((t + 7 * i) % 15) / 15;
      c.globalAlpha = (1 - p) * 0.58;
      c.fillStyle = i % 2 ? pal.light : pal.accent;
      c.fillRect(-sign * (30 + p * 110), -8 - i * 12, -sign * (4 + i * 3), 1 + i % 3);
    }
    c.globalAlpha = 1;
    bloom(c, -40 * sign, -3, 95, pal.light, 0.45, 0.09);
  }
  if (skill && phase.phase === 'startup') {
    const p = f.moveFrame / Math.max(1, phase.startup);
    bloom(c, 42, -120, 35 + 64 * p, pal.accent, 0.65);
    c.translate(42, -120);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.09 + t * 0.23;
      slash(c, 68 - 46 * p, 4, a, a + 1.75, pal.light);
    }
  }
  const age = f.moveFrame - phase.startup;
  if (['attack', 'projectile'].includes(f.state) && age >= 0 && age < phase.active + 5) {
    const p = Math.min(1, age / Math.max(1, phase.active + 4));
    const kick = ['lk', 'mk', 'hk'].includes(move);
    const upper = move === 'dp' || f.kit === 'antiAir' && skill;
    c.translate(13, kick ? -57 : -109);
    c.scale(1, kick || upper ? 1 : 0.57);
    c.globalAlpha = (1 - p * p) * (skill ? 0.86 : 0.5);
    const radius = (skill ? 137 : kick ? 119 : 97) + p * 18;
    const angle = (upper ? -1 : 1) * (p - 0.5) * 1.3;
    slash(c, radius, skill ? 21 : 10, angle - 1.15, angle + 0.92, pal.base);
    slash(c, radius + 2, 4, angle - 1.03, angle + 0.9, '#fff6d7');
    slash(c, radius + 13, 2, angle - 0.8, angle + 0.68, pal.accent);
  }
  c.restore();
}
