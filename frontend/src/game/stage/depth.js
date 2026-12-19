// Keep the simulation plane fixed. Only the distant plate follows the camera
// at reduced speed. Pre-filter the depth layers once per decoded illustration.
const plates = new WeakMap();
const tones = {
  neon: ['#46efff', '#ef448c'], warm: ['#ffac48', '#ff572e'],
  cool: ['#73f3ff', '#5497ff'], sodium: ['#ffcf76', '#ed672e'], storm: ['#a680ff', '#48ceff'],
};

function depthPlate(image, w, h) {
  if (plates.has(image)) return plates.get(image);
  const layer = globalThis.document.createElement('canvas');
  layer.width = w + 120;
  layer.height = h + 24;
  const c = layer.getContext('2d');
  const dh = Math.max(h + 70, layer.width * image.naturalHeight / image.naturalWidth);
  const y = Math.min(0, 452 - dh * 0.7);
  c.filter = 'blur(2.5px) saturate(1.4) contrast(1.12)';
  c.drawImage(image, 0, y, layer.width, dh);
  c.filter = 'none';
  // A soft transition back to sharp ground texture, then defocus the apron.
  for (let i = 0; i < 12; i++) {
    c.save();
    c.beginPath(); c.rect(0, 335 + i * 14, layer.width, 14); c.clip();
    c.globalAlpha = Math.min(1, (i + 1) / 6, (12 - i) / 3);
    c.drawImage(image, 0, y, layer.width, dh);
    c.restore();
  }
  plates.set(image, layer);
  return layer;
}

export function bloom(c, x, y, radius, color, opacity, aspect = 1) {
  c.save();
  c.translate(x, y); c.scale(1, aspect);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= opacity;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, radius);
  g.addColorStop(0, color); g.addColorStop(1, color + '00');
  c.fillStyle = g; c.fillRect(-radius, -radius, radius * 2, radius * 2);
  c.restore();
}

export function paintDepth(c, image, w, h, frame, stage, enabled) {
  const t = enabled ? frame?.frame || 0 : 0;
  const pan = enabled && frame ? ((frame.a.x + frame.b.x) / 2 - w / 2) / (w / 2) : 0;
  const dx = pan * (stage?.layers?.parallax ?? 0.4) * 88;
  const [cold, warm] = tones[stage?.layers?.ambient] || tones.neon;
  c.drawImage(depthPlate(image, w, h), -60 - dx, -12);
  if (!enabled) return;
  const power = frame?.superFlash ? 0.46 : 1;
  for (const side of [-1, 1]) {
    const color = side < 0 ? cold : warm;
    const lamp = w / 2 + side * 330 - dx;
    const x = lamp - side * 110 + Math.sin(t / 160 + side) * 52;
    const g = c.createLinearGradient(0, 0, 0, 435);
    g.addColorStop(0, color + '43'); g.addColorStop(1, color + '00');
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.62 * power;
    c.fillStyle = g;
    c.beginPath(); c.moveTo(lamp - 27, 0); c.lineTo(lamp + 28, 0);
    c.lineTo(x + 158, 435); c.lineTo(x - 167, 435); c.fill();
    c.restore();
    bloom(c, lamp, 110, 158, color, power * 0.27);
    bloom(c, x, 430, 223, color, power * 0.29, 0.18);
    bloom(c, x, 455, 163, color, power * 0.16, 0.06);
  }
  bloom(c, w / 2 - dx * 1.5, 395, 415, cold, 0.13, 0.18);
  if (frame?.superFlash) {
    c.fillStyle = 'rgba(5,5,28,.52)';
    c.fillRect(0, 0, w, h);
  }
}

export function foreground(c, frame, stage, seed) {
  const t = frame.frame;
  const colors = tones[stage?.layers?.ambient] || tones.neon;
  const direction = stage?.layers?.weather === 'rain' ? 1 : -1;
  for (let i = 0; i < 19; i++) {
    const x = (i * 389 + (seed >>> 0) % 997 + t * (0.23 + i * 0.05)) % 1030 - 35;
    const y = ((i * 193 + t * direction * (i % 4 + 1) * 0.28) % 600 + 600) % 600 - 35;
    const r = 5 + (i * 13 % 19);
    if (x > 95 && x < 865 && y < 462) continue;
    bloom(c, x, y, r, colors[i % 2], 0.19 + 0.07 * Math.sin(i + t / 16));
  }
}

// In technical mode the camera must stay 1:1 for frame and hitbox inspection.
export function camera(frame) {
  const center = (frame.a.x + frame.b.x) * 0.5;
  const spread = Math.abs(frame.a.x - frame.b.x);
  // The distant plate covers the screen independently of this transform.
  // Keep 104 px of headroom beside a cornered fighter, even at full spread.
  const altitude = Math.max(-(frame.a.y || 0), -(frame.b.y || 0));
  const verticalLimit = 1 + 0.19 * Math.max(0, 1 - altitude / 155);
  const scale = Math.min(verticalLimit, 1 + (760 - spread) / 2400, 752 / Math.max(1, spread));
  const target = 480 - center * scale;
  const x = Math.max(104 - Math.min(frame.a.x, frame.b.x) * scale,
    Math.min(856 - Math.max(frame.a.x, frame.b.x) * scale, target * 0.64 + 480 * (1 - scale) * 0.36));
  return { scale, x, y: 365 * (1 - scale) };
}
