// Photo moments for the screenshots in screenshots/: `?shot=<name>` starts a voyage and sails
// the Blacktide to a real situation of the campaign (the same ships, rules and HUD a player
// meets), then sets window.__shotReady once the moment has played out on its own.

import { onShipDefeated } from './progress.js';
import { acceptContract } from './trade.js';
import { addDeed } from './legend.js';

const PORT = { x: -60 + Math.cos(Math.PI * 0.35) * 145, z: -150 + Math.sin(Math.PI * 0.35) * 145 };

function place(ship, x, z, heading, speed) {
  Object.assign(ship, { x, z, heading, speed });
}

export function applyShot(name, ctx) {
  const { g, ui, newVoyage, fireFrom, remember, camera } = ctx;
  document.getElementById('title-screen').classList.add('hidden');
  ui.showHUD(true);
  newVoyage(true);
  g.state = 'play';
  const p = g.player;
  Object.assign(camera.rig, { lockYaw: true, side: 0 });
  const foe = (id) => g.enemies.find((e) => e.ship.id === id);
  const later = (ms, fn) => setTimeout(fn, ms);
  const ready = (ms) => later(ms, () => (window.__shotReady = true));

  // camera rig: 'from' is the bearing from the ship to the camera (sin, cos convention)
  const look = (ship, from, dist, pitch) => Object.assign(camera.rig, { yaw: from - ship.heading - Math.PI, pitch, dist });

  if (name === 'adventure') {
    // Standing out of Saltmere: the town, quay and lighthouse astern, the Gilded Wren hull-up to the north-west.
    place(p, 40, -10, 1.9, 7.5);
    p.sail = 3;
    const w = foe('wren');
    place(w.ship, -190, -130, 0.6, 5);
    look(p, 0.62, 66, 0.3);
    ready(5000);
  } else if (name === 'tide') {
    // The Ember Strait after two sinkings: the Wren and a revenue cutter went down here rather than
    // strike, and their black water has had a minute and a half to spread (the tide rules, run in
    // fast time). The Sovereign comes on through it; a third hull is about to go under.
    const h = 2.8, b = h - Math.PI / 2;
    const at = (d, br) => [-130 + Math.sin(br) * d, -540 + Math.cos(br) * d];
    for (const [id, d, br] of [['wren', 62, b + 0.5], ['cutter-a', 120, b - 0.25]]) {
      const e = foe(id);
      const [x, z] = at(d, br);
      Object.assign(e.ship, { x, z, alive: false, hull: 0 });
      Object.assign(e, { counted: true, sinkT: 99 });
      ctx.defeat(e, 'sunk');
    }
    ctx.stepTide(g.tide, 90);
    const s = foe('sovereign');
    place(p, -130, -540, h, 6);
    const [sx, sz] = at(108, b - 0.02);
    place(s.ship, sx, sz, h + 0.15, 4);
    s.brain.mode = 'engage';
    // the second cutter, holed and sinking, between them
    const c = foe('cutter-b');
    const [cx, cz] = at(50, b - 0.05);
    place(c.ship, cx, cz, h + 0.4, 2);
    c.ship.hull = 2;
    c.dormant = false;
    p.sail = 2;
    p.gauge = 0.995;
    look(p, 5.0, 58, 0.3);
    // the guns wait until the news of the first two sinkings has passed
    later(3800, () => remember(fireFrom(p, 'starboard', true), 'starboard'));
    let done = false;
    const poll = setInterval(() => {
      // ready once her own black-water headline is up and fully unrolled
      if (!done && !c.ship.alive && document.getElementById('rank-banner-perk').textContent.includes(c.ship.name)) {
        done = true;
        clearInterval(poll);
        later(800, () => (window.__shotReady = true));
      }
    }, 50);
    later(12000, () => {
      if (done) return;
      clearInterval(poll);
      console.error('tide shot: the cutter never went down; this frame is not the moment');
      window.__shotReady = true;
    });
  } else if (name === 'board') {
    // The other choice: a revenue cutter went down here rather than strike, and her black water
    // spreads astern; the Gilded Wren struck instead, lies alongside, and the captain boards her
    // (F) and takes her hold. A prize leaves the sea clean.
    const h = 2.8, b = h - Math.PI / 2;
    const at = (d, br) => [-130 + Math.sin(br) * d, -540 + Math.cos(br) * d];
    const c = foe('cutter-a');
    const [cx, cz] = at(105, b + 0.32);
    Object.assign(c.ship, { x: cx, z: cz, alive: false, hull: 0 });
    Object.assign(c, { counted: true, sinkT: 99 });
    ctx.defeat(c, 'sunk');
    ctx.stepTide(g.tide, 90);
    place(p, -130, -540, h, 1.5);
    p.sail = 1;
    const w = foe('wren');
    const [wx, wz] = at(34, b + 0.1);
    place(w.ship, wx, wz, h + 0.1, 0.5);
    w.ship.hull = w.ship.hullMax * 0.3;
    w.ship.struck = true;
    // the Sovereign stands off to the south, out of this fight
    place(foe('sovereign').ship, 300, -900, 1, 0);
    look(p, 5.1, 74, 0.34);
    // the same boarding as F alongside a struck ship: the plunder sheet, the captain's pick, the prize
    // after her black-water headline has gone by
    later(7000, () => {
      g.state = 'sheet';
      ui.openLoot(p, w.ship, () => {
        w.ship.alive = false;
        w.counted = true;
        ctx.defeat(w, 'boarded');
        g.state = 'play';
      });
    });
    // ready once the plunder sheet is really open over the struck prize
    const poll = setInterval(() => {
      if (!document.getElementById('loot-panel').classList.contains('hidden')) {
        clearInterval(poll);
        later(600, () => (window.__shotReady = true));
      }
    }, 50);
  } else if (name === 'combat') {
    // The Ember Strait at sunset: the Ember Sovereign on the Blacktide's beam under the walls of Fort Cinder.
    onShipDefeated(g.campaign, 'wren');
    Object.assign(foe('wren'), { counted: true, sinkT: 99 });
    foe('wren').ship.alive = false;
    const s = foe('sovereign');
    // sun low in the west behind the camera: both hulls lit gold, the Sovereign on the starboard beam
    const h = 2.8, b = h - Math.PI / 2;
    place(p, -130, -540, h, 6);
    place(s.ship, -130 + Math.sin(b) * 105, -540 + Math.cos(b) * 105, h + 0.12, 6);
    s.brain.mode = 'engage';
    p.sail = 2;
    p.gauge = 0.995;
    look(p, 5.05, 95, 0.36);
    later(1500, () => remember(fireFrom(p, 'starboard', true), 'starboard'));
    ready(3900);
  } else if (name === 'captain') {
    // After the Wren: a battered hull, hands lost, and the ship's book open to rebalance them.
    const w = foe('wren');
    place(p, 420, 140, 2.4, 3);
    place(w.ship, 470, 90, 2.0, 1);
    w.ship.struck = true;
    w.ship.hull = 30;
    p.hull = 104;
    p.sailHealth = 0.72;
    p.crew = { gunners: 9, riggers: 8, carpenters: 4 };
    p.cargo = { gold: 236, supplies: 61, powder: 44, rum: 3 };
    p.morale = 0.58;
    camera.rig.yaw = 0.35;
    camera.rig.pitch = 0.36;
    camera.rig.dist = 72;
    camera.rig.side = 26;
    later(2200, () => {
      ui.openCrew(p);
      g.state = 'sheet';
    });
    // the captain moves a topman to the guns: the book inks the change and shows the old figures
    later(3000, () => document.querySelector('#crew-table button[data-move="riggers:gunners"]').click());
    ready(3500);
  } else if (name === 'atlas' || name === 'port') {
    // Mid-voyage: the Blacktide has sailed out to the Lime Rock wreck, taken the Wren, run up the
    // lane to Rook's Nest and back. She sails that track here in fast time through the same
    // discovery and legend rules, then the captain opens the Atlas (M) or docks at the Nest.
    const track = [[PORT.x, PORT.z], [160, -120], [326, -200], [470, 60], [470, 100], [560, 300], [760, 470], [820, 560], [620, 470], [300, 320], [160, 470], [-60, 300], [-300, 160], [-560, 120], [-420, -260]];
    const w = foe('wren');
    let k = 0;
    const leg = () => {
      if (k >= track.length) return;
      const [x, z] = track[k++];
      const [nx, nz] = track[Math.min(k, track.length - 1)];
      for (let i = 0; i < 8; i++) {
        place(p, x + ((nx - x) * i) / 8, z + ((nz - z) * i) / 8, Math.atan2(nx - x, nz - z), 6);
        ctx.stepLivingSea(0.6);
      }
      if (k === 4) {
        w.ship.struck = true;
        w.ship.alive = false;
        w.counted = true;
        w.sinkT = 99;
        ctx.defeat(w, 'boarded');
        p.cargo.silk = 6;
        p.cargo.spice = 10;
      }
    };
    for (let i = 0; i < track.length; i++) leg();
    for (const id of ['convoy-raid', 'ash-chart', 'jenny']) acceptContract(g.contracts, id);
    p.cargo.gold = 342;
    p.hull = 128;
    for (const e of g.enemies) if (Math.hypot(e.ship.x - p.x, e.ship.z - p.z) < 900 || e.ship.kind === 'pirate') e.seen = true;
    if (name === 'atlas') {
      place(p, -420, -260, 2.6, 6);
      later(1200, () => ctx.openAtlas());
    } else {
      const nest = { x: 880 + Math.cos(-2.45) * 129, z: 640 + Math.sin(-2.45) * 129 };
      place(p, nest.x, nest.z, 0.9, 0.5);
      p.sail = 1;
      look(p, 2.2, 70, 0.25);
      later(1200, () => ctx.dock('rooks'));
    }
    ready(2600);
  } else if (name === 'boss') {
    // The Maelstrom: the Crown below two-thirds of her hull calls a whirlpool under the Blacktide.
    // This captain boarded the Wren but sank the frigate and both cutters where they fought them:
    // the black tide those sinkings left (run on in fast time) has fed the Crown and swollen her rings.
    for (const id of ['wren', 'sovereign', 'cutter-a', 'cutter-b']) {
      const e = foe(id);
      Object.assign(e, { counted: true, sinkT: 99 });
      e.ship.alive = false;
      ctx.defeat(e, id === 'wren' ? 'boarded' : 'sunk');
    }
    ctx.stepTide(g.tide, 120);
    addDeed(g.legend, 'sink-navy', { infamy: 380 });
    const c = foe('crown');
    c.dormant = false;
    place(p, 120, 960, 4.4, 6);
    place(c.ship, 185, 1015, 4.3, 4);
    c.ship.hull = c.ship.hullMax * 0.6;
    // the next sim step pours the tide into her; then she is holed below two-thirds of that greater hull
    later(400, () => (c.ship.hull = c.ship.hullMax * 0.6));
    c.brain.mode = 'engage';
    // from astern of the Blacktide, looking up at the Crown across the rings
    look(p, 4.05, 52, 0.17);
    // wait on the fight itself: the Maelstrom's first ring rises, the Crown fires, the Blacktide answers
    let fired = false;
    const t0 = performance.now();
    const poll = setInterval(() => {
      const z = g.bossState.zones[0];
      if (performance.now() - t0 < 7000) return; // let the news of the sinkings pass first
      if (z && z.t > 0.6 && !fired) {
        fired = true;
        fireFrom(c.ship, 'port', false);
        later(700, () => remember(fireFrom(p, 'starboard', true), 'starboard'));
      }
      if (z && z.t > 2.1) {
        clearInterval(poll);
        window.__shotReady = true;
      }
    }, 40);
  } else if (name === 'crown') {
    // The chart whole, the Reach open, and the Drowned Crown out of the fog.
    for (const id of ['wren', 'sovereign', 'cutter-a', 'cutter-b']) {
      onShipDefeated(g.campaign, id);
      const e = foe(id);
      if (e) {
        e.ship.alive = false;
        e.counted = true;
        e.sinkT = 99;
      }
    }
    const c = foe('crown');
    c.dormant = false;
    // moonlight on the Reach: the Crown between the Blacktide and the sunken stone crown
    place(p, 150, 965, 4.71, 5);
    place(c.ship, 200, 1040, 4.9, 4);
    c.ship.hull = 300;
    c.brain.mode = 'engage';
    p.cargo.gold = 410;
    look(p, -3.1, 70, 0.22);
    later(1300, () => fireFrom(c.ship, 'starboard', false));
    later(1800, () => remember(fireFrom(p, 'port', true), 'port'));
    ready(2700);
  }
}
