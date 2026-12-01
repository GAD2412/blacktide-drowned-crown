// The black tide: stains spread and stay, drag and leak without stacking or killing, and the
// Crown takes the rise once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIDE, makeTide, spill, stepTide, inTide, tideOn, feedCrown } from '../game/js/blacktide.js';
import { makeShip, targetSpeed } from '../game/js/sim.js';

const wind = { dir: 0, strength: 1 };

test('a sinking stains the sea; the stain spreads to full size and stays', () => {
  const T = makeTide();
  spill(T, 100, 100);
  stepTide(T, 5);
  const early = T.pools[0].r;
  stepTide(T, TIDE.grow);
  assert.ok(early < TIDE.radius && T.pools[0].r === TIDE.radius);
  stepTide(T, 600);
  assert.equal(T.pools[0].r, TIDE.radius);
  assert.ok(T.level > 0 && T.level < 1);
  assert.ok(inTide(T, 110, 100) && !inTide(T, 200, 100));
});

test('a second wreck close by deepens the stain instead of stacking another', () => {
  const T = makeTide();
  spill(T, 0, 0);
  spill(T, 10, 0);
  assert.equal(T.pools.length, 1);
  assert.ok(T.pools[0].max > TIDE.radius && T.pools[0].max <= TIDE.cap);
});

test('inside the black water a ship drags and leaks, once however many stains overlap, and never to death', () => {
  const T = makeTide();
  for (const x of [0, 30, -30]) spill(T, x, 0);
  stepTide(T, 999);
  const s = makeShip({ x: 0, z: 0, heading: 1.2, hull: 100 });
  s.sail = 3;
  const free = targetSpeed(s, wind);
  tideOn(T, s, 1);
  assert.equal(s.tideDrag, TIDE.drag);
  assert.ok(Math.abs(targetSpeed(s, wind) - free * TIDE.drag) < 1e-9);
  assert.ok(Math.abs(s.hull - (100 - TIDE.leak)) < 1e-9);
  for (let i = 0; i < 1000; i++) tideOn(T, s, 1);
  assert.equal(s.hull, 100 * TIDE.floor);
  assert.ok(s.alive);
  Object.assign(s, { x: 500, z: 500 });
  tideOn(T, s, 1);
  assert.equal(s.tideDrag, 1);
});

test('the Crown drinks only the rise, never the same tide twice', () => {
  const T = makeTide();
  const crown = makeShip({ hull: 500 });
  spill(T, 0, 0);
  stepTide(T, 999);
  feedCrown(T, crown);
  const once = crown.hullMax;
  assert.ok(once > 500);
  for (let i = 0; i < 50; i++) feedCrown(T, crown);
  assert.equal(crown.hullMax, once);
  spill(T, 300, 0);
  stepTide(T, 999);
  feedCrown(T, crown);
  assert.ok(Math.abs(crown.hullMax - 500 * (1 + TIDE.crown * T.level)) < 1e-6);
  for (let i = 0; i < 20; i++) spill(T, i * 200, 900);
  stepTide(T, 999);
  feedCrown(T, crown);
  assert.ok(Math.abs(crown.hullMax - 500 * (1 + TIDE.crown)) < 1e-6);
});

test('a prize boarded leaves no stain: only spill() stains, and the tide starts clean', () => {
  const T = makeTide();
  stepTide(T, 100);
  assert.equal(T.level, 0);
  assert.equal(T.pools.length, 0);
});
