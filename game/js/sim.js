// Sailing simulation: ships, wind, the helm, the shoals and the weather gauge.
// Conventions: heading h points the bow along (sin h, cos h) in the x/z plane;
// port (left) is (cos h, -sin h), starboard is (-cos h, sin h). Positive helm turns to port.
// Pure functions; the renderer only reads the records they update.

import { SAIL, GAUGE, WORLD } from './config.js';
import { riggerFactor, cargoSpeedFactor, repairStep } from './crew.js';

export function makeShip(spec) {
  return {
    id: spec.id ?? spec.name,
    name: spec.name,
    kind: spec.kind ?? 'player',
    cls: spec.cls ?? 'brig',
    x: spec.x ?? 0,
    z: spec.z ?? 0,
    heading: spec.heading ?? 0,
    speed: spec.speed ?? 0,
    rudder: 0,
    helm: 0,
    sail: spec.sail ?? 2,
    length: spec.length ?? 26,
    beam: spec.beam ?? 7,
    maxSpeed: spec.maxSpeed ?? 9,
    hull: spec.hull ?? 150,
    hullMax: spec.hull ?? 150,
    sailHealth: 1,
    guns: spec.guns ?? 6,
    crew: { gunners: 12, riggers: 8, carpenters: 4, ...(spec.crew ?? {}) },
    morale: spec.morale ?? 0.7,
    cargo: { gold: 60, supplies: 40, powder: 60, rum: 4, ...(spec.cargo ?? {}) },
    reload: { port: 0, starboard: 0 },
    ammo: 'round',
    gauge: 0,
    upgrades: {},
    loot: spec.loot ?? { gold: 0, supplies: 0, powder: 0, crew: 0 },
    faction: spec.faction ?? (spec.kind === 'navy' ? 'admiralty' : spec.kind === 'merchant' ? 'guild' : null),
    captain: spec.captain ?? null,
    hunter: !!spec.hunter,
    rival: spec.rival ?? null,
    route: spec.route ?? null,
    escortOf: spec.escortOf ?? null,
    alive: true,
    struck: false,
    sinking: 0,
  };
}

export function forward(h) {
  return [Math.sin(h), Math.cos(h)];
}
export function sideVector(h, side) {
  return side === 'port' ? [Math.cos(h), -Math.sin(h)] : [-Math.cos(h), Math.sin(h)];
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/**
 * Point of sail. wind.dir is the direction the wind blows TOWARDS.
 * Returns the fraction of top speed this heading allows: in irons near the eye of the wind,
 * best on a broad reach, a little less running dead downwind.
 */
export function sailPolar(heading, windDir) {
  const off = Math.abs(wrapAngle(heading - windDir)); // 0 = running, PI = straight into the wind
  const fromWind = Math.PI - off; // angle between bow and where the wind comes from
  if (fromWind < SAIL.noGoAngle) return SAIL.ironsFactor;
  const t = (fromWind - SAIL.noGoAngle) / (Math.PI - SAIL.noGoAngle); // 0 close-hauled .. 1 running
  // close-hauled 0.55, beam reach ~0.95, broad reach 1.0, running 0.82
  return 0.55 + 0.45 * Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.5) - Math.max(0, t - 0.7) * 0.6;
}

export function targetSpeed(ship, wind) {
  const sailSet = [0, 0.38, 0.72, 1][ship.sail];
  const canvas = 0.35 + 0.65 * ship.sailHealth;
  return ship.maxSpeed * wind.strength * sailPolar(ship.heading, wind.dir) * sailSet * canvas * riggerFactor(ship) * cargoSpeedFactor(ship) * (ship.tideDrag ?? 1);
}

/** Advance one ship by dt seconds. Returns nothing; mutates the record. */
export function stepShip(ship, wind, dt) {
  if (!ship.alive) return;
  if (ship.struck) {
    ship.speed = Math.max(0, ship.speed - SAIL.decel * dt);
  } else {
    const target = targetSpeed(ship, wind);
    const rate = ship.speed < target ? SAIL.accel : SAIL.decel;
    ship.speed += Math.sign(target - ship.speed) * Math.min(Math.abs(target - ship.speed), rate * dt);
  }
  ship.rudder += (ship.helm - ship.rudder) * Math.min(1, SAIL.rudderResponse * dt);
  const bite = Math.min(1, 0.25 + ship.speed / (SAIL.minSteerSpeed * 3));
  const nimble = (0.8 + 0.2 * riggerFactor(ship)) * (26 / ship.length) ** 0.4;
  ship.heading = wrapAngle(ship.heading + ship.rudder * SAIL.turnRate * bite * nimble * dt);
  const [fx, fz] = forward(ship.heading);
  ship.x += fx * ship.speed * dt;
  ship.z += fz * ship.speed * dt;
  ship.reload.port = Math.max(0, ship.reload.port - dt);
  ship.reload.starboard = Math.max(0, ship.reload.starboard - dt);
  repairStep(ship, dt, (ship.tideDrag ?? 1) < 1 ? 0 : 1); // no carpenter patches a seam in the black water
}

/** Keep ships off the rocks and inside the chart. Returns the impact speed (0 when clear). */
export function collideIslands(ship, islands) {
  let impact = 0;
  for (const isl of islands) {
    const dx = ship.x - isl.x;
    const dz = ship.z - isl.z;
    const d = Math.hypot(dx, dz);
    const min = isl.radius + ship.beam * 0.6;
    if (d < min && d > 0.0001) {
      const push = min - d;
      ship.x += (dx / d) * push;
      ship.z += (dz / d) * push;
      const [fx, fz] = forward(ship.heading);
      const into = -(fx * dx + fz * dz) / d; // how directly the bow points at the shore
      if (into > 0.2) impact = Math.max(impact, ship.speed * into);
      ship.speed *= 0.35;
    }
  }
  const lim = WORLD.size / 2 - WORLD.edgeMargin;
  if (Math.abs(ship.x) > lim || Math.abs(ship.z) > lim) {
    ship.x = Math.max(-lim, Math.min(lim, ship.x));
    ship.z = Math.max(-lim, Math.min(lim, ship.z));
    ship.speed *= 0.9;
  }
  return impact;
}

/** Ships cannot sail through one another. */
export function collideShips(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  const min = (a.beam + b.beam) * 0.5 + (a.length + b.length) * 0.15;
  if (d >= min || d < 0.0001) return false;
  const push = (min - d) / 2;
  a.x -= (dx / d) * push;
  a.z -= (dz / d) * push;
  b.x += (dx / d) * push;
  b.z += (dz / d) * push;
  a.speed *= 0.8;
  b.speed *= 0.8;
  return true;
}

/** True when `a` holds the weather gauge on `b`: a lies upwind, so b is downwind of it. */
export function holdsGauge(a, b, wind) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  if (d > GAUGE.radius || d < 1) return false;
  const downwind = (dx * Math.sin(wind.dir) + dz * Math.cos(wind.dir)) / d;
  return downwind > 0.35;
}

/** Charge or bleed a ship's gauge meter against its nearest foe. */
export function stepGauge(ship, foe, wind, dt) {
  if (foe && foe.alive && !foe.struck && holdsGauge(ship, foe, wind)) ship.gauge = Math.min(1, ship.gauge + dt / GAUGE.chargeTime);
  else ship.gauge = Math.max(0, ship.gauge - GAUGE.decay * dt * 0.2);
}

/** The wind backs and veers slowly; a seeded walk so runs are repeatable. */
export function stepWind(wind, dt, rand) {
  wind.drift += (rand() - 0.5) * 0.02 * dt;
  wind.drift *= 1 - 0.05 * dt;
  wind.dir = wrapAngle(wind.dir + wind.drift * dt);
  return wind;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
