// The pirate legend: infamy and the ranks it buys, standing with the three powers of the isles,
// the Admiralty's price on the captain's head, the tavern's league of rival captains and the
// feats a captain carries from voyage to voyage. Pure state; no DOM, no three.js.

export const FACTIONS = {
  guild: { name: 'Saltmere Guild', short: 'Guild', color: '#3f6b4c', port: 'saltmere' },
  admiralty: { name: 'Ember Admiralty', short: 'Admiralty', color: '#c4512a', port: null },
  brethren: { name: 'Brethren of the Coast', short: 'Brethren', color: '#6b2a2a', port: 'rooks' },
};

/** Ranks and what each one changes at sea. */
export const RANKS = [
  { at: 0, title: 'Unknown Sail', perk: 'Nobody knows your flag yet.' },
  { at: 60, title: 'Freebooter', perk: "Rook's Nest opens its quay to you." },
  { at: 170, title: 'Sea Wolf', perk: 'Morale never falls below a quarter: the crew believes.' },
  { at: 330, title: 'Scourge of the Shoals', perk: 'Merchantmen strike at half hull when they see your colours.' },
  { at: 540, title: 'Terror of the Strait', perk: 'Revenue cutters strike as well as merchants.' },
  { at: 820, title: 'Pirate Lord', perk: 'The Brethren sell at cost and the hunters come in pairs.' },
  { at: 1250, title: 'Crown Taker', perk: 'Songs are sung of you in every port.' },
];

/** The tavern talk: captains of the isles. All invented, all computer-run, none of them real players. */
export const RIVALS = [
  { id: 'teague', name: 'Absalom Teague', ship: 'Mourning Dove', infamy: 690, pace: 1.1 },
  { id: 'ines', name: "Ines 'Mad' Corra", ship: 'Scarlet Jenny', infamy: 430, pace: 1.4, atSea: true },
  { id: 'brann', name: 'Maudie Brann', ship: 'Low Tide', infamy: 260, pace: 0.8 },
  { id: 'quill', name: 'Harrow Quill', ship: 'Inkhorn', infamy: 150, pace: 0.9 },
  { id: 'fenwick', name: "Jory 'the Lamb' Fenwick", ship: 'Sweet Molly', infamy: 70, pace: 0.6 },
];

export const FEATS = [
  { id: 'first-hit', title: 'First Blood', text: 'Hole an enemy hull with a broadside.' },
  { id: 'raking', title: 'Weather Gauge', text: 'Fire a raking broadside from the windward side.' },
  { id: 'prize', title: 'Prize Crew', text: 'Board a ship that struck her colours.' },
  { id: 'rigging', title: 'Bare Poles', text: 'Cut an enemy’s canvas below a third with chain shot.' },
  { id: 'trader', title: 'Sharp Trader', text: 'Sell one cargo for 100 gold more than it cost.' },
  { id: 'chartmaker', title: 'Chartmaker', text: 'Discover every site on the Atlas.' },
  { id: 'contracts', title: 'Man of His Word', text: 'Complete three tavern contracts.' },
  { id: 'flotsam', title: 'Beachcomber', text: 'Haul five pieces of flotsam aboard.' },
  { id: 'hunter', title: 'Hunter Hunted', text: 'Beat the Admiralty’s pirate hunter.' },
  { id: 'rival', title: 'No Quarter, Ines', text: 'Beat the Scarlet Jenny.' },
  { id: 'pardon', title: 'Clean Slate', text: 'Buy a pardon from the harbour master.' },
  { id: 'lord', title: 'Pirate Lord', text: 'Reach the rank of Pirate Lord.' },
  { id: 'crown', title: 'The Drowned Crown', text: 'Sink the Drowned Crown.' },
];

/** What each deed is worth, and how the powers take it. */
const DEEDS = {
  'sink-merchant': { infamy: 45, bounty: 60, guild: -14, brethren: 8 },
  'take-merchant': { infamy: 55, bounty: 45, guild: -10, brethren: 10 },
  'sink-navy': { infamy: 70, bounty: 110, admiralty: -22, brethren: 12 },
  'take-navy': { infamy: 80, bounty: 90, admiralty: -18, brethren: 14 },
  'sink-hunter': { infamy: 110, bounty: 60, admiralty: -15, brethren: 15 },
  'sink-pirate': { infamy: 140, bounty: 0, brethren: -6, guild: 8, admiralty: 6 },
  'sink-ghost': { infamy: 320, bounty: 0, guild: 20, brethren: 20, admiralty: 10 },
  fragment: { infamy: 35 },
  discovery: { infamy: 8 },
  contract: { infamy: 20 },
};

export function makeLegend(name = 'Captain Vey') {
  return {
    name,
    infamy: 0,
    rank: 0,
    bounty: 0,
    standing: { guild: 10, admiralty: 0, brethren: 0 },
    rivals: RIVALS.map((r) => ({ ...r, sunk: false })),
    hunters: 0,
    counts: { flotsam: 0, contracts: 0, prizes: 0 },
    feats: new Set(),
  };
}

export function rankOf(infamy) {
  let r = 0;
  for (let i = 0; i < RANKS.length; i++) if (infamy >= RANKS[i].at) r = i;
  return r;
}

/**
 * Record a deed. Returns { promoted, rank } so the HUD can sound the promotion.
 * kind is a DEEDS key or a free bonus { infamy, faction, standing }.
 */
export function addDeed(L, kind, extra = {}) {
  const d = { ...(DEEDS[kind] ?? {}), ...extra };
  L.infamy += d.infamy ?? 0;
  L.bounty += d.bounty ?? 0;
  for (const f of Object.keys(FACTIONS)) if (d[f]) L.standing[f] = Math.max(-100, Math.min(100, L.standing[f] + d[f]));
  const before = L.rank;
  L.rank = rankOf(L.infamy);
  return { promoted: L.rank > before, rank: L.rank };
}

/** A word for a standing number. */
export function standingWord(v) {
  if (v <= -60) return 'At war';
  if (v <= -25) return 'Hostile';
  if (v < 15) return 'Wary';
  if (v < 45) return 'Friendly';
  return 'Allied';
}

/** Price multiplier at a port held by faction f: friends pay less, enemies pay through the nose. */
export function priceFactor(L, f) {
  const s = L.standing[f] ?? 0;
  let k = 1.08 - s * 0.004; // 0.68 .. 1.48
  if (f === 'brethren' && L.rank >= 5) k = Math.min(k, 0.8);
  return Math.max(0.68, Math.min(1.48, k));
}

/** May the ship tie up here? Rook's Nest wants a name; the Guild bars a sworn enemy. */
export function portWelcome(L, f) {
  if (f === 'brethren' && L.rank < 1) return { ok: false, why: "Rook's Nest does not know your flag. Come back a Freebooter (60 infamy)." };
  if (f === 'guild' && L.standing.guild <= -60) return { ok: false, why: 'The Guild has chained the harbour mouth against you. Buy a pardon or win them back.' };
  return { ok: true };
}

/** Gold the harbour master asks for a pardon: clears the bounty and makes peace with the Admiralty. */
export function pardonCost(L) {
  return Math.round(L.bounty * 0.6 + 40);
}
export function buyPardon(L, ship) {
  const cost = pardonCost(L);
  if (L.bounty <= 0 || ship.cargo.gold < cost) return false;
  ship.cargo.gold -= cost;
  L.bounty = 0;
  L.standing.admiralty = Math.max(L.standing.admiralty, 0);
  L.standing.guild = Math.max(L.standing.guild, -20);
  L.feats.add('pardon');
  return true;
}

/** Bounty thresholds that send a hunter after the ship. Returns true when a new one is due. */
export function hunterDue(L) {
  const levels = [220, 520, 900];
  if (L.hunters < levels.length && L.bounty >= levels[L.hunters]) {
    L.hunters++;
    return true;
  }
  return false;
}

/** The rivals live their own lives: every minute at sea each takes a prize or two. Deterministic. */
export function stepRivals(L, minutes) {
  for (const [i, r] of L.rivals.entries()) {
    if (r.sunk) continue;
    r.infamy = Math.round(RIVALS[i].infamy + minutes * r.pace * (6 + 3 * Math.sin(minutes * 0.7 + i * 2)));
  }
}

/** Beat a rival at sea: her name comes off the board and a share of her fame comes to you. */
export function defeatRival(L, id) {
  const r = L.rivals.find((x) => x.id === id);
  if (!r || r.sunk) return 0;
  r.sunk = true;
  const share = Math.round(r.infamy * 0.35);
  addDeed(L, 'sink-pirate', { infamy: 140 + share });
  return share;
}

/** The tavern league, highest first, with the captain among them. */
export function leagueTable(L) {
  const rows = L.rivals.map((r) => ({ name: r.name, ship: r.ship, infamy: r.infamy, sunk: r.sunk, you: false }));
  rows.push({ name: L.name, ship: 'Blacktide', infamy: L.infamy, sunk: false, you: true });
  return rows.sort((a, b) => (a.sunk - b.sunk) || b.infamy - a.infamy);
}

/** Feats survive the voyage: stored in the browser when it allows. */
const STORE = 'blacktide.legend.v1';
export function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    return {};
  }
}
export function saveLegend(L, settings) {
  try {
    const old = loadSaved();
    const feats = new Set([...(old.feats ?? []), ...L.feats]);
    localStorage.setItem(STORE, JSON.stringify({ feats: [...feats], bestInfamy: Math.max(old.bestInfamy ?? 0, L.infamy), name: L.name, settings: settings ?? old.settings }));
  } catch {
    /* private window: the legend lives only this voyage */
  }
}
