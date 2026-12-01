// The black tide: every ship the Blacktide sends to the bottom bleeds black water where she went
// down. The stain spreads for a minute, then stays for the voyage. Any hull inside it drags and
// leaks, and the Drowned Crown drinks it: the more of the sea is black, the more hull she carries
// into the fight. A ship that strikes and is boarded leaves the sea clean. Pure state; main.js
// spills it, draws it and reads what it does to each ship.

export const TIDE = {
  grow: 45, // seconds for a stain to spread to full size
  radius: 40, // metres, a stain at full size
  merge: 24, // a wreck this close to a stain deepens it instead of starting a new one
  cap: 64, // the widest one stain can grow
  drag: 0.7, // speed inside the black water
  leak: 1.2, // hull lost per second inside it
  floor: 0.25, // the tide alone never takes a hull below this share
  full: 6, // stains at full size that make the sea wholly black (level 1)
  crown: 0.4, // the Crown's extra hull at level 1
};

export function makeTide() {
  return { pools: [], level: 0, applied: 0, sunk: 0 };
}

/** A ship went down at (x, z). Returns the stain it fed. */
export function spill(T, x, z) {
  T.sunk = (T.sunk ?? 0) + 1;
  const near = T.pools.find((p) => Math.hypot(p.x - x, p.z - z) < TIDE.merge);
  if (near) {
    near.max = Math.min(TIDE.cap, near.max + TIDE.radius * 0.5);
    return near;
  }
  const pool = { x, z, r: 2, age: 0, max: TIDE.radius };
  T.pools.push(pool);
  return pool;
}

/** Spread the stains and take the level: their area against `full` stains at full size. */
export function stepTide(T, dt) {
  let area = 0;
  for (const p of T.pools) {
    p.age += dt;
    p.r = Math.max(p.r, p.max * Math.min(1, Math.sqrt(p.age / TIDE.grow)));
    area += p.r * p.r;
  }
  T.level = Math.min(1, area / (TIDE.full * TIDE.radius * TIDE.radius));
  return T.level;
}

/** Inside any stain? Stains never stack: one drag and one leak however many overlap. */
export function inTide(T, x, z) {
  for (const p of T.pools) if (Math.hypot(p.x - x, p.z - z) < p.r) return true;
  return false;
}

/** What the black water does to one ship this step. Sets ship.tideDrag for sim.targetSpeed. */
export function tideOn(T, ship, dt) {
  const inside = ship.alive && inTide(T, ship.x, ship.z);
  ship.tideDrag = inside ? TIDE.drag : 1;
  if (inside && ship.hull > ship.hullMax * TIDE.floor) ship.hull = Math.max(ship.hullMax * TIDE.floor, ship.hull - TIDE.leak * dt);
  return inside;
}

/** The Crown's share of the tide, as a fraction of her own hull. */
export function crownBonus(T) {
  return TIDE.crown * T.level;
}

/** Feed the Crown what the tide has risen since last time. Only ever the rise: never twice. */
export function feedCrown(T, crown) {
  const want = crownBonus(T);
  if (!crown.alive || want <= T.applied + 1e-4) return 0;
  crown.baseHull = crown.baseHull ?? crown.hullMax / (1 + T.applied);
  const add = crown.baseHull * (want - T.applied);
  crown.hullMax += add;
  crown.hull += add;
  T.applied = want;
  return add;
}
