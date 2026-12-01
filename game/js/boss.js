// The Drowned Crown's fight. Three phases by hull: drowned-iron broadsides, then the Maelstrom
// (she calls whirlpools up under the Blacktide, rings that glow before they break), then the
// Drowned Choir (lantern-fire falls from her tops in tight circles while she drives harder).
// Her weakness is the lantern-heart in her stern gallery: shot that lands abaft her mizzen
// does more than double harm. Pure state; main.js applies the eruptions and draws the rings.

export const CROWN_PHASES = [
  { at: 1, name: 'The Crown wakes', hint: 'Her weak point is the green lantern-heart at her stern. Rake her from astern.' },
  { at: 0.66, name: 'The Maelstrom', hint: 'She calls the sea up under you. Steer out of the green rings before they break.' },
  { at: 0.33, name: 'The Drowned Choir', hint: 'Lantern-fire falls from her tops. Keep way on and change course.' },
];

export const STERN_BONUS = 2.2;

export function makeBoss() {
  return { phase: 0, zones: [], timer: 6, choir: 4, heartHits: 0 };
}

export function phaseOf(ship) {
  const f = ship.hull / ship.hullMax;
  return f > CROWN_PHASES[1].at ? 0 : f > CROWN_PHASES[2].at ? 1 : 2;
}

/** True when a ball landing at (x, z) strikes her abaft the mizzen: the lantern-heart. */
export function hitsLanternHeart(ship, x, z) {
  const fx = Math.sin(ship.heading), fz = Math.cos(ship.heading);
  return (x - ship.x) * fx + (z - ship.z) * fz < -ship.length * 0.22;
}

/**
 * Advance the fight. Returns events: {type:'phase', phase} on a new phase,
 * {type:'ring', zone} when a ring appears and {type:'erupt', zone, hit} when it breaks.
 */
export function stepBoss(B, crown, player, dt, rand) {
  const ev = [];
  if (!crown.alive) {
    B.zones.length = 0;
    return ev;
  }
  const ph = phaseOf(crown);
  if (ph > B.phase) {
    B.phase = ph;
    B.timer = 2.5;
    ev.push({ type: 'phase', phase: ph });
    if (ph === 2) crown.maxSpeed *= 1.15;
  }
  // the choir drives her gun crews too
  if (B.phase === 2) for (const s of ['port', 'starboard']) crown.reload[s] = Math.max(0, crown.reload[s] - dt * 0.35);
  for (let i = B.zones.length - 1; i >= 0; i--) {
    const z = B.zones[i];
    z.t += dt;
    if (z.t >= z.T) {
      const hit = player.alive && Math.hypot(player.x - z.x, player.z - z.z) < z.r + player.beam * 0.5;
      ev.push({ type: 'erupt', zone: z, hit });
      B.zones.splice(i, 1);
    }
  }
  const near = Math.hypot(player.x - crown.x, player.z - crown.z) < 520;
  if (B.phase < 1 || !near || !player.alive) return ev;
  // aim where the Blacktide will be when the ring breaks
  const lead = (T) => [player.x + Math.sin(player.heading) * player.speed * T, player.z + Math.cos(player.heading) * player.speed * T];
  B.timer -= dt;
  if (B.timer <= 0) {
    const T = 3;
    const [x, z] = lead(T * 0.85);
    const zone = { kind: 'maelstrom', x, z, r: 30 * (B.swell ?? 1), t: 0, T }; // the black tide swells her whirlpools
    B.zones.push(zone);
    ev.push({ type: 'ring', zone });
    B.timer = B.phase === 2 ? 10 : 7.5;
  }
  if (B.phase === 2) {
    B.choir -= dt;
    if (B.choir <= 0) {
      const T = 2.2;
      const [cx, cz] = lead(T);
      for (let k = 0; k < 4; k++) {
        const zone = { kind: 'lantern', x: cx + (rand() - 0.5) * 50, z: cz + (rand() - 0.5) * 50, r: 13, t: 0, T: T + k * 0.18 };
        B.zones.push(zone);
        ev.push({ type: 'ring', zone });
      }
      B.choir = 6;
    }
  }
  return ev;
}

/** What a breaking ring does to a ship caught in it. */
export function eruptOn(ship, zone) {
  if (zone.kind === 'maelstrom') {
    ship.hull = Math.max(0, ship.hull - 16);
    ship.heading += 0.9;
    ship.speed *= 0.4;
    ship.sailHealth = Math.max(0, ship.sailHealth - 0.04);
  } else {
    ship.hull = Math.max(0, ship.hull - 9);
    ship.sailHealth = Math.max(0, ship.sailHealth - 0.06);
  }
  if (ship.hull <= 0) ship.alive = false;
}
