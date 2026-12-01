// Crew and cargo: who works the guns, the rigging and the pumps, and what the hold carries.
// Every number here feeds the simulation: reload, speed, repair and the price of loot.
// Pure functions over a ship record (see makeShip in sim.js); no DOM, no three.js.

import { CANNON, CREW } from './config.js';

export const ROLES = ['gunners', 'riggers', 'carpenters'];

export const CARGO_WEIGHT = { gold: 0.02, supplies: 1, powder: 0.6, rum: 1.2, sugar: 1, spice: 0.5, silk: 0.4 };

export function crewCount(ship) {
  return ship.crew.gunners + ship.crew.riggers + ship.crew.carpenters;
}

/** Move one hand from one role to another (or from/to idle when from/to is null). */
export function reassign(ship, from, to) {
  if (from && ship.crew[from] <= 0) return false;
  if (from === to) return false;
  if (from) ship.crew[from] -= 1;
  if (to) ship.crew[to] += 1;
  return true;
}

/** Hands needed to serve every gun on one side at full rate. */
export function gunnersNeeded(ship) {
  return Math.ceil(ship.guns / CREW.gunsPerGunner);
}

/** Seconds to reload a broadside: short-handed gun crews and low morale both slow it. */
export function reloadTime(ship) {
  const need = gunnersNeeded(ship);
  const manned = Math.min(1, ship.crew.gunners / need);
  const short = 1 + (1 - manned) * 1.6;
  const morale = 0.75 + 0.5 * ship.morale; // 0.75 .. 1.25
  const drill = ship.upgrades?.drill ? 0.85 : 1;
  return (CANNON.baseReload * short * drill) / morale;
}

/** Guns that actually fire: a side never fires more guns than two hands per gun can serve. */
export function gunsManned(ship) {
  return Math.max(1, Math.min(ship.guns, Math.floor(ship.crew.gunners * CREW.gunsPerGunner + 0.001)));
}

export function capacityOf(ship) {
  return CREW.capacity + (ship.upgrades?.hold ? 50 : 0);
}

export function cargoWeight(ship) {
  let w = 0;
  for (const k of Object.keys(CARGO_WEIGHT)) w += (ship.cargo[k] ?? 0) * CARGO_WEIGHT[k];
  return w;
}

/** Speed multiplier from the hold: a full hold drags, an overloaded one drags hard. */
export function cargoSpeedFactor(ship) {
  const load = cargoWeight(ship) / capacityOf(ship);
  if (load <= 0.25) return 1;
  return Math.max(0.55, 1 - (load - 0.25) * 0.36 - Math.max(0, load - 1) * 0.5);
}

/** Speed multiplier from the rigging crew. */
export function riggerFactor(ship) {
  const r = Math.min(1, ship.crew.riggers / CREW.baseSpeedRiggers);
  return 0.72 + 0.28 * r;
}

/** Repair the hull with carpenters, spending supplies. Returns hull points mended. */
export function repairStep(ship, dt, boost = 1) {
  if (ship.hull >= ship.hullMax || ship.cargo.supplies <= 0 || ship.crew.carpenters <= 0) return 0;
  let mend = ship.crew.carpenters * CREW.repairPerCarpenter * dt * boost;
  mend = Math.min(mend, ship.hullMax - ship.hull, ship.cargo.supplies / CREW.supplyPerHull);
  ship.hull += mend;
  ship.cargo.supplies = Math.max(0, ship.cargo.supplies - mend * CREW.supplyPerHull);
  // Carpenters also patch canvas, slowly.
  ship.sailHealth = Math.min(1, ship.sailHealth + mend * 0.002);
  return mend;
}

/** Lose hands to shot: spread across roles, heaviest first. */
export function takeCasualties(ship, n) {
  let lost = 0;
  for (let i = 0; i < n; i++) {
    const role = ROLES.slice().sort((a, b) => ship.crew[b] - ship.crew[a])[0];
    if (ship.crew[role] <= 0) break;
    ship.crew[role] -= 1;
    lost++;
  }
  if (lost > 0) ship.morale = Math.max(0, ship.morale - 0.025 * lost);
  return lost;
}

/** A tot of rum all round: one cask lifts morale. */
export function serveRum(ship) {
  if (ship.cargo.rum <= 0 || ship.morale >= 1) return false;
  ship.cargo.rum -= 1;
  ship.morale = Math.min(1, ship.morale + 0.18);
  return true;
}

/** Throw cargo overboard to lighten the ship. */
export function jettison(ship, item, amount) {
  const n = Math.min(amount, ship.cargo[item] ?? 0);
  ship.cargo[item] -= n;
  return n;
}

/** What a beaten ship offers. The captain picks one: the hold cannot take it all. */
export function lootOffers(enemy) {
  const r = enemy.loot;
  return [
    { id: 'gold', label: `Strongbox: ${r.gold} gold`, apply: (s) => (s.cargo.gold += r.gold) },
    { id: 'stores', label: `Stores: ${r.supplies} supplies, ${r.powder} powder`, apply: (s) => { s.cargo.supplies += r.supplies; s.cargo.powder += r.powder; } },
    { id: 'crew', label: `Press ${r.crew} hands into your crew`, apply: (s) => { s.crew.gunners += Math.ceil(r.crew / 2); s.crew.riggers += Math.floor(r.crew / 2); s.morale = Math.min(1, s.morale + 0.05); } },
    ...(r.goods ? [{ id: 'hold', label: `Her hold: ${Object.entries(r.goods).map(([k, n]) => `${n} ${k}`).join(', ')}, to sell in port`, apply: (s) => { for (const [k, n] of Object.entries(r.goods)) s.cargo[k] = (s.cargo[k] ?? 0) + n; } }] : []),
  ];
}

export function applyLoot(ship, enemy, id) {
  const offer = lootOffers(enemy).find((o) => o.id === id);
  if (!offer) return false;
  offer.apply(ship);
  ship.morale = Math.min(1, ship.morale + 0.12);
  return true;
}

// Harbour prices (gold).
export const PORT = {
  repairPerHull: 0.6,
  supplies: 2,
  powder: 3,
  rum: 6,
  hire: 14,
  upgrades: {
    hull: { label: 'Ironwood planking', cost: 140, apply: (s) => { s.hullMax += 50; s.hull += 50; } },
    guns: { label: 'Long nines (+2 guns a side)', cost: 180, apply: (s) => { s.guns += 2; } },
    drill: { label: 'Gun drill (-15% reload)', cost: 120, apply: () => {} },
    canvas: { label: 'New sailcloth (+8% speed)', cost: 110, apply: (s) => { s.maxSpeed *= 1.08; s.sailHealth = 1; } },
    // Rook's Nest fits what the Guild's yards will not
    swivels: { label: 'Swivel guns (grapeshot kills twice the hands)', cost: 150, port: 'rooks', apply: () => {} },
    hold: { label: 'Smuggler’s hold (+50 tons of cargo)', cost: 130, port: 'rooks', apply: () => {} },
    figurehead: { label: 'Black widow figurehead (+10% morale, fear)', cost: 90, port: 'rooks', apply: (s) => { s.morale = Math.min(1, s.morale + 0.1); } },
  },
};

export function buy(ship, what, n = 1) {
  const price = PORT[what] * n;
  if (ship.cargo.gold < price) return false;
  ship.cargo.gold -= price;
  if (what === 'hire') ship.crew.riggers += n;
  else ship.cargo[what] += n;
  return true;
}

export function buyRepair(ship) {
  const missing = Math.ceil(ship.hullMax - ship.hull);
  const affordable = Math.min(missing, Math.floor(ship.cargo.gold / PORT.repairPerHull));
  if (affordable <= 0) return 0;
  ship.cargo.gold -= Math.ceil(affordable * PORT.repairPerHull);
  ship.hull += affordable;
  ship.sailHealth = 1;
  return affordable;
}

export function buyUpgrade(ship, id) {
  const up = PORT.upgrades[id];
  if (!up || ship.upgrades[id] || ship.cargo.gold < up.cost) return false;
  ship.cargo.gold -= up.cost;
  ship.upgrades[id] = true;
  up.apply(ship);
  return true;
}
