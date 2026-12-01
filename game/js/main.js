// BLACKTIDE: The Drowned Crown. Boots the renderer, builds the isles and the ships, and runs
// the voyage: a fixed-step simulation (sim.js, combat.js, ai.js, crew.js) under a
// render loop that floats the hulls, fills the sails, draws the firing arcs and keeps the HUD.

import * as THREE from 'three';
// the rules of the sea, then the voyage's systems, then what draws them
import { PLAYER_SHIP, CANNON } from './config.js';
import { makeShip, stepShip, collideIslands, collideShips, stepGauge, stepWind, sailPolar, wrapAngle, forward, mulberry32 } from './sim.js';
import { fireBroadside, stepBalls, applyHit, broadsideArc } from './combat.js';
import { makeTide, spill, stepTide, tideOn, feedCrown, crownBonus } from './blacktide.js';
import { serveRum, crewCount, gunsManned } from './crew.js';
import { makeBrain, thinkEnemy } from './ai.js';
import { ENCOUNTERS, makeCampaign, onShipDefeated, objective, currentBrief } from './progress.js';
import { makeLegend, addDeed, hunterDue, stepRivals, defeatRival, portWelcome, buyPardon, loadSaved, saveLegend, FEATS } from './legend.js';
import { makeMarkets, stepMarkets, makeContracts, contractEvent, deliverAt, finishContract, PORTS } from './trade.js';
import { makeBoss, stepBoss, eruptOn, hitsLanternHeart, STERN_BONUS, CROWN_PHASES } from './boss.js';
import { PORT_POINT, PORT_POINTS, SITES, CROWN_MONUMENT } from './isles.js';
import { convoySpec, hunterSpec, RIVAL_SPEC, createFlotsam, haulFlotsam, discover } from './livingSea.js';
import { createUI } from './ui.js';
import { waveHeight, waveSlope } from './waves.js';
import { buildWorld } from './world.js';
import { buildShip, animateRig } from './models/ship.js';
import { createOcean } from './ocean.js';
import { createSky } from './sky.js';
import { createFx } from './fx.js';
import { createArc } from './firingArc.js';
import { createCamera } from './camera.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createGulls } from './gulls.js';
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
const flotsam = createFlotsam(scene, mulberry32(99));
const gulls = createGulls(scene, Object.values(PORT_POINTS));
const saved = loadSaved();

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
  legend: makeLegend(saved.name),
  markets: makeMarkets(),
  contracts: makeContracts(),
  found: new Set(['saltmere']),
  track: [],
  bossState: makeBoss(),
  tide: makeTide(),
  boss: null,
  convoyT: 25,
  flag: 'blacktide',
  salvaged: new Set(),
  settings: { volume: 0.8, music: true, shake: true, shadows: true, ...(saved.settings ?? {}) },
  paused: false,
  atlasOpen: false,
};
window.__blacktide = g; // read by the screenshot and test scripts
window.__fx = fx;
window.__camera = camera; // read by tools/closeup.mjs
window.__flotsam = flotsam;

function spawnPlayer() {
  if (g.rig) scene.remove(g.rig.root);
  const p = makeShip({ ...PLAYER_SHIP, id: 'player', kind: 'player', cls: 'brig', x: PORT_POINT.x, z: PORT_POINT.z, heading: 0.9, crew: { gunners: 12, riggers: 9, carpenters: 5 }, cargo: { gold: 80, supplies: 40, powder: 70, rum: 4 } });
  p.sail = 2;
  g.player = p;
  g.rig = buildShip({ ...p, kind: 'player', flag: g.flag });
  scene.add(g.rig.root);
}

/** Raise a ship on the sea: a campaign foe (with its encounter) or one the living sea sends. */
function addShip(spec, enc = { id: spec.id, finale: false, sea: true, ships: [spec] }) {
  const ship = makeShip(spec);
  ship.cargo.powder = 999;
  const rig = buildShip(ship);
  scene.add(rig.root);
  const e = { ship, rig, brain: makeBrain(ship), enc, seen: false, dormant: !!enc.finale && !g.campaign.reachOpen, note: '', sinkT: 0 };
  g.enemies.push(e);
  return e;
}
function removeShip(e) {
  scene.remove(e.rig.root);
  g.enemies.splice(g.enemies.indexOf(e), 1);
}

/** A Guild merchantman on the lane, sometimes with a revenue cutter keeping station. */
function spawnConvoy(reverse = rand() < 0.5) {
  const { merchant, escort } = convoySpec(rand, reverse);
  const m = addShip(merchant);
  if (escort) addShip(escort).leader = m.ship;
  return m;
}

function spawnEnemies() {
  for (const e of g.enemies) scene.remove(e.rig.root);
  g.enemies = [];
  for (const enc of ENCOUNTERS) for (const spec of enc.ships) if (!g.campaign.defeated.has(spec.id)) addShip(spec, enc);
  if (!g.legend.rivals.find((r) => r.id === 'ines').sunk) addShip(RIVAL_SPEC);
  spawnConvoy(false);
}

function newVoyage(quiet = false) {
  g.campaign = makeCampaign();
  g.balls = [];
  g.legend = makeLegend(document.getElementById('captain-name').value.trim() || 'Captain Vey');
  g.markets = makeMarkets();
  g.contracts = makeContracts();
  g.found = new Set(['saltmere']);
  g.track = [];
  g.bossState = makeBoss();
  g.tide = makeTide();
  g.salvaged = new Set();
  g.convoyT = 40;
  flotsam.clear();
  for (const [x, z] of [[230, -70], [-320, 280], [560, -320], [-520, -460], [420, 520]]) flotsam.spawn(x, z, 2);
  spawnPlayer();
  spawnEnemies();
  g.stats = { broadsides: 0, hits: 0, started: g.time };
  if (quiet) return;
  ui.toast(`Saltmere falls astern, ${g.legend.name}. The chart has three missing pieces.`);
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

/** Record a deed on the legend; sound a promotion. */
function deed(kind, extra) {
  const r = addDeed(g.legend, kind, extra);
  if (r.promoted) {
    ui.rankBanner(r.rank);
    audio.fanfare();
    if (r.rank >= 5) feat('lord');
  }
  return r;
}
function feat(id) {
  if (g.legend.feats.has(id)) return;
  g.legend.feats.add(id);
  ui.toast(`Feat: ${FEATS.find((f) => f.id === id).title}`, 'gold');
  saveLegend(g.legend, g.settings);
}
function payContract(c) {
  finishContract(g.contracts, c);
  const p = g.player;
  p.cargo.gold += c.reward.gold;
  if (c.reward.supplies) p.cargo.supplies += c.reward.supplies;
  g.legend.counts.contracts++;
  deed('contract', { guild: c.reward.guild, brethren: c.reward.brethren });
  ui.toast(`Contract done: ${c.title}. ${c.reward.gold} gold paid`, 'gold');
  audio.bell(2);
  if (g.legend.counts.contracts >= 3) feat('contracts');
}
function contractNews(ev) {
  for (const c of contractEvent(g.contracts, ev)) payContract(c);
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
    // the tally: once the last ball is down, the broadside's hits make the headline
    const volley = { hits: 0, hull: 0, target: null };
    for (const b of shot.balls) b.volley = volley;
    const lastLands = Math.max(...shot.balls.map((b) => b.delay + (b.T ?? 1.6)), 1.6);
    setTimeout(() => {
      if (volley.hits > 0) ui.banner(`Broadside! ${volley.hits} hit${volley.hits > 1 ? 's' : ''}`, `On the ${volley.target}`);
    }, lastLands * 1000 + 250);
    g.stats.broadsides++;
    camera.addShake(shot.raking ? 0.9 : 0.55);
    if (shot.raking) {
      ui.toast('Raking broadside!', 'gold');
      feat('raking');
    }
  } else if (dist < 220) camera.addShake(0.2);
  return shot;
}

function onBallHit(ball, ship) {
  const byPlayer = ball.owner === 'player';
  // the Drowned Crown's lantern-heart: shot landing abaft her mizzen does more than double harm
  const heart = ship.kind === 'ghost' && byPlayer && hitsLanternHeart(ship, ball.x, ball.z);
  if (heart && g.bossState.heartHits++ % 6 === 0) ui.toast('The lantern-heart cracks! Keep raking her stern', 'gold');
  const res = applyHit(ship, ball.ammo, ball.raking, byPlayer && g.player.upgrades.swivels, heart ? STERN_BONUS : 1);
  const y = waveHeight(ball.x, ball.z, g.time) + 2;
  fx.hit(ball.x, y, ball.z, ship.kind === 'ghost');
  const dist = Math.hypot(ball.x - g.player.x, ball.z - g.player.z);
  audio.hit(dist);
  if (ship === g.player) {
    camera.addShake(0.35);
    if (res.crew > 0) ui.toast(`${res.crew} hand${res.crew > 1 ? 's' : ''} lost`, 'bad');
  } else if (byPlayer) {
    g.stats.hits++;
    if (ball.volley) {
      ball.volley.hits++;
      ball.volley.hull += res.hull;
      ball.volley.target = ship.name;
    }
    if (res.hull > 0) feat('first-hit');
    if (ball.ammo === 'chain' && ship.sailHealth < 0.33) feat('rigging');
    // a shot at one ship of a convoy brings the other about
    for (const x of g.enemies) if (x.ship === ship || x.ship.id === ship.escortOf || x.ship.escortOf === ship.id) x.brain.provoked = true;
  }
}

function onBallSplash(ball) {
  fx.splash(ball.x, ball.z, 1);
  audio.splash(Math.hypot(ball.x - g.player.x, ball.z - g.player.z));
}

function defeat(e, how) {
  const s = e.ship;
  const enc = onShipDefeated(g.campaign, s.id);
  if (how === 'sunk') {
    const prize = Math.round(s.loot.gold * 0.5);
    g.player.cargo.gold += prize;
    ui.toast(`${s.name} goes down. ${prize} gold from the wreckage`, 'gold');
    flotsam.spawn(s.x, s.z, 3);
    // a sinking stains the sea; the Crown herself goes down clean
    if (s.kind !== 'ghost') {
      spill(g.tide, s.x, s.z);
      setTimeout(() => {
        const lvl = g.tide.level;
        ui.banner('The sea runs black', `The ${s.name} sank instead of striking · Black Tide ${Math.round(lvl * 100)}% · the Crown +${Math.round(crownBonus(g.tide) * 100)}% hull`, 'event tide');
      }, 1400);
    }
  } else {
    g.legend.counts.prizes++;
    feat('prize');
    // the other choice: a prize taken leaves no black water, and the Crown gets nothing
    if (s.kind !== 'ghost') {
      ui.banner('Taken, not sunk', `The ${s.name} is boarded · her hold is yours · no black water · Black Tide ${Math.round(g.tide.level * 100)}%`, 'event clean');
    }
  }
  // the legend: what the powers of the isles make of it
  const verb = how === 'sunk' ? 'sink' : 'take';
  if (s.kind === 'pirate') {
    const share = defeatRival(g.legend, s.rival);
    ui.toast(`${s.captain} is beaten. Her name comes off the tavern board: +${share} infamy`, 'gold');
    feat('rival');
  } else if (s.hunter) {
    deed('sink-hunter');
    feat('hunter');
  } else if (s.kind === 'ghost') deed('sink-ghost');
  else deed(`${verb}-${s.kind}`);
  contractNews({ type: verb, kind: s.kind === 'navy' ? 'navy' : s.kind });
  if (enc?.fragment) {
    deed('fragment');
    audio.phrase(true);
    ui.toast(`Chart fragment ${g.campaign.fragments} of 3 recovered`, 'gold');
    if (g.campaign.reachOpen) {
      setTimeout(() => ui.toast('The chart is whole. The fog to the north is parting.'), 2200);
      for (const x of g.enemies) x.dormant = false;
    } else setTimeout(() => ui.toast(`Next: ${objective(g.campaign)}`), 2400); // the full brief stays in the orders (Esc)
  }
  if (g.campaign.won) {
    feat('crown');
    audio.phrase(true);
    setTimeout(() => {
      g.state = 'end';
      ui.showHUD(false);
      const mins = Math.max(1, Math.round((g.time - g.stats.started) / 60));
      saveLegend(g.legend, g.settings);
      ui.showEnd('The Drowned Crown', `The galleon breaks apart in the fog and the old king's crown comes up in her wreck. ${g.stats.broadsides} broadsides, ${g.stats.hits} hits, ${crewCount(g.player)} hands alive and ${g.player.cargo.gold} gold after ${mins} minutes at sea. Every fortune has a tide.`, g.legend);
    }, 3500);
  }
}

let seaClock = 0;
/** The sea's own business: convoys, hunters, rivals' fame, discoveries, the Crown's rings. */
function stepLivingSea(dt) {
  const p = g.player;
  const L = g.legend;
  stepMarkets(g.markets, dt);
  if (L.rank >= 2) p.morale = Math.max(0.25, p.morale);
  // lane ships that made port go below the horizon; a new convoy sails on a timer
  for (const e of [...g.enemies]) if (e.brain.arrived) removeShip(e);
  g.convoyT -= dt;
  if (g.convoyT <= 0) {
    if (g.enemies.filter((e) => e.ship.route && e.ship.kind === 'merchant' && e.ship.alive).length < 2) spawnConvoy();
    g.convoyT = 70;
  }
  // the Crown's rings
  const crown = g.enemies.find((e) => e.ship.kind === 'ghost');
  if (crown && !crown.dormant) {
    for (const ev of stepBoss(g.bossState, crown.ship, p, dt, rand)) {
      if (ev.type === 'phase') {
        ui.toast(`${CROWN_PHASES[ev.phase].name}: ${CROWN_PHASES[ev.phase].hint}`, 'bad');
        camera.addShake(0.8);
        audio.phrase(false);
      } else if (ev.type === 'erupt') {
        const z = ev.zone;
        for (let k = 0; k < (z.kind === 'maelstrom' ? 6 : 2); k++) fx.splash(z.x + (rand() - 0.5) * z.r, z.z + (rand() - 0.5) * z.r, z.kind === 'maelstrom' ? 2.2 : 1.4);
        audio.splash(Math.hypot(z.x - p.x, z.z - p.z));
        if (ev.hit) {
          eruptOn(p, z);
          camera.addShake(0.9);
          audio.hit(0);
          ui.toast(z.kind === 'maelstrom' ? 'The maelstrom takes her and spins her about!' : 'Lantern-fire on the deck!', 'bad');
        }
      }
    }
  }
  seaClock += dt;
  if (seaClock < 0.5) return;
  seaClock = 0;
  if (hunterDue(L)) {
    const n = L.hunters;
    addShip(hunterSpec(n, p.x, p.z));
    if (L.rank >= 5) addShip({ ...hunterSpec(n, p.x + 200, p.z - 200), id: `hunter-${n}b`, name: 'Merlin', captain: 'Lt. Ada Crane' });
    ui.toast(`The Admiralty sends Capt. Vane Hollis in the ${n > 1 ? 'Kestrel II' : 'Kestrel'} for the ${L.bounty} gold on your head`, 'bad');
    audio.bell(4);
  }
  stepRivals(L, (g.time - g.stats.started) / 60);
  for (const site of discover(g.found, p.x, p.z)) {
    deed('discovery');
    ui.toast(`Discovered: ${site.name}. Inked on the Atlas`, 'gold');
    audio.bell(1);
    if (g.found.size >= SITES.length) feat('chartmaker');
  }
  const last = g.track[g.track.length - 1];
  if (!last || Math.hypot(last[0] - p.x, last[1] - p.z) > 25) g.track.push([p.x, p.z]);
  if (g.track.length > 800) g.track.shift();
}

function simStep(dt) {
  const p = g.player;
  stepWind(g.wind, dt, rand);
  // helm and sail plan
  if (p.alive && g.state === 'play') {
    p.helm = (input.held('KeyA', 'ArrowLeft') ? 1 : 0) - (input.held('KeyD', 'ArrowRight') ? 1 : 0);
  }
  // the black tide: stains spread, the Crown drinks the rise, and any hull inside drags and leaks
  stepTide(g.tide, dt);
  const crownE = g.enemies.find((e) => e.ship.kind === 'ghost');
  if (crownE) feedCrown(g.tide, crownE.ship);
  g.bossState.swell = 1 + crownBonus(g.tide);
  const wasIn = p.inTide;
  p.inTide = tideOn(g.tide, p, dt);
  if (p.inTide && !wasIn) ui.toast('Black water: the hull drags and leaks', 'bad');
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
    // lane ships keep the peace unless provoked or the captain is a marked man
    if (s.route) e.brain.peaceful = s.kind === 'merchant' || (g.legend.standing.admiralty > -20 && g.legend.bounty < 150);
    const lead = e.leader && e.leader.alive && !e.leader.struck ? e.leader : null;
    const act = thinkEnemy(s, e.brain, p, g.wind, dt, g.legend.rank, lead);
    e.telegraph = act?.telegraph ?? null;
    if (act?.fire) fireFrom(s, act.fire, false);
    s.inTide = tideOn(g.tide, s, dt);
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
  stepLivingSea(dt);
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
      saveLegend(g.legend, g.settings);
      ui.showEnd('The Blacktide founders', `She goes down with her colours flying. ${g.campaign.fragments} of 3 chart fragments are safe in your coat. The tide will carry you back to Saltmere.`, g.legend);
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
  // a beaten hull sits deep and lists to the side she was holed on
  const dmg = ship.alive ? Math.max(0, 0.75 - ship.hull / ship.hullMax) : 0;
  rig.root.position.set(ship.x, y - sinkT * 1.6 - dmg * 1.6, ship.z);
  rig.root.rotation.y = ship.heading;
  rig.body.rotation.x += (pitchWave + sinkT * 0.12 - rig.body.rotation.x) * Math.min(1, dt * 5);
  rig.body.rotation.z += (rollWave + heel + sinkT * 0.25 + dmg * 0.16 - rig.body.rotation.z) * Math.min(1, dt * 4);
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
      arcs.draw(arc, style, ready, t, combat ? 1 : 0.6);
      if (g.focusFoe && g.focusFoe.dist < 230 && rt <= 0) arcs.paths(p, arc, Math.min(gunsManned(p), p.guns), style, t);
    }
  }
  for (const e of g.enemies) {
    if (e.telegraph && e.ship.alive) arcs.draw(broadsideArc(e.ship, e.telegraph), 'enemy', 1, t, 0.8);
  }
  // the black tide under everything else
  for (const pool of g.tide.pools) arcs.draw({ x: pool.x, z: pool.z, angle: 0, half: Math.PI, inner: 0.5, range: pool.r }, 'tide', 1, t, 0.95);
  // the Crown's rings fill as they come due
  for (const z of g.bossState.zones) arcs.draw({ x: z.x, z: z.z, angle: 0, half: Math.PI, inner: 0.5, range: z.r }, z.kind, z.t / z.T, t, 1);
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
    if (input.tapped('KeyM')) openAtlas();
    if (input.tapped('Escape', 'KeyP')) openPause();
    if (input.tapped('KeyC', 'Tab')) {
      ui.openCrew(p);
      g.state = 'sheet';
    }
    // the spyglass: hold Z to bring the nearest sail close and read her colours
    const spy = input.held('KeyZ') ? spyTarget() : null;
    camera.rig.spy = spy ? spy.ship : null;
    ui.spyglass(spy ? spyCard(spy) : null);
    // context: board a struck ship, or come alongside in Saltmere
    let prompt = '';
    const struck = g.enemies.find((e) => e.ship.alive && e.ship.struck && Math.hypot(e.ship.x - p.x, e.ship.z - p.z) < 55);
    const harbour = Object.entries(PORT_POINTS).find(([, pt]) => Math.hypot(pt.x - p.x, pt.z - p.z) < 90);
    const site = SITES.find((x) => Math.hypot(x.x - p.x, x.z - p.z) < Math.min(110, x.r) && siteWork(x));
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
    } else if (harbour) {
      const [id] = harbour;
      prompt = `F: come alongside ${PORTS[id].name} to trade, refit and drink`;
      if (input.tapped('KeyF')) dock(id);
    } else if (site) {
      prompt = `F: ${site.salvage ? 'send divers down to the wreck' : `sound and chart ${site.name}`}`;
      if (input.tapped('KeyF')) workSite(site);
    } else if (p.speed < 0.6 && p.sail === 0) prompt = 'W: make sail';
    else if (sailPolar(p.heading, g.wind.dir) < 0.2) prompt = 'In irons: turn across the wind with A or D';
    if (!(!g.campaign.reachOpen && p.z > 760)) ui.prompt(prompt);
  } else if (g.state === 'sheet') {
    if (camera.rig.spy) {
      camera.rig.spy = null;
      ui.spyglass(null);
    }
    if (input.tapped('KeyC', 'Tab', 'Escape', 'KeyF', 'KeyM', 'KeyP') && !ui.lootOpen()) ui.closeSheets();
  }
}
ui.onClose = () => {
  g.paused = false;
  g.atlasOpen = false;
  if (g.state === 'sheet') g.state = 'play';
};

function dock(id) {
  const p = g.player;
  const L = g.legend;
  const welcome = portWelcome(L, PORTS[id].faction);
  if (!welcome.ok) return ui.toast(welcome.why, 'bad');
  for (const c of deliverAt(g.contracts, p, id)) payContract(c);
  audio.bell(2);
  g.state = 'sheet';
  ui.openPort(p, {
    portId: id,
    legend: L,
    markets: g.markets,
    contracts: g.contracts,
    t: () => g.time,
    traded: (r) => r.profit >= 100 && feat('trader'),
    pardon: () => {
      const ok = buyPardon(L, p);
      if (ok) ui.toast('Pardoned: the bounty is lifted', 'gold');
      return ok;
    },
  });
}

/** Is there work at this site? A salvage not yet made, or a contract that sends us here. */
function siteWork(site) {
  if (site.salvage && !g.salvaged.has(site.id)) return true;
  return g.contracts.active.some((id) => contractWants(id, site.id));
}
function contractWants(id, siteId) {
  return ['lime-salvage:lime-wreck', 'ash-chart:ash-vents'].includes(`${id}:${siteId}`);
}
function workSite(site) {
  const p = g.player;
  if (site.salvage && !g.salvaged.has(site.id)) {
    g.salvaged.add(site.id);
    p.cargo.gold += 60;
    p.cargo.supplies += 10;
    ui.toast('The divers bring up a sea chest: 60 gold and 10 stores', 'gold');
  }
  audio.bell(1);
  contractNews({ type: 'visit', site: site.id });
}

function atlasState() {
  const p = g.player;
  return {
    legend: g.legend,
    track: g.track,
    tide: g.tide.pools,
    found: g.found,
    fragments: g.campaign.fragments,
    contracts: g.contracts.active,
    reachOpen: g.campaign.reachOpen,
    goal: g.goal,
    t: g.time,
    player: p,
    ships: g.enemies.filter((e) => e.ship.alive && !e.dormant && e.seen).map((e) => ({ x: e.ship.x, z: e.ship.z, heading: e.ship.heading, kind: e.ship.struck ? 'struck' : e.ship.kind, label: e.ship.name })),
  };
}
function openAtlas() {
  g.atlasOpen = true;
  g.state = 'sheet';
  ui.openAtlas(atlasState());
  audio.creak();
}
function openPause() {
  g.paused = true;
  g.state = 'sheet';
  ui.openPause(g.settings, g.legend, loadSaved(), applySettings, currentBrief(g.campaign));
}
function applySettings(st) {
  audio.setVolume(st.volume);
  camera.rig.noShake = !st.shake;
  if (renderer.shadowMap.enabled !== st.shadows) {
    renderer.shadowMap.enabled = st.shadows;
    scene.traverse((o) => {
      if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true;
    });
  }
  saveLegend(g.legend, st);
}

const FACTION_WORD = { guild: 'Saltmere Guild', admiralty: 'Ember Admiralty', brethren: 'Brethren of the Coast' };
function spyTarget() {
  const p = g.player;
  let best = null;
  for (const e of g.enemies) {
    if (!e.ship.alive || e.dormant) continue;
    const d = Math.hypot(e.ship.x - p.x, e.ship.z - p.z);
    if (d < 1500 && (!best || d < best.d)) best = { e, d };
  }
  if (!best) return null;
  best.e.seen = true;
  return { ship: best.e.ship, d: best.d };
}
function spyCard({ ship: s, d }) {
  const goods = ['sugar', 'spice', 'silk'].filter((k) => s.cargo[k] > 0).map((k) => `${s.cargo[k]} ${k}`);
  return [
    ['Ship', s.name],
    ['Master', s.captain ?? (s.kind === 'ghost' ? 'none living' : 'unknown')],
    ['Colours', s.kind === 'ghost' ? 'the drowned king' : FACTION_WORD[s.faction] ?? '-'],
    ['Rig', `${s.cls}, ${s.guns * 2} guns`],
    ['Hull', s.hull / s.hullMax > 0.7 ? 'sound' : s.hull / s.hullMax > 0.35 ? 'holed' : 'sinking'],
    ['Hold', goods.length ? goods.join(', ') : s.kind === 'merchant' ? 'stores' : 'powder and shot'],
    ['Range', `${Math.round(d)} m`],
  ];
}

/** Name tags for the sails in sight, set above each masthead on the screen. */
const tagPos = new THREE.Vector3();
function sailLabels() {
  const p = g.player;
  const out = [];
  for (const e of g.enemies) {
    const s = e.ship;
    if (!s.alive || e.dormant || !e.rig.root.visible) continue;
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (d > 650) continue;
    tagPos.set(s.x, waveHeight(s.x, s.z, g.time) + s.length * 0.95 + 4, s.z).project(camera.cam);
    if (tagPos.z > 1 || Math.abs(tagPos.x) > 0.92 || tagPos.y > 0.9 || tagPos.y < -0.7) continue;
    const calm = s.struck || (e.brain.peaceful && !e.brain.provoked);
    const what = s.struck ? 'colours struck' : s.kind === 'ghost' ? 'ghost galleon' : s.hunter ? 'pirate hunter' : s.kind === 'pirate' ? 'rival pirate' : s.kind === 'merchant' ? 'merchantman' : 'navy ' + s.cls;
    out.push({ x: (tagPos.x * 0.5 + 0.5) * innerWidth, y: (0.5 - tagPos.y * 0.5) * innerHeight, name: s.name, note: `${s.inTide ? 'in the black tide · ' : ''}${what} · ${Math.round(d)} m${s.struck ? '' : ` · hull ${Math.round((100 * s.hull) / s.hullMax)}%`}`, kind: s.inTide ? 'tide' : calm ? 'calm' : '' });
    if (out.length >= 4) break;
  }
  // the loaded battery that bears on the nearest foe: its range written on the water at the arc's rim
  const f = g.focusFoe;
  if (f && f.dist < 420 && !f.ship.struck) {
    for (const side of ['port', 'starboard']) {
      const arc = broadsideArc(p, side);
      const off = Math.abs(wrapAngle(Math.atan2(f.ship.x - p.x, f.ship.z - p.z) - arc.angle));
      if (off > Math.PI / 2) continue;
      const r = arc.range * 0.92;
      tagPos.set(p.x + Math.sin(arc.angle) * r, 1, p.z + Math.cos(arc.angle) * r).project(camera.cam);
      if (tagPos.z > 1 || Math.abs(tagPos.x) > 0.9 || Math.abs(tagPos.y) > 0.85) continue;
      const loaded = p.reload[side] <= 0;
      out.push({ x: (tagPos.x * 0.5 + 0.5) * innerWidth, y: (0.5 - tagPos.y * 0.5) * innerHeight, name: `${side === 'port' ? 'Port' : 'Starboard'} broadside`, note: `${Math.round(arc.range)} m · ${Math.min(gunsManned(p), p.guns)} guns · ${loaded ? (p.gauge >= 1 ? 'raking, ready' : 'ready') : 'reloading'}${f.dist <= arc.range ? ' · in range' : ''}`, kind: 'arc' });
    }
  }
  // no tag over another or over the chart
  const chart = document.getElementById('chart-corner').getBoundingClientRect();
  const panels = ['log-line', 'helm-instrument', 'boss-bar'].map((id) => document.getElementById(id).getBoundingClientRect()).filter((r) => r.width > 0);
  const kept = [];
  for (const l of out) {
    const box = { l: l.x - 120, r: l.x + 120, t: l.y - 44, b: l.y };
    const hit = (o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t;
    // a tag under the chart slides left of it rather than vanish
    if (hit({ l: chart.left, r: chart.right, t: chart.top, b: chart.bottom + 24 })) {
      l.x = chart.left - 128;
      box.l = l.x - 120;
      box.r = l.x + 120;
    }
    // a tag over the compass, the Crown's bar or the log drops below them
    for (const o of panels) {
      if (!hit({ l: o.left, r: o.right, t: o.top, b: o.bottom + 8 })) continue;
      l.y = o.bottom + 52;
      box.t = l.y - 44;
      box.b = l.y;
    }
    if (kept.some((k) => hit(k.box))) continue;
    kept.push({ ...l, box });
  }
  return kept;
}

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
    best.label = `${s.name}${s.captain ? ` · ${s.captain}` : ''}`;
    best.note = s.kind === 'ghost' && !best.telegraph ? `Weak point: the lantern-heart at her stern · ${Math.round(best.dist)} m` : s.route && best.brain.peaceful && !best.brain.provoked ? `${s.kind === 'merchant' ? 'Guild merchant on the lane' : 'Convoy escort'}, not looking for a fight · ${Math.round(best.dist)} m` : s.struck ? 'Colours struck. Board her (F): a prize leaves the sea clean' : best.telegraph ? 'Running out her guns!' : p.gauge > s.gauge && p.gauge > 0.05 ? 'You hold the weather gauge' : s.gauge > 0.05 ? 'She holds the weather gauge' : `${Math.round(best.dist)} m off`;
  }
  g.focusFoe = best;
  // goal marker: the next ship that carries a fragment
  const next = g.enemies.find((e) => e.ship.alive && !e.dormant && !e.ship.struck && (g.campaign.reachOpen ? e.enc.finale : !e.enc.finale));
  g.goal = next ? { x: next.ship.x, z: next.ship.z } : g.campaign.reachOpen ? { x: CROWN_MONUMENT.x, z: CROWN_MONUMENT.z } : null;
  g.objective = objective(g.campaign);
  const crown = g.enemies.find((e) => e.ship.kind === 'ghost');
  g.boss = crown && !crown.dormant && crown.ship.alive && Math.hypot(crown.ship.x - p.x, crown.ship.z - p.z) < 800 ? { ship: crown.ship, phase: g.bossState.phase } : null;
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
  const scale = g.state === 'sheet' ? (ui.lootOpen() || g.paused ? 0 : 0.12) : g.state === 'title' ? 0.6 : 1;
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
  for (const what of flotsam.update(p, g.wind, g.time, dt)) {
    ui.toast(haulFlotsam(p, what), 'gold');
    audio.click();
    if (++g.legend.counts.flotsam >= 5) feat('flotsam');
  }
  const cry = gulls.update(g.time, p, p);
  if (cry !== null) audio.gull(cry);
  const foe = g.focusFoe && !g.focusFoe.ship.struck && !(g.focusFoe.brain.peaceful && !g.focusFoe.brain.provoked) ? g.focusFoe : null;
  audio.drums(foe ? Math.max(0, Math.min(1, 1 - (foe.dist - 150) / 450)) : 0, !!g.boss, g.settings.music);
  if (g.atlasOpen) ui.drawAtlas(atlasState());
  camera.update(p, input, raw, g.state === 'sheet');
  audio.ambience(p.speed, g.wind.strength, g.time, mood);
  if (g.state !== 'title') ui.update(g, g.time);
  ui.labels(g.state === 'play' ? sailLabels() : []);
  input.endFrame();
  renderer.render(scene, camera.cam);
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.resize();
});
for (const b of document.querySelectorAll('#ammo-rack button')) b.addEventListener('click', () => (g.player.ammo = b.dataset.ammo));

for (const b of document.querySelectorAll('#flag-pick button')) {
  b.addEventListener('click', () => {
    g.flag = b.dataset.flag;
    for (const o of document.querySelectorAll('#flag-pick button')) o.classList.toggle('on', o === b);
    const keep = { x: g.player.x, z: g.player.z, heading: g.player.heading, speed: g.player.speed };
    spawnPlayer();
    Object.assign(g.player, keep);
  });
}
if (saved.name) document.getElementById('captain-name').value = saved.name;
applySettings(g.settings);

document.getElementById('set-sail').addEventListener('click', () => {
  audio.start();
  audio.setVolume(g.settings.volume);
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
if (params.get('shot')) applyShot(params.get('shot'), { g, ui, input, newVoyage, fireFrom, remember, spawnEnemies, camera, sky, defeat, deed, dock, openAtlas, stepLivingSea, stepTide });
requestAnimationFrame(frame);
