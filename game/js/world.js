// The archipelago, laid out by hand: Saltmere harbour at the centre, the Emerald Shoals west,
// Fort Cinder south, the Shattered Reef east and the Drowned Reach to the north.

import * as THREE from 'three';
import { buildIslandMesh, palmGeometry, rockGeometry, plantIsland } from './models/island.js';
import { buildHarbour, buildFort, buildRuins, buildCrownMonument } from './models/props.js';
import { buildShip } from './models/ship.js';
import { mulberry32 } from './sim.js';

export const ISLANDS = [
  { name: 'Saltmere', x: -60, z: -150, radius: 70, shelf: 70, style: 'tropic', seed: 1, port: true, dockAngle: Math.PI * 0.35 },
  { name: 'Wren Cay', x: 400, z: 280, radius: 44, shelf: 60, style: 'tropic', seed: 2 },
  { name: 'Parrot Key', x: 690, z: -60, radius: 36, shelf: 55, style: 'tropic', seed: 3 },
  { name: 'Lime Rock', x: 300, z: -260, radius: 22, shelf: 40, style: 'reef', seed: 4 },
  { name: 'Fort Cinder', x: -330, z: -760, radius: 78, shelf: 45, style: 'volcanic', seed: 5, fort: true, rockColor: 0x3a302c },
  { name: 'Ash Teeth', x: 120, z: -900, radius: 30, shelf: 30, style: 'volcanic', seed: 6, rockColor: 0x3a302c },
  { name: 'Shattered Reef', x: -760, z: 120, radius: 26, shelf: 80, style: 'reef', seed: 7 },
  { name: 'Gull Spit', x: -640, z: 420, radius: 18, shelf: 60, style: 'reef', seed: 8 },
  { name: 'Coral Ribs', x: -900, z: -40, radius: 16, shelf: 55, style: 'reef', seed: 9 },
  { name: 'Bellwether', x: 880, z: 640, radius: 54, shelf: 55, style: 'tropic', seed: 10 },
  { name: 'Widow Isle', x: -980, z: -420, radius: 58, shelf: 50, style: 'volcanic', seed: 11, rockColor: 0x4a3e36 },
  { name: 'Kettle Rocks', x: 760, z: -720, radius: 40, shelf: 45, style: 'tropic', seed: 12 },
  { name: 'Drowned Steps', x: -300, z: 980, radius: 46, shelf: 70, style: 'ruin', seed: 13, ruins: true, rockColor: 0x5a625c },
  { name: 'Chapel Shoal', x: 420, z: 1060, radius: 30, shelf: 60, style: 'ruin', seed: 14, ruins: true, rockColor: 0x5a625c },
  { name: 'Lantern Isle', x: 160, z: 520, radius: 28, shelf: 50, style: 'tropic', seed: 15 },
];

export const PORT_POINT = (() => {
  const s = ISLANDS[0];
  return { x: s.x + Math.cos(s.dockAngle) * (s.radius + 40), z: s.z + Math.sin(s.dockAngle) * (s.radius + 40) };
})();

export const CROWN_MONUMENT = { x: 60, z: 1180 };

export function buildWorld(scene) {
  const rand = mulberry32(1717);
  const palms = new THREE.InstancedMesh(palmGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 900);
  palms.count = 0;
  palms.castShadow = true;
  const rocks = new THREE.InstancedMesh(rockGeometry(3), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), 700);
  rocks.count = 0;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  for (const isl of ISLANDS) {
    scene.add(buildIslandMesh(isl));
    const palmsWanted = isl.style === 'tropic' ? Math.round(isl.radius * 1.1) : isl.style === 'reef' ? 6 : 0;
    plantIsland(isl, palms, rocks, rand, { palms: palmsWanted, rocks: Math.round(isl.radius * (isl.style === 'reef' ? 0.9 : 0.4)) });
    if (isl.port) scene.add(buildHarbour(isl, rand, isl.dockAngle));
    if (isl.fort) scene.add(buildFort(isl, rand, Math.PI * 0.3));
    if (isl.ruins) scene.add(buildRuins(isl, rand));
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
  scene.add(palms, rocks);
  scene.add(buildCrownMonument(CROWN_MONUMENT.x, CROWN_MONUMENT.z));

  // A wreck on the Drowned Steps: the first ship the Crown took.
  const wreck = buildShip({ kind: 'ghost', cls: 'brig', length: 24, beam: 7, guns: 4 });
  for (const s of wreck.sails) s.mesh.visible = false;
  wreck.flagPivot.visible = false;
  wreck.root.position.set(-220, -2.6, 900);
  wreck.root.rotation.set(0.12, 0.8, 0.42);
  scene.add(wreck.root);

  // Collision circles: the islands' cores plus the reef stacks as one shoal disc.
  const colliders = ISLANDS.map((s) => ({ x: s.x, z: s.z, radius: s.radius * 0.92 }));
  colliders.push(...stacks);
  colliders.push({ x: CROWN_MONUMENT.x, z: CROWN_MONUMENT.z, radius: 20 });
  return { colliders, palms, rocks };
}
