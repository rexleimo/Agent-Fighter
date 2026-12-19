// A contact has three beats: a white core, an asymmetric shard fan, then
// cooling embers. Derive each trajectory from the recorded frame and index.
export function strike(c, x, y, dir, hit, age) {
  if (age > 30) return;
  const hard = hit.knockdown || ['super', 'ex', 'dp'].includes(hit.move);
  const strength = Math.min(1.6, (hard ? 1 : 0.56) + hit.damage / 220);
  const life = 1 - age / 31;
  const tint = hit.move === 'super' ? '#ff4c49' : '#ff902e';
  c.save();
  c.translate(x, y);
  c.scale(dir * strength, strength);
  c.globalCompositeOperation = 'lighter';
  if (age < 10) {
    const r = 102 - 5 * age;
    const flare = c.createRadialGradient(0, 0, 0, 0, 0, r);
    flare.addColorStop(0, '#fffbd4');
    flare.addColorStop(0.26, tint + '99');
    flare.addColorStop(1, '#ff5a0000');
    c.globalAlpha = 1 - age / 10;
    c.fillStyle = flare;
    c.fillRect(-r, -r, r * 2, r * 2);
    c.fillStyle = '#ffebab';
    c.beginPath();
    c.moveTo(-96, 0); c.lineTo(0, -4); c.lineTo(134, 0); c.lineTo(0, 4); c.fill();
  }
  for (let i = 0; i < (hard ? 32 : 22); i++) {
    const rand = Math.abs(Math.sin((hit.frame + 41) * (i + 3) * 37.236));
    const a = i * 2.4 + rand * 0.45;
    const dx = Math.cos(a) + 0.29;
    const dy = Math.sin(a) * 0.87;
    const head = (24 + rand * 63) * (0.56 + 1.75 * (1 - Math.exp(-age / 8)));
    const length = Math.max(2, head * Math.pow(0.77, age));
    const width = (i % 4 === 0 ? 7 : 3.3) * life * life;
    const fall = age * age * 0.09;
    const base = head - length;
    c.globalAlpha = life;
    c.fillStyle = i % 3 ? '#ffe57e' : tint;
    c.beginPath();
    c.moveTo(dx * head, dy * head + fall);
    c.lineTo(dx * base - dy * width, dy * base + dx * width + fall);
    c.lineTo(dx * (base - 9 * life), dy * (base - 9 * life) + fall);
    c.lineTo(dx * base + dy * width, dy * base - dx * width + fall);
    c.fill();
  }
  c.restore();
  c.save();
  c.globalAlpha = Math.min(1, life * 2);
  c.translate(Math.min(910, Math.max(50, x + dir * (52 + age))), y - 53 - age * 1.6);
  c.transform(1, 0, -0.18, 1, 0, 0);
  c.lineJoin = 'round';
  c.font = '900 ' + Math.round(18 + strength * 8) + 'px Arial';
  c.lineWidth = 5; c.strokeStyle = '#210e19';
  c.strokeText('−' + hit.damage, 0, 0);
  c.fillStyle = hard ? '#ffab51' : '#fff4bf';
  c.fillText('−' + hit.damage, 0, 0);
  c.restore();
}
