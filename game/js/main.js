// BLACKTIDE: The Drowned Crown. Boots the renderer, builds the isles and the ships, and runs
// the voyage: a fixed-step simulation (sim.js, combat.js, ai.js, crew.js) under a
// render loop that floats the hulls, fills the sails, draws the firing arcs and keeps the HUD.

import * as THREE from 'three';
import { PLAYER_SHIP, CANNON } from './config.js';
import { makeShip, stepShip, collideIslands, collideShips, stepGauge, stepWind, sailPolar, wrapAngle, forward, mulberry32 } from './sim.js';
import { fireBroadside, stepBalls, applyHit, broadsideArc } from './combat.js';
import { serveRum, crewCount, gunsManned } from './crew.js';
import { makeBrain, thinkEnemy } from './ai.js';
import { ENCOUNTERS, makeCampaign, onShipDefeated, objective, currentBrief } from './progress.js';
import { waveHeight, waveSlope } from './waves.js';
import { buildShip, animateRig } from './models/ship.js';
import { buildWorld, PORT_POINT, CROWN_MONUMENT } from './world.js';
import { createOcean } from './ocean.js';
import { createSky } from './sky.js';
import { createFx } from './fx.js';
import { createArc } from './firingArc.js';
import { createCamera } from './camera.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('sea');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const sky = createSky(scene, renderer);
const world = buildWorld(scene);
const ocean = createOcean(world.colliders.slice(0, 15).map((c, i) => ({ ...c, shelf: [70, 60, 55, 40, 45, 30, 80, 60, 55, 55, 50, 45, 70, 60, 50][i] ?? 40 })));
scene.add(ocean.mesh);
const fx = createFx(scene);
const arcs = createArc(scene);
const camera = createCamera();
const input = createInput(canvas);
const audio = createAudio();
const ui = createUI(audio);

const params = new URLSearchParams(location.search);
const rand = mulberry32(Number(params.get('seed') ?? 7));

const STEP = 1 / 60;
const g = {
  state: 'title',
  time: 0,
  wind: { dir: Math.PI * 0.82, strength: 1, drift: 0 },
  player: null,
  rig: null,
  enemies: [],
  balls: [],
  campaign: makeCampaign(),
  chartFull: false,
  objective: '',
  pointOfSail: '',
  focusFoe: null,
  goal: null,
  slow: 1,
  stats: { broadsides: 0, hits: 0, started: 0 },
};
window.__blacktide = g; // read by the screenshot and test scripts
window.__fx = fx;
window.__camera = camera; // read by tools/closeup.mjs

function spawnPlayer() {
  if (g.rig) scene.remove(g.rig.root);
  const p = makeShip({ ...PLAYER_SHIP, id: 'player', kind: 'player', cls: 'brig', x: PORT_POINT.x, z: PORT_POINT.z, heading: 0.9, crew: { gunners: 12, riggers: 9, carpenters: 5 }, cargo: { gold: 80, supplies: 40, powder: 70, rum: 4 } });
  p.sail = 2;
  g.player = p;
  g.rig = buildShip({ ...p, kind: 'player' });
  scene.add(g.rig.root);
}

function spawnEnemies() {
  for (const e of g.enemies) scene.remove(e.rig.root);
  g.enemies = [];
  for (const enc of ENCOUNTERS) {
    for (const spec of enc.ships) {
      if (g.campaign.defeated.has(spec.id)) continue;
      const ship = makeShip(spec);
      ship.cargo.powder = 999;
      const rig = buildShip(ship);
      scene.add(rig.root);
      g.enemies.push({ ship, rig, brain: makeBrain(ship), enc, seen: false, dormant: !!enc.finale && !g.campaign.reachOpen, note: '', sinkT: 0 });
    }
  }
}

function newVoyage(quiet = false) {
  g.campaign = makeCampaign();
  g.balls = [];
  spawnPlayer();
  spawnEnemies();
  g.stats = { broadsides: 0, hits: 0, started: g.time };
  if (quiet) return;
  ui.toast('Saltmere falls astern. The chart has three missing pieces.');
  setTimeout(() => ui.toast(currentBrief(g.campaign)), 2600);
}

/** Back to Saltmere after a sinking: the fragments are kept, the purse is not. */
function returnToPort() {
  const keep = g.player.cargo.gold;
  spawnPlayer();
  g.player.cargo.gold = Math.floor(keep * 0.5);
  g.player.hull = g.player.hullMax * 0.8;
  for (const e of g.enemies) {
    if (!e.ship.alive) continue;
    Object.assign(e.ship, { hull: e.ship.hullMax, struck: false, sailHealth: 1 });
    e.brain = makeBrain(e.ship);
    e.brain.cx = e.ship.x;
    e.brain.cz = e.ship.z;
  }
  g.balls = [];
}

// ——— the voyage, one fixed step ———

function pointOfSailWords(p) {
  const fromWind = Math.PI - Math.abs(wrapAngle(p.heading - g.wind.dir));
  const deg = (fromWind * 180) / Math.PI;
  if (deg < 38) return 'In irons: bear away from the wind';
  if (deg < 60) return 'Close-hauled';
  if (deg < 110) return 'Beam reach: her best point of sail';
  if (deg < 155) return 'Broad reach';
  return 'Running before the wind';
}

function fireFrom(owner, side, isPlayer) {
  const shot = fireBroadside(owner, side, rand);
  if (!shot) {
    if (isPlayer && owner.cargo.powder < 1) ui.toast('The magazine is dry: buy powder in Saltmere', 'bad');
    return null;
  }
  const rig = isPlayer ? g.rig : g.enemies.find((e) => e.ship === owner)?.rig;
  const sx = Math.sin(shot.arc.angle), sz = Math.cos(shot.arc.angle);
  const dist = isPlayer ? 0 : Math.hypot(owner.x - g.player.x, owner.z - g.player.z);
  shot.balls.forEach((b, i) => {
    setTimeout(() => {
      fx.muzzle(b.gun[0] + sx * 0.8, waveHeight(b.gun[0], b.gun[1], g.time) + 2.4, b.gun[1] + sz * 0.8, sx, sz, owner.kind === 'ghost');
      audio.cannon(dist, 0);
      if (rig) {
        const gun = rig.gunLocal[side][i];
        if (gun) gun.barrel.position.x = gun.rest - gun.sign * 0.55;
      }
    }, b.delay * 1000);
  });
  g.balls.push(...shot.balls);
  if (isPlayer) {
    g.stats.broadsides++;
    camera.addShake(shot.raking ? 0.9 : 0.55);
    if (shot.raking) ui.toast('Raking broadside!', 'gold');
  } else if (dist < 220) camera.addShake(0.2);
  return shot;
}

function onBallHit(ball, ship) {
  const res = applyHit(ship, ball.ammo, ball.raking);
  const y = waveHeight(ball.x, ball.z, g.time) + 2;
  fx.hit(ball.x, y, ball.z, ship.kind === 'ghost');
  const dist = Math.hypot(ball.x - g.player.x, ball.z - g.player.z);
  audio.hit(dist);
  if (ship === g.player) {
    camera.addShake(0.35);
    if (res.crew > 0) ui.toast(`${res.crew} hand${res.crew > 1 ? 's' : ''} lost`, 'bad');
  } else if (ball.owner === 'player') {
    g.stats.hits++;
    const e = g.enemies.find((x) => x.ship === ship);
    if (e) e.brain.provoked = true;
  }
}

function onBallSplash(ball) {
  fx.splash(ball.x, ball.z, 1);
  audio.splash(Math.hypot(ball.x - g.player.x, ball.z - g.player.z));
}

function defeat(e, how) {
  const enc = onShipDefeated(g.campaign, e.ship.id);
  if (how === 'sunk') {
    const prize = Math.round(e.ship.loot.gold * 0.5);
    g.player.cargo.gold += prize;
    ui.toast(`${e.ship.name} goes down. ${prize} gold from the wreckage`, 'gold');
  }
  if (enc?.fragment) {
    audio.phrase(true);
    ui.toast(`Chart fragment ${g.campaign.fragments} of 3 recovered`, 'gold');
    if (g.campaign.reachOpen) {
      setTimeout(() => ui.toast('The chart is whole. The fog to the north is parting.'), 2200);
      for (const x of g.enemies) x.dormant = false;
    } else setTimeout(() => ui.toast(currentBrief(g.campaign)), 2400);
  }
  if (g.campaign.won) {
    audio.phrase(true);
    setTimeout(() => {
      g.state = 'end';
      ui.showHUD(false);
      const mins = Math.max(1, Math.round((g.time - g.stats.started) / 60));
      ui.showEnd('The Drowned Crown', `The galleon breaks apart in the fog and the old king's crown comes up in her wreck. ${g.stats.broadsides} broadsides, ${g.stats.hits} hits, ${crewCount(g.player)} hands alive and ${g.player.cargo.gold} gold after ${mins} minutes at sea. Every fortune has a tide.`);
    }, 3500);
  }
}

function simStep(dt) {
  const p = g.player;
  stepWind(g.wind, dt, rand);
  // helm and sail plan
  if (p.alive && g.state === 'play') {
    p.helm = (input.held('KeyA', 'ArrowLeft') ? 1 : 0) - (input.held('KeyD', 'ArrowRight') ? 1 : 0);
  }
  stepShip(p, g.wind, dt);
  const impact = collideIslands(p, world.colliders);
  if (impact > 3) {
    p.hull = Math.max(1, p.hull - impact * 2.2);
    camera.addShake(0.6);
    audio.hit(0);
    ui.toast('Aground! The hull groans', 'bad');
  }
  // the fog bank holds until the chart is whole
  if (!g.campaign.reachOpen && p.z > 760) {
    p.heading = wrapAngle(p.heading + (wrapAngle(Math.PI - p.heading) > 0 ? 1 : -1) * dt * 0.8);
    p.speed *= 0.98;
    ui.prompt('A wall of fog turns the bow. The Reach stays closed until the chart is whole.');
  }
  let nearest = null;
  let nd = Infinity;
  for (const e of g.enemies) {
    const s = e.ship;
    if (e.dormant) continue;
    if (!s.alive) {
      e.sinkT += dt;
      continue;
    }
    const act = thinkEnemy(s, e.brain, p, g.wind, dt);
    e.telegraph = act?.telegraph ?? null;
    if (act?.fire) fireFrom(s, act.fire, false);
    stepShip(s, g.wind, dt);
    collideIslands(s, world.colliders);
    collideShips(p, s);
    for (const o of g.enemies) if (o !== e && o.ship.alive && !o.dormant) collideShips(s, o.ship);
    stepGauge(s, p, g.wind, dt);
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (d < 650) e.seen = true;
    if (!s.struck && d < nd) {
      nd = d;
      nearest = e;
    }
  }
  stepGauge(p, nearest && nd < 400 ? nearest.ship : null, g.wind, dt);
  stepBalls(g.balls, [p, ...g.enemies.filter((e) => !e.dormant).map((e) => e.ship)], dt, onBallHit, onBallSplash);
  for (const e of g.enemies) {
    if (!e.ship.alive && !e.counted) {
      e.counted = true;
      defeat(e, 'sunk');
    }
  }
  if (!p.alive && g.state === 'play') {
    g.state = 'end';
    audio.phrase(false);
    setTimeout(() => {
      ui.showHUD(false);
      ui.showEnd('The Blacktide founders', `She goes down with her colours flying. ${g.campaign.fragments} of 3 chart fragments are safe in your coat. The tide will carry you back to Saltmere.`);
    }, 2200);
  }
}

// ——— render-side: floating hulls, rigs, arcs, HUD ———

function poseShip(ship, rig, sinkT, dt) {
  const y = waveHeight(ship.x, ship.z, g.time);
  const [sx, sz] = waveSlope(ship.x, ship.z, g.time);
  const [fx_, fz_] = forward(ship.heading);
  const pitchWave = -(sx * fx_ + sz * fz_) * 0.8;
  const rollWave = (sx * fz_ - sz * fx_) * 0.8;
  const windSide = Math.sin(wrapAngle(g.wind.dir - ship.heading));
  const heel = (windSide * 0.07 * ship.sail) / 3 * Math.min(1, ship.speed / 5) - ship.rudder * 0.05 * Math.min(1, ship.speed / 6);
  rig.root.position.set(ship.x, y - sinkT * 1.6, ship.z);
  rig.root.rotation.y = ship.heading;
  rig.body.rotation.x += (pitchWave + sinkT * 0.12 - rig.body.rotation.x) * Math.min(1, dt * 5);
  rig.body.rotation.z += (rollWave + heel + sinkT * 0.25 - rig.body.rotation.z) * Math.min(1, dt * 4);
  animateRig(rig, ship, wrapAngle(g.wind.dir - ship.heading), g.time);
  // guns run back out after recoil
  for (const side of ['port', 'starboard']) for (const gun of rig.gunLocal[side]) gun.barrel.position.x += (gun.rest - gun.barrel.position.x) * Math.min(1, dt * 2.5);
}

function drawArcs(t) {
  const p = g.player;
  arcs.begin();
  if (p.alive && g.state !== 'title') {
    const combat = g.focusFoe && g.focusFoe.dist < 420;
    for (const side of ['port', 'starboard']) {
      const arc = broadsideArc(p, side);
      const rt = p.reload[side];
      const style = rt > 0 ? 'reload' : p.gauge >= 1 ? 'raking' : 'ready';
      const ready = rt > 0 ? 1 - rt / Math.max(0.01, p.reloadMax?.[side] ?? CANNON.baseReload) : 1;
      arcs.draw(arc, style, ready, t, combat ? 1 : 0.7);
      if (g.focusFoe && g.focusFoe.dist < 230 && rt <= 0) arcs.paths(p, arc, Math.min(gunsManned(p), p.guns), style, t);
    }
  }
  for (const e of g.enemies) {
    if (e.telegraph && e.ship.alive) arcs.draw(broadsideArc(e.ship, e.telegraph), 'enemy', 1, t, 0.8);
  }
  arcs.end();
}

function frameLogic(dt) {
  const p = g.player;
  if (g.state === 'play') {
    if (input.tapped('KeyW', 'ArrowUp')) {
      p.sail = Math.min(3, p.sail + 1);
      audio.creak();
    }
    if (input.tapped('KeyS', 'ArrowDown')) p.sail = Math.max(0, p.sail - 1);
    if (input.tapped('Digit1')) p.ammo = 'round';
    if (input.tapped('Digit2')) p.ammo = 'chain';
    if (input.tapped('Digit3')) p.ammo = 'grape';
    if (input.tapped('KeyQ')) remember(fireFrom(p, 'port', true), 'port');
    if (input.tapped('KeyE')) remember(fireFrom(p, 'starboard', true), 'starboard');
    if (input.tapped('KeyR')) ui.toast(serveRum(p) ? 'A tot of rum all round. Morale rises' : 'No rum left, or the crew wants none');
    if (input.tapped('KeyM')) ui.toggleChart((g.chartFull = !g.chartFull));
    if (input.tapped('KeyC', 'Tab')) {
      ui.openCrew(p);
      g.state = 'sheet';
    }
    // context: board a struck ship, or come alongside in Saltmere
    let prompt = '';
    const struck = g.enemies.find((e) => e.ship.alive && e.ship.struck && Math.hypot(e.ship.x - p.x, e.ship.z - p.z) < 55);
    const inPort = Math.hypot(PORT_POINT.x - p.x, PORT_POINT.z - p.z) < 90;
    if (struck) {
      prompt = `F: board the ${struck.ship.name}`;
      if (input.tapped('KeyF')) {
        g.state = 'sheet';
        ui.openLoot(p, struck.ship, () => {
          struck.ship.alive = false;
          struck.counted = true;
          defeat(struck, 'boarded');
          g.state = 'play';
        });
      }
    } else if (inPort) {
      prompt = 'F: come alongside Saltmere quay to repair and refit';
      if (input.tapped('KeyF')) {
        ui.openPort(p);
        g.state = 'sheet';
        audio.bell(2);
      }
    } else if (p.speed < 0.6 && p.sail === 0) prompt = 'W: make sail';
    else if (sailPolar(p.heading, g.wind.dir) < 0.2) prompt = 'In irons: turn across the wind with A or D';
    if (!(!g.campaign.reachOpen && p.z > 760)) ui.prompt(prompt);
  } else if (g.state === 'sheet') {
    if (input.tapped('KeyC', 'Tab', 'Escape', 'KeyF') && !ui.lootOpen()) ui.closeSheets();
  }
}
ui.onClose = () => {
  if (g.state === 'sheet') g.state = 'play';
};

function remember(shot, side) {
  if (!shot) return;
  g.player.reloadMax = g.player.reloadMax ?? {};
  g.player.reloadMax[side] = g.player.reload[side];
}

function updateFocus() {
  const p = g.player;
  let best = null;
  for (const e of g.enemies) {
    if (!e.ship.alive || e.dormant) continue;
    const d = Math.hypot(e.ship.x - p.x, e.ship.z - p.z);
    if (d < 520 && (!best || d < best.dist)) best = { ...e, dist: d };
  }
  if (best) {
    const s = best.ship;
    best.note = s.struck ? 'Colours struck. Come alongside and press F to board' : best.telegraph ? 'Running out her guns!' : p.gauge > s.gauge && p.gauge > 0.05 ? 'You hold the weather gauge' : s.gauge > 0.05 ? 'She holds the weather gauge' : `${Math.round(best.dist)} m off`;
  }
  g.focusFoe = best;
  // goal marker: the next ship that carries a fragment
  const next = g.enemies.find((e) => e.ship.alive && !e.dormant && !e.ship.struck && (g.campaign.reachOpen ? e.enc.finale : !e.enc.finale));
  g.goal = next ? { x: next.ship.x, z: next.ship.z } : g.campaign.reachOpen ? { x: CROWN_MONUMENT.x, z: CROWN_MONUMENT.z } : null;
  g.objective = objective(g.campaign);
  g.pointOfSail = pointOfSailWords(p);
}

// ——— main loop ———

let acc = 0;
let last = performance.now();
const frameTimes = [];
window.__frameTimes = frameTimes;

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.1, (now - last) / 1000);
  last = now;
  frameTimes.push(raw * 1000);
  if (frameTimes.length > 600) frameTimes.shift();
  const scale = g.state === 'sheet' ? (ui.lootOpen() ? 0 : 0.12) : g.state === 'title' ? 0.6 : 1;
  const dt = raw * scale;
  g.time += raw * (scale === 0 ? 0.15 : Math.max(scale, 0.3));
  frameLogic(raw);
  if (g.state !== 'title') {
    acc += dt;
    while (acc >= STEP) {
      simStep(STEP);
      acc -= STEP;
    }
  } else {
    // title: the Blacktide ghosts along on her own
    g.player.helm = 0.08;
    stepShip(g.player, g.wind, raw * 0.6);
    camera.rig.yaw += raw * 0.04;
  }
  const p = g.player;
  updateFocus();
  poseShip(p, g.rig, p.alive ? 0 : 1 + (g.time % 1), raw);
  for (const e of g.enemies) {
    e.rig.root.visible = !e.dormant && e.sinkT < 14;
    if (!e.rig.root.visible) continue;
    poseShip(e.ship, e.rig, e.sinkT, raw);
    if (e.ship.alive && e.ship.hull < e.ship.hullMax * 0.45) fx.burn(e.ship.x, waveHeight(e.ship.x, e.ship.z, g.time) + 3, e.ship.z, 1 - e.ship.hull / e.ship.hullMax, e.ship.kind === 'ghost');
    if (e.sinkT > 0 && e.sinkT < 6) fx.burn(e.ship.x, 1, e.ship.z, 1.5, e.ship.kind === 'ghost');
    const [efx, efz] = forward(e.ship.heading);
    fx.wake(e.ship, efx, efz, raw);
  }
  // braziers on Fort Cinder and the smoking peaks of the Ember Strait
  for (const f of world.fires) if (Math.hypot(f.x - p.x, f.z - p.z) < 700) fx.burn(f.x, f.y, f.z, 0.35);
  for (const pl of world.plumes) if (Math.hypot(pl.x - p.x, pl.z - p.z) < 1400) fx.plume(pl.x, pl.y, pl.z, pl.size, raw);
  if (p.alive && p.hull < p.hullMax * 0.35) fx.burn(p.x, waveHeight(p.x, p.z, g.time) + 3, p.z, 0.6);
  const [pfx, pfz] = forward(p.heading);
  fx.wake(p, pfx, pfz, raw);
  // the Drowned Reach closes in as you sail north
  // three waters: the Ember Strait off Fort Cinder to the south, the Drowned Reach to the north
  const ember = 1 - THREE.MathUtils.smoothstep(p.z, -560, -380);
  const mood = THREE.MathUtils.smoothstep(p.z, 640, 900);
  sky.setMood([Math.max(0, 1 - ember - mood), ember, mood], ocean);
  sky.follow(p.x, p.z, g.time);
  if (mood > 0.2) fx.mist(p.x, p.z, mood, raw);
  for (const e of g.enemies) if (e.ship.kind === 'ghost' && e.rig.root.visible && e.ship.alive) fx.haunt(e.ship.x, waveHeight(e.ship.x, e.ship.z, g.time), e.ship.z, raw);
  const wakes = [p, ...g.enemies.filter((e) => e.rig.root.visible && e.ship.alive).map((e) => e.ship)]
    .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  ocean.update(g.time, camera.cam, wakes);
  fx.update(dt || raw * 0.05, g.time, [Math.sin(g.wind.dir) * 4, Math.cos(g.wind.dir) * 4], scene.fog, g.balls);
  drawArcs(g.time);
  camera.update(p, input, raw, g.state === 'sheet');
  audio.ambience(p.speed, g.wind.strength, g.time, mood);
  if (g.state !== 'title') ui.update(g, g.time);
  input.endFrame();
  renderer.render(scene, camera.cam);
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.resize();
});
for (const b of document.querySelectorAll('#ammo-rack button')) b.addEventListener('click', () => (g.player.ammo = b.dataset.ammo));

document.getElementById('set-sail').addEventListener('click', () => {
  audio.start();
  audio.bell(3);
  document.getElementById('title-screen').classList.add('hidden');
  Object.assign(camera.rig, { yaw: 0.6, pitch: 0.3, dist: 52, side: 0, lockYaw: false });
  ui.showHUD(true);
  newVoyage();
  g.state = 'play';
});
document.getElementById('end-again').addEventListener('click', () => {
  ui.hideEnd();
  ui.showHUD(true);
  if (g.campaign.won) newVoyage();
  else returnToPort();
  g.state = 'play';
});

spawnPlayer();
spawnEnemies();
// title: the camera circles the Blacktide, the card sits to the left
Object.assign(camera.rig, { yaw: 1.4, pitch: 0.18, dist: 62, side: -24, lockYaw: true });
if (params.get('shot')) applyShot(params.get('shot'), { g, ui, input, newVoyage, fireFrom, remember, spawnEnemies, camera, sky });
requestAnimationFrame(frame);
