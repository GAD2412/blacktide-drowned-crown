// Unit tests for the systems around the sea: the legend, the port economy and contracts,
// and the Drowned Crown's fight. `node --test tests/systems.test.mjs`
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeShip } from '../game/js/sim.js';
import { makeLegend, addDeed, rankOf, RANKS, priceFactor, portWelcome, buyPardon, hunterDue, defeatRival, leagueTable, stepRivals } from '../game/js/legend.js';
import { makeMarkets, priceOf, buyGood, sellGood, makeContracts, acceptContract, contractEvent, deliverAt, finishContract } from '../game/js/trade.js';
import { makeBoss, stepBoss, phaseOf, hitsLanternHeart, eruptOn } from '../game/js/boss.js';
import { applyHit, shouldStrike } from '../game/js/combat.js';
import { cargoSpeedFactor, buyUpgrade, lootOffers, applyLoot } from '../game/js/crew.js';
import { makeBrain, thinkEnemy } from '../game/js/ai.js';

const ship = (o = {}) => makeShip({ name: 't', ...o });

test('deeds raise infamy, ranks and the bounty, and move the powers', () => {
  const L = makeLegend('Test');
  const r = addDeed(L, 'sink-navy');
  assert.equal(L.infamy, 70);
  assert.equal(L.bounty, 110);
  assert.ok(L.standing.admiralty < 0 && L.standing.brethren > 0);
  assert.ok(r.promoted);
  assert.equal(RANKS[rankOf(L.infamy)].title, 'Freebooter');
});

test("standing sets prices; Rook's Nest wants a Freebooter", () => {
  const L = makeLegend();
  assert.equal(portWelcome(L, 'brethren').ok, false);
  L.infamy = 60;
  L.rank = rankOf(60);
  assert.equal(portWelcome(L, 'brethren').ok, true);
  L.standing.guild = 80;
  const friendly = priceFactor(L, 'guild');
  L.standing.guild = -80;
  assert.ok(priceFactor(L, 'guild') > friendly);
  assert.equal(portWelcome(L, 'guild').ok, false);
});

test('a bounty past 220 sends one hunter; a pardon clears it', () => {
  const L = makeLegend();
  const s = ship({ cargo: { gold: 1000 } });
  L.bounty = 230;
  assert.ok(hunterDue(L));
  assert.ok(!hunterDue(L));
  assert.ok(buyPardon(L, s));
  assert.equal(L.bounty, 0);
  assert.ok(L.feats.has('pardon'));
});

test('beating a rival takes her off the board and shares her fame', () => {
  const L = makeLegend();
  stepRivals(L, 3);
  const share = defeatRival(L, 'ines');
  assert.ok(share > 100);
  const table = leagueTable(L);
  assert.ok(table[table.length - 1].sunk);
  assert.ok(table.find((r) => r.you).infamy > 0);
});

test('buy cheap, sell dear: sugar from Saltmere sells at a profit in the Nest; selling gluts', () => {
  const L = makeLegend();
  const m = makeMarkets();
  const s = ship({ cargo: { gold: 500 } });
  const bought = buyGood(s, m, 'saltmere', 'sugar', 10, L, 0);
  assert.ok(bought);
  const p1 = priceOf(m, 'rooks', 'sugar', L, 0, 'sell');
  const sold = sellGood(s, m, 'rooks', 'sugar', 10, L, 0);
  assert.ok(sold.profit > 0);
  assert.ok(priceOf(m, 'rooks', 'sugar', L, 0, 'sell') < p1);
});

test('a full hold of trade goods slows the ship; the smuggler’s hold makes room', () => {
  const s = ship({ cargo: { gold: 500, supplies: 0, powder: 0, rum: 0, sugar: 120 } });
  const slow = cargoSpeedFactor(s);
  assert.ok(slow < 0.9);
  assert.ok(buyUpgrade(s, 'hold'));
  assert.ok(cargoSpeedFactor(s) > slow);
});

test('contracts: taking a convoy merchant, a delivery and a visit pay out', () => {
  const C = makeContracts();
  const s = ship({ cargo: { sugar: 12 } });
  acceptContract(C, 'convoy-raid');
  acceptContract(C, 'sugar-run');
  acceptContract(C, 'ash-chart');
  assert.equal(contractEvent(C, { type: 'sink', kind: 'merchant' }).length, 0, 'sinking is not taking');
  assert.equal(contractEvent(C, { type: 'take', kind: 'merchant' })[0].id, 'convoy-raid');
  assert.equal(contractEvent(C, { type: 'visit', site: 'ash-vents' })[0].id, 'ash-chart');
  const d = deliverAt(C, s, 'rooks');
  assert.equal(d[0].id, 'sugar-run');
  assert.equal(s.cargo.sugar, 0);
  for (const c of d) finishContract(C, c);
  assert.ok(C.done.has('sugar-run'));
});

test('a merchant prize offers her hold of trade goods', () => {
  const enemy = { loot: { gold: 10, supplies: 1, powder: 1, crew: 2, goods: { silk: 8 } } };
  const s = ship({ cargo: {} });
  assert.ok(lootOffers(enemy).some((o) => o.id === 'hold'));
  applyLoot(s, enemy, 'hold');
  assert.equal(s.cargo.silk, 8);
});

test('a feared name breaks merchants sooner', () => {
  const m = ship({ kind: 'merchant', hull: 100 });
  m.hull = 45;
  assert.ok(!shouldStrike(m, 0));
  assert.ok(shouldStrike(m, 3));
});

test('a convoy merchant follows the lane and runs from a pirate instead of fighting', () => {
  const route = [{ x: 0, z: 0 }, { x: 0, z: 400 }];
  const m = ship({ kind: 'merchant', route, x: 0, z: 0 });
  const b = makeBrain(m);
  assert.equal(b.mode, 'route');
  const player = ship({ x: 600, z: 0 });
  thinkEnemy(m, b, player, { dir: 0, strength: 1 }, 0.1);
  assert.equal(b.mode, 'route');
  player.x = 100;
  thinkEnemy(m, b, player, { dir: 0, strength: 1 }, 0.1);
  assert.equal(b.mode, 'flee');
});

test('the Crown: phases by hull, rings that break on the Blacktide, a lantern-heart at her stern', () => {
  const crown = ship({ kind: 'ghost', hull: 400, x: 0, z: 0, heading: 0, length: 38 });
  const player = ship({ x: 0, z: 100, speed: 0 });
  const B = makeBoss();
  crown.hull = 250;
  assert.equal(phaseOf(crown), 1);
  let ev = stepBoss(B, crown, player, 0.1, () => 0.5);
  assert.ok(ev.some((e) => e.type === 'phase' && e.phase === 1));
  for (let i = 0; i < 30; i++) ev = stepBoss(B, crown, player, 0.1, () => 0.5);
  assert.ok(B.zones.length === 1 && B.zones[0].kind === 'maelstrom');
  let erupt = null;
  for (let i = 0; i < 40 && !erupt; i++) erupt = stepBoss(B, crown, player, 0.1, () => 0.5).find((e) => e.type === 'erupt');
  assert.ok(erupt.hit, 'a ship that stays in the ring is caught');
  const h = player.hull;
  eruptOn(player, erupt.zone);
  assert.ok(player.hull < h);
  // stern hits do more than double harm
  assert.ok(hitsLanternHeart(crown, 0, -15));
  assert.ok(!hitsLanternHeart(crown, 0, 15));
  const a = ship({ hull: 400 }), b = ship({ hull: 400 });
  applyHit(a, 'round', false, false, 1);
  applyHit(b, 'round', false, false, 2.2);
  assert.ok(400 - b.hull > 2 * (400 - a.hull));
});
