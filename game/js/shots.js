// Photo moments for the screenshots in screenshots/: `?shot=<name>` starts a voyage and sails
// the Blacktide to a real situation of the campaign (the same ships, rules and HUD a player
// meets), then sets window.__shotReady once the moment has played out on its own.

import { onShipDefeated } from './progress.js';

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
    look(p, 0.62, 58, 0.17);
    ready(5000);
  } else if (name === 'combat') {
    // The Ember Strait at sunset: the Ember Sovereign on the Blacktide's beam under the walls of Fort Cinder.
    onShipDefeated(g.campaign, 'wren');
    Object.assign(foe('wren'), { counted: true, sinkT: 99 });
    foe('wren').ship.alive = false;
    const s = foe('sovereign');
    place(p, -130, -540, 2.21, 6);
    place(s.ship, -130 - 0.6 * 105, -540 - 0.8 * 105, 2.35, 6);
    s.brain.mode = 'engage';
    p.sail = 2;
    p.gauge = 0.995;
    look(p, 1.35, 72, 0.34);
    later(1500, () => remember(fireFrom(p, 'port', true), 'port'));
    ready(2650);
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
