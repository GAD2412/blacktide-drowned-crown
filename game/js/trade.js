// The port economy: two harbours with their own markets, trade goods that weigh in the hold,
// prices that drift with the days and sag when a captain floods them, and the tavern contracts
// that send the Blacktide across the isles. Pure state; ui.js shows it, main.js reports deeds.

import { priceFactor } from './legend.js';

/** Trade goods. Weight is tons per unit, the same scale as crew.js CARGO_WEIGHT. */
export const GOODS = {
  sugar: { label: 'Sugar', weight: 1, note: 'cane from the Shoals' },
  spice: { label: 'Spice', weight: 0.5, note: 'pepper and clove' },
  silk: { label: 'Silk', weight: 0.4, note: 'bolts from the east' },
  supplies: { label: 'Stores', weight: 1, note: 'carpenters use them' },
  powder: { label: 'Powder', weight: 0.6, note: 'a keg a gun a broadside' },
  rum: { label: 'Rum', weight: 1.2, note: 'R serves a cask all round' },
};

/** The harbours. base: price of one unit before drift and standing. */
export const PORTS = {
  saltmere: {
    name: 'Saltmere',
    faction: 'guild',
    blurb: 'Seat of the Guild. Cheap sugar, dear silk, honest shipwrights.',
    base: { sugar: 7, spice: 26, silk: 48, supplies: 2, powder: 3, rum: 6 },
  },
  rooks: {
    name: "Rook's Nest",
    faction: 'brethren',
    blurb: 'A free port of the Brethren. No questions, good prices for stolen silk.',
    base: { sugar: 15, spice: 19, silk: 74, supplies: 3, powder: 2, rum: 4 },
  },
};

export function makeMarkets() {
  const m = {};
  for (const id of Object.keys(PORTS)) m[id] = { glut: Object.fromEntries(Object.keys(GOODS).map((k) => [k, 0])) };
  return m;
}

/** Unit price today. Prices drift over a few in-game minutes; selling into a market gluts it. */
export function priceOf(markets, portId, good, legend, t, side = 'buy') {
  const P = PORTS[portId];
  const phase = Object.keys(GOODS).indexOf(good) * 1.7 + (portId === 'rooks' ? 2 : 0);
  const drift = 1 + 0.14 * Math.sin(t / 95 + phase);
  const glut = 1 - Math.min(0.45, markets[portId].glut[good] * 0.012);
  const stand = priceFactor(legend, P.faction);
  const base = P.base[good] * drift * glut;
  // the merchant's spread: buy dear, sell cheap; standing moves both
  return side === 'buy' ? Math.max(1, Math.round(base * stand * 1.08)) : Math.max(1, Math.round((base * 0.92) / stand));
}

/** Gluts ease back over time. */
export function stepMarkets(markets, dt) {
  for (const m of Object.values(markets)) for (const k of Object.keys(m.glut)) m.glut[k] = Math.max(0, m.glut[k] - dt * 0.05);
}

/** Buy n of a good. Tracks what the hold paid so a sale can tell the profit. */
export function buyGood(ship, markets, portId, good, n, legend, t) {
  const price = priceOf(markets, portId, good, legend, t, 'buy');
  if (ship.cargo.gold < price * n) return null;
  ship.cargo.gold -= price * n;
  ship.cargo[good] = (ship.cargo[good] ?? 0) + n;
  ship.paid = ship.paid ?? {};
  ship.paid[good] = (ship.paid[good] ?? 0) + price * n;
  markets[portId].glut[good] -= n * 0.5;
  return { price, cost: price * n };
}

export function sellGood(ship, markets, portId, good, n, legend, t) {
  n = Math.min(n, Math.floor(ship.cargo[good] ?? 0));
  if (n <= 0) return null;
  const price = priceOf(markets, portId, good, legend, t, 'sell');
  const held = ship.cargo[good];
  const paidEach = (ship.paid?.[good] ?? 0) / Math.max(1, held);
  ship.cargo[good] -= n;
  if (ship.paid?.[good]) ship.paid[good] = Math.max(0, ship.paid[good] - paidEach * n);
  ship.cargo.gold += price * n;
  markets[portId].glut[good] += n;
  return { price, gold: price * n, profit: Math.round((price - paidEach) * n) };
}

/**
 * Tavern contracts. kind: deliver (bring goods to a port), sink (beat ships of a kind),
 * visit (reach a site and press F), take (board a struck ship of a kind).
 */
export const CONTRACTS = [
  { id: 'sugar-run', port: 'saltmere', kind: 'deliver', good: 'sugar', need: 12, to: 'rooks', title: 'Sugar for the Nest', text: "Carry 12 sugar to Rook's Nest. The Brethren pay in silver.", reward: { gold: 120, brethren: 10 } },
  { id: 'lime-salvage', port: 'saltmere', kind: 'visit', site: 'lime-wreck', title: 'The wreck on Lime Rock', text: 'A Guild brig broke on Lime Rock with her pay chest. Find her and bring it up.', reward: { gold: 150, guild: 8, supplies: 20 } },
  { id: 'cutter-hunt', port: 'saltmere', kind: 'sink', target: 'navy', need: 1, title: 'Clear the revenue men', text: 'The Admiralty taxes the Guild to the bone. Sink or take one of its ships.', reward: { gold: 160, guild: 6 } },
  { id: 'convoy-raid', port: 'rooks', kind: 'take', target: 'merchant', need: 1, title: 'A fat Guild convoy', text: 'Make a Guild merchantman strike and board her. The Nest wants her manifest.', reward: { gold: 180, brethren: 12 } },
  { id: 'silk-run', port: 'rooks', kind: 'deliver', good: 'silk', need: 6, to: 'saltmere', title: 'Silk through the front door', text: 'Six bolts of silk landed at Saltmere under the Guild’s nose.', reward: { gold: 140, brethren: 8, guild: 4 } },
  { id: 'ash-chart', port: 'rooks', kind: 'visit', site: 'ash-vents', title: 'Sound the Ash Teeth', text: 'Chart the smoking vents of the Ash Teeth, south past Fort Cinder.', reward: { gold: 110, brethren: 6 } },
  { id: 'jenny', port: 'rooks', kind: 'sink', target: 'pirate', need: 1, title: 'Settle with Mad Ines', text: 'Ines Corra broke the Brethren’s articles. Beat the Scarlet Jenny.', reward: { gold: 260, brethren: 15 } },
];

export function makeContracts() {
  return { active: [], done: new Set(), progress: {} };
}

export function offeredAt(C, portId) {
  return CONTRACTS.filter((c) => c.port === portId && !C.done.has(c.id) && !C.active.includes(c.id));
}

export function acceptContract(C, id) {
  if (C.active.length >= 3 || C.active.includes(id)) return false;
  C.active.push(id);
  C.progress[id] = 0;
  return true;
}

/** Report an event; returns the contracts it completed (rewards still to pay). */
export function contractEvent(C, ev) {
  const done = [];
  for (const id of [...C.active]) {
    const c = CONTRACTS.find((x) => x.id === id);
    let hit = false;
    if (c.kind === 'sink' && (ev.type === 'sink' || ev.type === 'take') && ev.kind === c.target) hit = true;
    if (c.kind === 'take' && ev.type === 'take' && ev.kind === c.target) hit = true;
    if (c.kind === 'visit' && ev.type === 'visit' && ev.site === c.site) hit = true;
    if (!hit) continue;
    C.progress[id] = (C.progress[id] ?? 0) + 1;
    if (C.progress[id] >= (c.need ?? 1)) done.push(c);
  }
  return done;
}

/** At a port: hand over goods for any delivery contract bound here. */
export function deliverAt(C, ship, portId) {
  const done = [];
  for (const id of [...C.active]) {
    const c = CONTRACTS.find((x) => x.id === id);
    if (c.kind !== 'deliver' || c.to !== portId || (ship.cargo[c.good] ?? 0) < c.need) continue;
    ship.cargo[c.good] -= c.need;
    done.push(c);
  }
  return done;
}

export function finishContract(C, c) {
  C.active = C.active.filter((x) => x !== c.id);
  C.done.add(c.id);
}

export function describeProgress(C, c, ship) {
  if (c.kind === 'deliver') return `${Math.min(c.need, Math.floor(ship.cargo[c.good] ?? 0))} of ${c.need} ${c.good} aboard, for ${PORTS[c.to].name}`;
  if (c.kind === 'visit') return 'Find the site, then press F';
  return `${C.progress[c.id] ?? 0} of ${c.need}`;
}
