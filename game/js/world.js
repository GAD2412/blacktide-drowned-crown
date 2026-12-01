// Builds the archipelago laid out in isles.js: island meshes, palms, rocks and stacks, the two
// harbours, Fort Cinder, the ruins of the Reach, the stone crown and the wrecks; returns colliders.

import * as THREE from 'three';
import { buildIslandMesh, palmGeometry, rockGeometry, bushGeometry, plantIsland, islandHeight } from './models/island.js';
import { buildHarbour, buildFort, buildRuins, buildCrownMonument } from './models/props.js';
import { buildShip } from './models/ship.js';
import { mulberry32 } from './sim.js';

import { ISLANDS, CROWN_MONUMENT } from './isles.js';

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
