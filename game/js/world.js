// The archipelago, laid out by hand: Saltmere harbour at the centre, the Emerald Shoals west,
// Fort Cinder south, the Shattered Reef east and the Drowned Reach to the north.

import * as THREE from 'three';
import { buildIslandMesh, palmGeometry, rockGeometry, bushGeometry, plantIsland, islandHeight } from './models/island.js';
import { buildHarbour, buildFort, buildRuins, buildCrownMonument } from './models/props.js';
import { buildShip } from './models/ship.js';
import { mulberry32 } from './sim.js';

export const ISLANDS = [
  { name: 'Saltmere', x: -60, z: -150, radius: 70, shelf: 70, style: 'tropic', seed: 1, port: 'saltmere', dockAngle: Math.PI * 0.35 },
  { name: 'Wren Cay', x: 400, z: 280, radius: 44, shelf: 60, style: 'tropic', seed: 2 },
  { name: 'Parrot Key', x: 690, z: -60, radius: 36, shelf: 55, style: 'tropic', seed: 3 },
  { name: 'Lime Rock', x: 300, z: -260, radius: 22, shelf: 40, style: 'reef', seed: 4 },
  { name: 'Fort Cinder', x: -330, z: -760, radius: 78, shelf: 45, style: 'volcanic', seed: 5, fort: true, rockColor: 0x3a302c },
  { name: 'Ash Teeth', x: 120, z: -900, radius: 30, shelf: 30, style: 'volcanic', seed: 6, rockColor: 0x3a302c },
  { name: 'Shattered Reef', x: -760, z: 120, radius: 26, shelf: 80, style: 'reef', seed: 7 },
  { name: 'Gull Spit', x: -640, z: 420, radius: 18, shelf: 60, style: 'reef', seed: 8 },
  { name: 'Coral Ribs', x: -900, z: -40, radius: 16, shelf: 55, style: 'reef', seed: 9 },
  { name: 'Bellwether', x: 880, z: 640, radius: 54, shelf: 55, style: 'tropic', seed: 10, port: 'rooks', dockAngle: -2.45 },
  { name: 'Widow Isle', x: -980, z: -420, radius: 58, shelf: 50, style: 'volcanic', seed: 11, rockColor: 0x4a3e36 },
  { name: 'Kettle Rocks', x: 760, z: -720, radius: 40, shelf: 45, style: 'tropic', seed: 12 },
  { name: 'Drowned Steps', x: -300, z: 980, radius: 46, shelf: 70, style: 'ruin', seed: 13, ruins: true, rockColor: 0x5a625c },
  { name: 'Chapel Shoal', x: 420, z: 1060, radius: 30, shelf: 60, style: 'ruin', seed: 14, ruins: true, rockColor: 0x5a625c },
  { name: 'Lantern Isle', x: 160, z: 520, radius: 28, shelf: 50, style: 'tropic', seed: 15 },
];

const dockPoint = (s) => ({ x: s.x + Math.cos(s.dockAngle) * (s.radius + 75), z: s.z + Math.sin(s.dockAngle) * (s.radius + 75) });
export const PORT_POINT = dockPoint(ISLANDS[0]);
/** Where a ship comes alongside each harbour. */
export const PORT_POINTS = Object.fromEntries(ISLANDS.filter((s) => s.port).map((s) => [s.port, dockPoint(s)]));

/** The Guild's sea lane between the two harbours, clear of every island. */
export const TRADE_ROUTE = [PORT_POINTS.saltmere, { x: 230, z: 110 }, { x: 520, z: 400 }, { x: 700, z: 520 }, PORT_POINTS.rooks];

/** Sites a captain can discover: sail within `r` metres and the Atlas inks them in. */
export const SITES = [
  { id: 'saltmere', name: 'Saltmere harbour', x: -60, z: -150, r: 260, icon: 'port' },
  { id: 'rooks', name: "Rook's Nest", x: 880, z: 640, r: 240, icon: 'port' },
  { id: 'fort', name: 'Fort Cinder', x: -330, z: -760, r: 300, icon: 'fort' },
  { id: 'lime-wreck', name: 'Wreck on Lime Rock', x: 326, z: -232, r: 90, icon: 'wreck', salvage: true },
  { id: 'ash-vents', name: 'Ash Teeth vents', x: 120, z: -900, r: 170, icon: 'vent' },
  { id: 'reef', name: 'The Shattered Reef', x: -760, z: 120, r: 220, icon: 'reef' },
  { id: 'lantern', name: 'Lantern Isle light', x: 160, z: 520, r: 180, icon: 'light' },
  { id: 'steps', name: 'The Drowned Steps', x: -300, z: 980, r: 220, icon: 'ruin' },
  { id: 'chapel', name: 'Chapel Shoal', x: 420, z: 1060, r: 200, icon: 'ruin' },
  { id: 'crown-stone', name: 'The stone crown', x: 60, z: 1180, r: 200, icon: 'crown' },
];

export const CROWN_MONUMENT = { x: 60, z: 1180 };

export function buildWorld(scene) {
  const rand = mulberry32(1717);
  const palms = new THREE.InstancedMesh(palmGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 1400);
  const bushes = new THREE.InstancedMesh(bushGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 3000);
  bushes.count = 0;
  bushes.castShadow = true;
  bushes.receiveShadow = true;
  palms.count = 0;
  palms.castShadow = true;
  const rocks = new THREE.InstancedMesh(rockGeometry(3), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), 1000);
  rocks.count = 0;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  const fires = [];
  const plumes = [];
  const q = new THREE.Quaternion();
  for (const isl of ISLANDS) {
    scene.add(buildIslandMesh(isl));
    const palmsWanted = isl.style === 'tropic' ? Math.round(isl.radius * (isl.port ? 0.9 : 1.7)) : isl.style === 'reef' ? 8 : isl.style === 'ruin' ? 6 : 0;
    const bushesWanted = isl.style === 'tropic' ? Math.round(isl.radius * (isl.port ? 1.5 : 3.2)) : isl.style === 'volcanic' ? Math.round(isl.radius * 0.6) : Math.round(isl.radius * 1.2);
    plantIsland(isl, palms, rocks, rand, { palms: palmsWanted, bushes: bushesWanted, rocks: Math.round(isl.radius * (isl.style === 'reef' ? 0.9 : 0.4)) }, bushes);
    if (isl.port) scene.add(buildHarbour(isl, rand, isl.dockAngle, isl.port === 'rooks'));
    if (isl.fort) {
      const fort = buildFort(isl, rand, Math.PI * 0.3);
      fires.push(...fort.userData.fires);
      scene.add(fort);
    }
    if (isl.ruins) scene.add(buildRuins(isl, rand));
    if (isl.style === 'volcanic') {
      // black basalt stacks along the shore: the Ember Strait's teeth
      for (let i = 0; i < Math.round(isl.radius * 0.3); i++) {
        const a = rand() * Math.PI * 2;
        const r = isl.radius * (1.0 + rand() * 0.35);
        const s = 3 + rand() * 5;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(isl.x + Math.cos(a) * r, -1, isl.z + Math.sin(a) * r), q.setFromEuler(new THREE.Euler(rand() * 0.3, rand() * 6, rand() * 0.3)), new THREE.Vector3(s, s * (1.6 + rand() * 1.6), s));
        rocks.setColorAt(rocks.count, new THREE.Color(isl.rockColor ?? 0x3a302c).multiplyScalar(0.75 + rand() * 0.3));
        rocks.setMatrixAt(rocks.count++, m);
      }
      plumes.push({ x: isl.x, y: islandHeight(isl, 0, 0) - 2, z: isl.z, size: isl.radius / 40 });
    }
  }
  // lone sea stacks on the Shattered Reef: dangerous to cut close
  const stacks = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Matrix4();
    const x = -760 + (rand() - 0.5) * 260, z = 120 + (rand() - 0.5) * 340;
    const s = 2 + rand() * 4;
    m.compose(new THREE.Vector3(x, -0.5, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(), rand() * 6, rand())), new THREE.Vector3(s, s * 1.4, s));
    stacks.push({ x, z, radius: s * 1.1 });
    rocks.setColorAt(rocks.count, new THREE.Color(0x7a6c58));
    rocks.setMatrixAt(rocks.count++, m);
  }
  scene.add(palms, rocks, bushes);
  scene.add(buildCrownMonument(CROWN_MONUMENT.x, CROWN_MONUMENT.z));

  // A wreck on the Drowned Steps: the first ship the Crown took.
  const wreck = buildShip({ kind: 'ghost', cls: 'brig', length: 24, beam: 7, guns: 4 });
  for (const s of wreck.sails) s.mesh.visible = false;
  wreck.flagPivot.visible = false;
  wreck.root.position.set(-220, -2.6, 900);
  wreck.root.rotation.set(0.12, 0.8, 0.42);
  scene.add(wreck.root);

  // Moored in Saltmere: two merchantmen alongside the piers, canvas stowed.
  const salt = ISLANDS[0];
  const ax = Math.cos(salt.dockAngle), az = Math.sin(salt.dockAngle);
  for (const [off, cls, len] of [[-16 + 6, 'merchant', 22], [12 - 6.2, 'cutter', 17]]) {
    const m = buildShip({ kind: 'merchant', cls, length: len, beam: len * 0.27, guns: 2 });
    for (const sl of m.sails) sl.mesh.visible = false;
    const base = salt.radius * 0.97 + 1 + 20;
    m.root.position.set(salt.x + ax * base - az * off, -0.2, salt.z + az * base + ax * off);
    m.root.rotation.y = Math.atan2(ax, az);
    scene.add(m.root);
  }

  // Wrecked on Lime Rock in the Shoals: a merchantman that cut the reef too fine.
  const shoalWreck = buildShip({ kind: 'merchant', cls: 'merchant', length: 22, beam: 6.4, guns: 2 });
  for (const sl of shoalWreck.sails) sl.mesh.visible = false;
  shoalWreck.root.position.set(326, -1.6, -232);
  shoalWreck.root.rotation.set(-0.08, 2.2, -0.36);
  scene.add(shoalWreck.root);

  // Collision circles: the islands' cores plus the reef stacks as one shoal disc.
  const colliders = ISLANDS.map((s) => ({ x: s.x, z: s.z, radius: s.radius * 0.92 }));
  colliders.push(...stacks);
  colliders.push({ x: CROWN_MONUMENT.x, z: CROWN_MONUMENT.z, radius: 28 });
  colliders.push({ x: 326, z: -232, radius: 10 });
  return { colliders, palms, rocks, fires, plumes };
}
