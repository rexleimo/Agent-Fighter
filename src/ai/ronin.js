// RONIN is a rule-based agent. It uses the same public observations as a
// challenger. Each call to createPolicy starts with fresh match memory.
export function createPolicy() {
  let reads = 0,
    lastMove = '',
    catches = 0,
    antiRush = 0,
    advances = 0;
  return function ronin(o) {
    const { self: s, opponent: b, derived: d, frameData: f, kit } = o;
    const r = d.inRange,
      gap = d.distanceX;
    const volley = kit.archetype === 'volley',
      rush = kit.archetype === 'rush';
    const meter = s.meter,
      ex = s.canEx && r.ex,
      ult = s.canSuper && r.super;
    const grounded = b.y >= -2;
    const projectile = d.incomingProjectileIn;
    // Track opponent habits only within this match.
    if (b.moveId && (b.moveId !== lastMove || b.moveFrame < 6)) {
      reads++;
      if (['dash', 'walk_f'].includes(b.moveId)) advances++;
      if (['parry', 'dodge', 'block'].includes(b.moveId)) catches++;
      if (['throw', 'dp', 'lp', 'lk'].includes(b.moveId)) antiRush++;
    }
    lastMove = b.moveId;
    const lead = o.timer < 6 && d.hpLead > 90;
    const hurt = Math.max(b.hitstun, b.blockstun, d.opponentRecoveryLeft || 0);
    const counter = b.counterWindow > 0 || d.opponentParrying || d.opponentDodging || d.opponentBlocking;
    const danger = projectile != null && projectile <= 6;
    if (s.hitstun > 5 || s.wakeup > 5 || s.blockstun > 5) return 'block';
    // Confirm a hit before chaining into an available cancel.
    if (s.moveId && s.state !== 'dash') {
      if (f.hitLanded && b.state !== 'knockdown' && !b.invuln) {
        const legal = s.cancelInto || [];
        const order = volley
          ? ['mp', 'hp', 'ex', 'super', 'special', 'hk']
          : ['mp', 'hp', 'super', 'ex', 'special', 'hk'];
        for (const id of order)
          if (
            id !== s.moveId &&
            legal.includes(id) &&
            r[id] &&
            (id !== 'ex' || ex) &&
            (id !== 'super' || ult)
          )
            return id;
      }
      if (
        volley &&
        f.phase === 'recovery' &&
        f.moveId === 'special' &&
        ex &&
        gap > 185 &&
        b.state !== 'knockdown'
      )
        return 'ex';
      if (f.totalFrames - f.frame > 5) return 'block';
    }
    if (b.state === 'knockdown') {
      if (gap > 180 && !volley) return 'walk_f';
      if (volley && b.wakeup <= 12 && r.special) return ex ? 'ex' : 'special';
      if (gap < 130 && b.wakeup > 7) return 'walk_b';
      return gap > 140 ? 'walk_f' : 'block';
    }
    if (danger && s.y === 0) return 'parry';
    if (!volley && !b.invuln && !b.counterWindow && !d.opponentParrying && grounded && r.lp && gap < 133)
      return 'lp';
    if (counter && grounded && r.throw) return 'throw';
    if (b.invuln > 3 && !d.opponentDodging) {
      if (d.incomingHit && b.moveId !== 'throw') return 'parry';
      if (r.hp && b.invuln <= 7 && !b.moveId) return 'hp';
      return 'block';
    }
    if (r.dp && !d.opponentBlocking && !b.invuln && !b.counterWindow && (!hurt || d.opponentAirborne))
      return 'dp';
    if ((d.incomingHit || d.boxOverlap) && b.moveId !== 'throw' && !hurt && s.y === 0) {
      if (b.state === 'attack' && d.opponentStartupLeft > 4 && r.lk) return 'lk';
      return 'parry';
    }
    if (r.throw && !b.invuln && grounded && (b.armorLeft || catches > reads * 0.22 || hurt >= 6))
      return 'throw';
    if (d.opponentAirborne && r.dp) return 'dp';
    if (hurt >= 10 && r.hp) return 'hp';
    if (r.lk && !hurt && grounded && !b.invuln) return 'lk';
    if (r.mp && !b.invuln) return 'mp';
    if (r.mk && !b.invuln) return 'mk';
    if (projectile != null && projectile < 15 && !s.y) return 'block';
    if (volley) {
      if (ult && (hurt > 6 || b.hp < 150 || meter > 165)) return 'super';
      if (ex) return 'ex';
      if (r.special) return 'special';
      if (r.fireball && s.availableActions.includes('fireball')) return 'fireball';
    }
    if (ult && kit.archetype !== 'counter') return 'super';
    if (ex && kit.archetype !== 'counter') return 'ex';
    if (r.special && (rush || kit.archetype === 'multi' || d.opponentAirborne)) return 'special';
    if (r.hk && !(b.state === 'dash' && gap < 200)) return 'hk';
    if (lead && gap > 230 && d.stallLevel === 0 && o.timer < 2) return 'block';
    if (gap > 285 && (advances <= 2 || antiRush < 3)) return 'dash';
    if (b.state === 'dash' && gap < 233) return 'walk_b';
    return 'walk_f';
  };
}
