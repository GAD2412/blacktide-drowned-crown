// Deterministic rules of BLACKTIDE: run with `node --test tests/`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeShip, sailPolar, targetSpeed, stepShip, collideIslands, holdsGauge, stepGauge, wrapAngle } from '../game/js/sim.js';
import { broadsideArc, inArc, fireBroadside, stepBalls, applyHit, bearingSide, shouldStrike, aimGun } from '../game/js/combat.js';
import { reloadTime, cargoSpeedFactor, repairStep, applyLoot, lootOffers, takeCasualties, serveRum, buyUpgrade, buyRepair, reassign } from '../game/js/crew.js';
import { CANNON } from '../game/js/config.js';
import { makeCampaign, onShipDefeated } from '../game/js/progress.js';

const wind = { dir: 0, strength: 1, drift: 0 }; // blowing towards +z

test('wind: in irons is slow, a broad reach is fastest', () => {
  const irons = sailPolar(Math.PI, 0); // bow into the wind
  const beam = sailPolar(Math.PI / 2, 0);
  const broad = sailPolar(Math.PI / 4, 0);
  const run = sailPolar(0, 0);
  assert.ok(irons < 0.2);
  assert.ok(beam > 0.85 && broad >= beam - 0.05);
  assert.ok(run < broad && run > 0.6);
});

test('sail plan and cargo change top speed', () => {
  const s = makeShip({ name: 'a', heading: Math.PI / 2 });
  s.sail = 3;
  const full = targetSpeed(s, wind);
  s.sail = 1;
  assert.ok(targetSpeed(s, wind) < full * 0.5);
  s.sail = 3;
  s.cargo.supplies = 300;
  assert.ok(targetSpeed(s, wind) < full * 0.8, 'a heavy hold drags');
});

test('movement is frame-rate independent within tolerance', () => {
  const a = makeShip({ name: 'a', heading: 1 });
  const b = makeShip({ name: 'b', heading: 1 });
  a.helm = b.helm = 0.5;
  for (let i = 0; i < 600; i++) stepShip(a, wind, 1 / 60);
  for (let i = 0; i < 300; i++) stepShip(b, wind, 1 / 30);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1.5);
});

test('islands push ships out and report a bow-on impact', () => {
  const s = makeShip({ name: 'a', x: 0, z: -40, heading: 0, speed: 8 });
  const impact = collideIslands(s, [{ x: 0, z: 0, radius: 38 }]);
  assert.ok(Math.hypot(s.x, s.z) >= 38);
  assert.ok(impact > 4);
});

test('the arc on the water is where every ball lands', () => {
  const s = makeShip({ name: 'p', heading: 0.7 });
  s.gauge = 0;
  const arc = broadsideArc(s, 'port');
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const shot = fireBroadside(s, 'port', rand);
  assert.equal(shot.balls.length, 6);
  const splashes = [];
  stepBalls(shot.balls, [], 1 / 120, null, (b) => splashes.push(b));
  for (let i = 0; i < 2000 && shot.balls.length; i++) stepBalls(shot.balls, [], 1 / 120, null, (b) => splashes.push(b));
  assert.equal(splashes.length, 6);
  for (const b of splashes) assert.ok(inArc(arc, b.x, b.z, 4), `ball at ${b.x.toFixed(1)},${b.z.toFixed(1)} outside arc`);
});

test('reload: short-handed and low morale guns reload slower; side is locked while reloading', () => {
  const s = makeShip({ name: 'p' });
  const full = reloadTime(s);
  assert.ok(Math.abs(full - CANNON.baseReload / (0.75 + 0.5 * 0.7)) < 1e-9);
  s.crew.gunners = 6;
  assert.ok(reloadTime(s) > full * 1.5);
  s.crew.gunners = 12;
  assert.ok(fireBroadside(s, 'starboard'));
  assert.equal(fireBroadside(s, 'starboard'), null);
  assert.ok(fireBroadside(s, 'port'), 'the other side is still loaded');
});

test('ammo: round shot breaks hulls, chain shot rips canvas, grape kills crew', () => {
  const mk = () => makeShip({ name: 'e' });
  const r = mk(), c = mk(), g = mk();
  for (let i = 0; i < 10; i++) { applyHit(r, 'round'); applyHit(c, 'chain'); applyHit(g, 'grape'); }
  assert.ok(r.hull < c.hull && r.hull < g.hull);
  assert.ok(c.sailHealth < r.sailHealth && c.sailHealth < g.sailHealth);
  const crew = (s) => s.crew.gunners + s.crew.riggers + s.crew.carpenters;
  assert.ok(crew(g) < crew(r) && crew(g) < crew(c));
});

test('weather gauge: upwind ship charges, a full gauge rakes for more damage', () => {
  const p = makeShip({ name: 'p', x: 0, z: 0 });
  const e = makeShip({ name: 'e', x: 0, z: 120, kind: 'navy' });
  assert.ok(holdsGauge(p, e, wind));
  assert.ok(!holdsGauge(e, p, wind));
  for (let i = 0; i < 8 * 60; i++) stepGauge(p, e, wind, 1 / 60);
  assert.equal(p.gauge, 1);
  const wide = broadsideArc(p, 'port');
  assert.equal(wide.half, CANNON.rakingHalfArc);
  const a = makeShip({ name: 'a' }), b = makeShip({ name: 'b' });
  applyHit(a, 'round', false);
  applyHit(b, 'round', true);
  assert.ok(b.hull < a.hull);
  fireBroadside(p, 'port');
  assert.equal(p.gauge, 0, 'raking broadside spends the gauge');
});

test('bearingSide finds the side that bears', () => {
  const p = makeShip({ name: 'p', heading: 0 }); // bow +z, port = +x
  assert.equal(bearingSide(p, 80, 0), 'port');
  assert.equal(bearingSide(p, -80, 0), 'starboard');
  assert.equal(bearingSide(p, 0, 80), null);
});

test('carpenters repair with supplies; casualties and rum move morale', () => {
  const s = makeShip({ name: 'p' });
  s.hull = 100;
  const before = s.cargo.supplies;
  repairStep(s, 10);
  assert.ok(s.hull > 100 && s.cargo.supplies < before);
  const m = s.morale;
  takeCasualties(s, 3);
  assert.ok(s.morale < m);
  assert.ok(serveRum(s));
  assert.ok(reassign(s, 'riggers', 'gunners'));
});

test('loot is a choice, and the harbour trades gold for hull and upgrades', () => {
  const p = makeShip({ name: 'p' });
  const e = makeShip({ name: 'e', loot: { gold: 120, supplies: 30, powder: 40, crew: 6 } });
  assert.equal(lootOffers(e).length, 3);
  const gold = p.cargo.gold;
  applyLoot(p, e, 'gold');
  assert.equal(p.cargo.gold, gold + 120);
  p.hull = 50;
  assert.ok(buyRepair(p) > 0);
  p.cargo.gold = 500;
  assert.ok(buyUpgrade(p, 'hull'));
  assert.ok(!buyUpgrade(p, 'hull'), 'once only');
  assert.equal(p.hullMax, 200);
});

test('merchants strike, warships do not; sinking ends a ship', () => {
  const m = makeShip({ name: 'm', kind: 'merchant', hull: 100 });
  m.hull = 30;
  assert.ok(shouldStrike(m));
  const n = makeShip({ name: 'n', kind: 'navy', hull: 100 });
  n.hull = 5;
  assert.ok(!shouldStrike(n));
  for (let i = 0; i < 3; i++) applyHit(n, 'round');
  assert.equal(n.alive, false);
});

test('campaign: three fragments open the Drowned Reach; the Crown ends it', () => {
  const c = makeCampaign();
  assert.equal(c.stage, 0);
  onShipDefeated(c, 'wren');
  onShipDefeated(c, 'sovereign');
  assert.equal(c.fragments, 2);
  onShipDefeated(c, 'cutter-a');
  assert.equal(c.fragments, 2, 'the patrol counts once both cutters are beaten');
  onShipDefeated(c, 'cutter-b');
  assert.equal(c.fragments, 3);
  assert.ok(c.reachOpen);
  onShipDefeated(c, 'crown');
  assert.equal(c.won, true);
});

test('wrapAngle keeps angles in (-PI, PI]', () => {
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9);
});

test('the dotted trajectory preview lands where the guns are laid, inside the arc', () => {
  for (const ammo of ['round', 'chain', 'grape']) {
    const s = makeShip({ id: 'p', x: 10, z: -20, heading: 0.7, length: 26, beam: 7.2, guns: 6, hull: 160, crew: { gunners: 12, riggers: 9, carpenters: 5 } });
    s.ammo = ammo;
    const arc = broadsideArc(s, 'port');
    for (let i = 0; i < 6; i++) {
      const b = aimGun(s, arc, CANNON.ammo[ammo], i, 6, 0.5, 0.5, 0.5);
      // where the ball meets the sea: y(T) = 0
      const y = b.y + b.vy * b.T - 0.5 * CANNON.gravity * b.T * b.T;
      assert.ok(Math.abs(y) < 1e-6);
      assert.ok(inArc(arc, b.x + b.vx * b.T, b.z + b.vz * b.T), `${ammo} gun ${i} preview outside arc`);
    }
  }
});
