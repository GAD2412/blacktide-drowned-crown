// Enemy captains. They patrol until the Blacktide comes close, then work to windward for the
// gauge, turn a broadside to her, run out their guns (the telegraph: a red arc for a moment)
// and fire if she is still inside it. Merchants run when hurt and strike when beaten.

import { wrapAngle, sailPolar, forward } from './sim.js';
import { broadsideArc, inArc, shouldStrike } from './combat.js';
import { CANNON } from './config.js';

export const TELEGRAPH = 0.9; // seconds an enemy's arc glows before her guns fire

export function makeBrain(ship) {
  const b = { mode: 'patrol', cx: ship.x, cz: ship.z, orbit: Math.atan2(ship.x, ship.z), telegraph: null, provoked: !!ship.hunter, peaceful: false, aggro: ship.hunter ? 900 : ship.kind === 'pirate' ? 420 : 330 };
  if (ship.route) Object.assign(b, { mode: 'route', route: ship.route, leg: 1 });
  return b;
}

/** The next waypoint of a lane ship; advances when close. Null at the end of the lane. */
export function routeTarget(brain, ship) {
  const r = brain.route;
  let wp = r[brain.leg];
  if (Math.hypot(wp.x - ship.x, wp.z - ship.z) < 45) {
    brain.leg++;
    if (brain.leg >= r.length) return null;
    wp = r[brain.leg];
  }
  return wp;
}

function steerTo(ship, desired) {
  ship.helm = Math.max(-1, Math.min(1, wrapAngle(desired - ship.heading) * 2.2));
}

/** Pick the broadside heading that brings a side to bear on (tx, tz) without luffing into the wind. */
function broadsideHeading(ship, tx, tz, wind) {
  const bearing = Math.atan2(tx - ship.x, tz - ship.z);
  const opts = [bearing - Math.PI / 2, bearing + Math.PI / 2].map(wrapAngle);
  opts.sort((a, b) => {
    const pa = sailPolar(a, wind.dir) < 0.3 ? 3 : 0;
    const pb = sailPolar(b, wind.dir) < 0.3 ? 3 : 0;
    return pa + Math.abs(wrapAngle(a - ship.heading)) - (pb + Math.abs(wrapAngle(b - ship.heading)));
  });
  return opts[0];
}

/**
 * One decision tick. Returns {fire: side} when the guns should go off this frame,
 * {telegraph: side} while they are being run out, or null.
 */
export function thinkEnemy(ship, brain, player, wind, dt, rank = 0, leader = null) {
  if (!ship.alive) return null;
  if (ship.struck || shouldStrike(ship, rank)) {
    ship.struck = true;
    ship.helm = 0;
    ship.sail = 0;
    brain.mode = 'struck';
    return null;
  }
  const dx = player.x - ship.x;
  const dz = player.z - ship.z;
  const d = Math.hypot(dx, dz);
  const calm = brain.peaceful && !brain.provoked;
  if ((brain.mode === 'patrol' || brain.mode === 'route') && !calm && (d < brain.aggro || brain.provoked)) brain.mode = 'engage';
  if (brain.mode === 'engage' && d > Math.max(700, brain.aggro + 200)) brain.mode = brain.route ? 'route' : 'patrol';
  // a Guild merchant on the lane runs from a known pirate rather than fight
  if (brain.route && ship.kind === 'merchant' && brain.mode === 'engage' && !brain.provoked) brain.mode = 'flee';
  if (brain.mode === 'flee' && brain.route && d > 520) brain.mode = 'route';
  if (brain.mode === 'route') {
    // an escort keeps station on her charge's quarter; the charge follows the lane
    const wp = leader && leader.alive ? { x: leader.x - Math.sin(leader.heading) * 50 + Math.cos(leader.heading) * 30, z: leader.z - Math.cos(leader.heading) * 50 - Math.sin(leader.heading) * 30 } : routeTarget(brain, ship);
    if (!wp) {
      brain.arrived = true;
      return null;
    }
    steerTo(ship, Math.atan2(wp.x - ship.x, wp.z - ship.z));
    ship.sail = leader ? (Math.hypot(wp.x - ship.x, wp.z - ship.z) > 40 ? 3 : 2) : 2;
    brain.telegraph = null;
    return null;
  }
  if (ship.kind === 'merchant' && ship.hull < ship.hullMax * 0.6 && brain.mode === 'engage') brain.mode = 'flee';
  if (!player.alive) brain.mode = 'patrol';

  if (brain.mode === 'patrol') {
    brain.orbit += dt * 0.035;
    const tx = brain.cx + Math.sin(brain.orbit) * 140;
    const tz = brain.cz + Math.cos(brain.orbit) * 140;
    steerTo(ship, Math.atan2(tx - ship.x, tz - ship.z));
    ship.sail = 2;
    brain.telegraph = null;
    return null;
  }
  if (brain.mode === 'flee') {
    // run off before the wind, away from the Blacktide
    const away = Math.atan2(-dx, -dz);
    steerTo(ship, wrapAngle(away * 0.6 + wind.dir * 0.4));
    ship.sail = 3;
  } else {
    ship.ammo = ship.kind === 'navy' && player.sailHealth > 0.55 && d < CANNON.ammo.chain.range * 0.95 ? 'chain' : 'round';
    const range = broadsideArc(ship, 'port').range;
    if (d > range * 0.85) {
      // close the range, edging to windward of the target to steal the gauge
      const tx = player.x - Math.sin(wind.dir) * 70;
      const tz = player.z - Math.cos(wind.dir) * 70;
      let h = Math.atan2(tx - ship.x, tz - ship.z);
      if (sailPolar(h, wind.dir) < 0.3) h = wrapAngle(h + (wrapAngle(h - wind.dir) > 0 ? 0.8 : -0.8));
      steerTo(ship, h);
      ship.sail = 3;
    } else {
      steerTo(ship, broadsideHeading(ship, player.x, player.z, wind));
      ship.sail = d < range * 0.4 ? 1 : 2;
    }
  }

  // Guns: run out, glow, fire.
  if (brain.telegraph) {
    brain.telegraph.t -= dt;
    if (brain.telegraph.t <= 0) {
      const side = brain.telegraph.side;
      brain.telegraph = null;
      if (inArc(broadsideArc(ship, side), player.x, player.z, player.length * 0.5)) return { fire: side };
      return null;
    }
    return { telegraph: brain.telegraph.side };
  }
  for (const side of ['port', 'starboard']) {
    if (ship.reload[side] > 0) continue;
    // lead the target a little: where she will be when the guns fire
    const [fx, fz] = forward(player.heading);
    const px = player.x + fx * player.speed * TELEGRAPH;
    const pz = player.z + fz * player.speed * TELEGRAPH;
    if (inArc(broadsideArc(ship, side), px, pz, player.length * 0.3)) {
      brain.telegraph = { side, t: TELEGRAPH };
      return { telegraph: side };
    }
  }
  return null;
}
