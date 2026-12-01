// Broadsides. The firing arc the player sees on the water is broadsideArc(); every ball
// fired lands inside that same wedge, so the preview and the shot always agree.

import { CANNON } from './config.js';
import { reloadTime, gunsManned, takeCasualties } from './crew.js';
import { forward } from './sim.js';

export function sideAngle(heading, side) {
  return side === 'port' ? heading + Math.PI / 2 : heading - Math.PI / 2;
}

/** The wedge a broadside covers: centred on the hull, from the gun deck out to the ammo's range. */
export function broadsideArc(ship, side, ammo = ship.ammo, raking = ship.gauge >= 1) {
  const a = CANNON.ammo[ammo];
  return {
    x: ship.x,
    z: ship.z,
    angle: sideAngle(ship.heading, side),
    half: raking ? CANNON.rakingHalfArc : CANNON.halfArc,
    inner: ship.beam * 0.5,
    range: a.range * (ship.upgrades?.guns ? 1.12 : 1),
  };
}

export function inArc(arc, x, z, pad = 0) {
  const dx = x - arc.x;
  const dz = z - arc.z;
  const d = Math.hypot(dx, dz);
  if (d > arc.range + pad || d < arc.inner) return false;
  const ang = Math.atan2(dx, dz);
  let off = ang - arc.angle;
  while (off > Math.PI) off -= 2 * Math.PI;
  while (off < -Math.PI) off += 2 * Math.PI;
  return Math.abs(off) <= arc.half + Math.atan2(pad, Math.max(d, 1));
}

/** Which side (if any) bears on a target: the side whose arc holds it. */
export function bearingSide(ship, x, z, pad = 0) {
  for (const side of ['port', 'starboard']) if (inArc(broadsideArc(ship, side), x, z, pad)) return side;
  return null;
}

/**
 * Where gun i of n is laid: its muzzle on the side, its landing point inside the arc and its
 * flight. j1..j3 in 0..1 are the gun's scatter; 0.5 is the gun's true lay, which the
 * trajectory preview draws.
 */
export function aimGun(ship, arc, ammo, i, n, j1, j2, j3) {
  const [fx, fz] = forward(ship.heading);
  const t = n === 1 ? 0.5 : i / (n - 1);
  const along = (t - 0.5) * ship.length * 0.62;
  const sx = arc.x + fx * along + Math.sin(arc.angle) * arc.inner;
  const sz = arc.z + fz * along + Math.cos(arc.angle) * arc.inner;
  const spread = (t - 0.5) * 2 * arc.half * 0.85 + (j1 - 0.5) * arc.half * 0.15;
  const a = arc.angle + spread;
  const r = arc.range * (0.9 + 0.1 * j2);
  const lx = arc.x + Math.sin(a) * r;
  const lz = arc.z + Math.cos(a) * r;
  const T = ammo.flight * (r / ammo.range) * (0.95 + 0.1 * j3);
  const y0 = CANNON.muzzleHeight;
  return { x: sx, y: y0, z: sz, vx: (lx - sx) / T, vz: (lz - sz) / T, vy: (0.5 * CANNON.gravity * T * T - y0) / T, t: 0, T, gun: [sx, sz] };
}

/**
 * Fire one side. Returns the balls, or null when the side is still reloading or the
 * magazine is dry. Spends powder, starts the reload, and spends a full weather gauge.
 */
export function fireBroadside(ship, side, rand = Math.random) {
  if (!ship.alive || ship.struck || ship.reload[side] > 0) return null;
  const ammo = CANNON.ammo[ship.ammo];
  const guns = Math.min(gunsManned(ship), Math.floor(ship.cargo.powder / ammo.powder));
  if (guns <= 0) return null;
  const raking = ship.gauge >= 1;
  const arc = broadsideArc(ship, side, ship.ammo, raking);
  ship.cargo.powder -= guns * ammo.powder;
  ship.reload[side] = reloadTime(ship);
  if (raking) ship.gauge = 0;
  const balls = [];
  for (let i = 0; i < guns; i++) {
    const b = aimGun(ship, arc, ammo, i, guns, rand(), rand(), rand());
    balls.push({ ...b, owner: ship.id, ammo: ship.ammo, raking, delay: i * 0.07 + rand() * 0.05 }); // a ripple, not a single bang
  }
  return { side, arc, balls, raking };
}

/** True when the ball is inside the hull box of `ship`. */
export function ballHitsShip(ball, ship) {
  if (!ship.alive || ball.y > 6.5 || ball.y < -1.5) return false;
  const dx = ball.x - ship.x;
  const dz = ball.z - ship.z;
  const [fx, fz] = forward(ship.heading);
  const along = dx * fx + dz * fz;
  const across = dx * fz - dz * fx;
  return Math.abs(along) < ship.length * 0.5 && Math.abs(across) < ship.beam * 0.6;
}

/**
 * Advance every ball by dt. Calls onHit(ball, ship) and onSplash(ball) and drops spent balls.
 */
export function stepBalls(balls, ships, dt, onHit, onSplash) {
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    if (b.delay > 0) {
      b.delay -= dt;
      continue;
    }
    b.t += dt;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.y += b.vy * dt;
    b.vy -= CANNON.gravity * dt;
    let spent = false;
    for (const s of ships) {
      if (s.id !== b.owner && ballHitsShip(b, s)) {
        onHit?.(b, s);
        spent = true;
        break;
      }
    }
    if (!spent && b.y <= 0) {
      onSplash?.(b);
      spent = true;
    }
    if (spent) balls.splice(i, 1);
  }
}

/** Apply one ball's damage. Returns {hull, sail, crew} actually dealt. */
export function applyHit(ship, ammoId, raking, swivels = false, bonus = 1) {
  const a = CANNON.ammo[ammoId];
  const m = raking ? CANNON.rakingMultiplier : 1;
  const armour = ship.upgrades?.hull ? 0.85 : 1;
  const hull = a.hull * m * armour * bonus;
  ship.hull = Math.max(0, ship.hull - hull);
  const sail = a.sail * m;
  ship.sailHealth = Math.max(0, ship.sailHealth - sail);
  ship.wounds = (ship.wounds ?? 0) + a.crew * m * (ammoId === 'grape' && swivels ? 2 : 1);
  let crew = 0;
  while (ship.wounds >= 1) {
    ship.wounds -= 1;
    crew += takeCasualties(ship, 1);
  }
  if (ship.hull <= 0) ship.alive = false;
  return { hull, sail, crew };
}

/** A merchant strikes her colours when beaten; warships and the Crown fight on, unless the captain's name breaks them. */
export function shouldStrike(ship, rank = 0) {
  if (ship.struck) return false;
  const crew = ship.crew.gunners + ship.crew.riggers + ship.crew.carpenters;
  // a feared flag breaks them sooner: merchants at half hull for a Scourge, cutters for a Terror
  if (ship.kind === 'merchant') return ship.hull < ship.hullMax * (rank >= 3 ? 0.5 : 0.35) || crew < 6;
  if (ship.kind === 'navy' && ship.cls === 'cutter' && rank >= 4) return ship.hull < ship.hullMax * 0.3;
  return false;
}
