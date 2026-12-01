// The living sea: Guild convoys working the lane between Saltmere and Rook's Nest with a cutter
// in escort, the Admiralty's pirate hunter sent when the bounty climbs, Mad Ines's Scarlet Jenny
// cruising the Ember Strait, flotsam bobbing where ships went down, and the sites a captain
// discovers. Ships it raises are ordinary sim.js ships run by ai.js, so they fight like any other.

import * as THREE from 'three';
import { TRADE_ROUTE, SITES } from './world.js';
import { waveHeight } from './waves.js';

let serial = 0;

/** Ship specs for what the sea sends. */
export function convoySpec(rand, reverse) {
  const goods = ['sugar', 'spice', 'silk'][Math.floor(rand() * 3)];
  const route = reverse ? [...TRADE_ROUTE].reverse() : TRADE_ROUTE;
  const start = route[0];
  const id = `convoy-${++serial}`;
  const names = ['Patience', 'Good Hope', 'Saltmere Lass', 'Constant Wren', 'Abundance', 'Ledger', 'Fair Return'];
  return {
    merchant: { id, name: names[serial % names.length], kind: 'merchant', faction: 'guild', cls: 'merchant', x: start.x, z: start.z, heading: 0, hull: 110, guns: 4, maxSpeed: 6.8, crew: { gunners: 8, riggers: 6, carpenters: 2 }, cargo: { [goods]: 14 }, loot: { gold: 120, supplies: 25, powder: 20, crew: 5, goods: { [goods]: 14 } }, route },
    escort: rand() < 0.6 ? { id: `${id}-escort`, name: 'Revenue cutter ' + ['Vigil', 'Tally', 'Warden'][serial % 3], kind: 'navy', faction: 'admiralty', cls: 'cutter', x: start.x - 40, z: start.z - 30, heading: 0, hull: 100, guns: 4, maxSpeed: 8.8, length: 20, beam: 5.6, crew: { gunners: 8, riggers: 6, carpenters: 2 }, loot: { gold: 80, supplies: 25, powder: 40, crew: 4 }, route, escortOf: id } : null,
  };
}

export function hunterSpec(n, px, pz) {
  const a = Math.atan2(px, pz) + Math.PI * 0.8;
  return { id: `hunter-${n}`, name: n > 1 ? 'Kestrel II' : 'Kestrel', captain: 'Capt. Vane Hollis', kind: 'navy', faction: 'admiralty', hunter: true, cls: 'frigate', x: Math.max(-1050, Math.min(1050, px + Math.sin(a) * 620)), z: Math.max(-1050, Math.min(700, pz + Math.cos(a) * 620)), heading: a + Math.PI, hull: 200 + n * 30, guns: 8, maxSpeed: 9.4, length: 30, beam: 8, crew: { gunners: 16, riggers: 9, carpenters: 4 }, loot: { gold: 260, supplies: 40, powder: 60, crew: 6 } };
}

export const RIVAL_SPEC = { id: 'jenny', name: 'Scarlet Jenny', captain: "Ines 'Mad' Corra", rival: 'ines', kind: 'pirate', faction: 'brethren', cls: 'brig', x: 520, z: -640, heading: 1.2, hull: 170, guns: 6, maxSpeed: 9.8, length: 25, beam: 7, crew: { gunners: 12, riggers: 9, carpenters: 3 }, loot: { gold: 320, supplies: 30, powder: 50, crew: 6, goods: { silk: 8 } } };

/** Flotsam: casks and crates that bob where ships sank. Sail over one to haul it aboard. */
export function createFlotsam(scene, rand) {
  const cask = new THREE.CylinderGeometry(0.55, 0.55, 1.2, 10);
  const crate = new THREE.BoxGeometry(1.2, 0.9, 1.2);
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5634, roughness: 0.9 });
  const band = new THREE.MeshStandardMaterial({ color: 0xbd904f, roughness: 0.5, metalness: 0.5, emissive: 0x3a2a10 });
  const items = [];
  const kinds = [
    { gold: 30 },
    { supplies: 8 },
    { rum: 2 },
    { powder: 8 },
    { spice: 4 },
    { gold: 55 },
  ];
  function spawn(x, z, n = 3) {
    for (let i = 0; i < n; i++) {
      const grp = new THREE.Group();
      const isCask = rand() < 0.5;
      const m = new THREE.Mesh(isCask ? cask : crate, wood);
      if (isCask) m.rotation.z = Math.PI / 2;
      grp.add(m);
      const b = new THREE.Mesh(isCask ? new THREE.TorusGeometry(0.56, 0.06, 4, 12) : new THREE.BoxGeometry(1.25, 0.12, 1.25), band);
      if (isCask) b.rotation.y = Math.PI / 2;
      grp.add(b);
      const it = { x: x + (rand() - 0.5) * 30, z: z + (rand() - 0.5) * 30, spin: rand() * 6, what: kinds[Math.floor(rand() * kinds.length)], mesh: grp, life: 240 };
      grp.scale.setScalar(1.3);
      scene.add(grp);
      items.push(it);
    }
  }
  return {
    items,
    spawn,
    /** Bob the flotsam on the swell, drift it downwind; returns the pieces the ship sailed over. */
    update(ship, wind, t, dt) {
      const got = [];
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.x += Math.sin(wind.dir) * dt * 0.4;
        it.z += Math.cos(wind.dir) * dt * 0.4;
        it.life -= dt;
        it.mesh.position.set(it.x, waveHeight(it.x, it.z, t) + 0.1, it.z);
        it.mesh.rotation.set(Math.sin(t * 1.3 + it.spin) * 0.25, it.spin + t * 0.1, Math.cos(t * 1.1 + it.spin) * 0.2);
        if (ship.alive && Math.hypot(it.x - ship.x, it.z - ship.z) < ship.length * 0.55) {
          got.push(it.what);
          it.life = 0;
        }
        if (it.life <= 0) {
          scene.remove(it.mesh);
          items.splice(i, 1);
        }
      }
      return got;
    },
    clear() {
      for (const it of items) scene.remove(it.mesh);
      items.length = 0;
    },
  };
}

/** Haul a piece aboard. Returns the words for the toast. */
export function haulFlotsam(ship, what) {
  const k = Object.keys(what)[0];
  ship.cargo[k] = (ship.cargo[k] ?? 0) + what[k];
  const words = { gold: 'gold', supplies: 'stores', rum: 'casks of rum', powder: 'kegs of powder', spice: 'spice' };
  return `Flotsam hauled aboard: ${what[k]} ${words[k]}`;
}

/** Sites the ship has come close enough to put on the Atlas. Returns newly found ones. */
export function discover(found, x, z) {
  const fresh = [];
  for (const s of SITES) {
    if (found.has(s.id)) continue;
    if (Math.hypot(s.x - x, s.z - z) < s.r) {
      found.add(s.id);
      fresh.push(s);
    }
  }
  return fresh;
}
