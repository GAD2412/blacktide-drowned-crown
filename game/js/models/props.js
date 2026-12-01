// Landmarks that make the chart worth reading: Saltmere's harbour and lighthouse,
// Fort Cinder's walls, the drowned ruins and the half-sunk stone crown of the old kingdom.

import * as THREE from 'three';
import { islandHeight } from './island.js';

const stone = new THREE.MeshStandardMaterial({ color: 0x9a907c, roughness: 0.92 });
const darkStone = new THREE.MeshStandardMaterial({ color: 0x4d4640, roughness: 0.95 });
const mossStone = new THREE.MeshStandardMaterial({ color: 0x5f7064, roughness: 0.95 });
const wood = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 0.9 });
const roofs = [0x9f342e, 0x8a4a2c, 0x6d3b2a, 0xb0663a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
const walls = [0xe8d5aa, 0xd9c7a0, 0xcfd6c6, 0xe2c9a4].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));

function shadowed(o) {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return o;
}

function house(rand) {
  const g = new THREE.Group();
  const w = 4 + rand() * 3, d = 4 + rand() * 3, h = 3 + rand() * 2.5;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), walls[Math.floor(rand() * walls.length)]);
  body.position.y = h / 2;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.4, 4), roofs[Math.floor(rand() * roofs.length)]);
  roof.position.y = h + 1.2;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  g.add(body, roof);
  return g;
}

/** Saltmere: a stone quay, timber piers, a waterfront of houses and a lighthouse on the point. */
export function buildHarbour(isl, rand, dockAngle) {
  const g = new THREE.Group();
  const ax = Math.cos(dockAngle), az = Math.sin(dockAngle);
  const shore = isl.radius * 0.98;
  // piers out into the bay
  for (const off of [-14, 10]) {
    const pier = new THREE.Group();
    const len = 34;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4, 0.5, len), wood);
    deck.position.set(0, 1.6, len / 2);
    pier.add(deck);
    for (let k = 0; k < 8; k++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 6, 6), wood);
      post.position.set(k % 2 ? 1.8 : -1.8, -1.2, 2 + Math.floor(k / 2) * (len / 4));
      pier.add(post);
    }
    pier.position.set(isl.x + ax * shore - az * off, 0, isl.z + az * shore + ax * off);
    pier.rotation.y = Math.atan2(ax, az);
    g.add(pier);
  }
  // waterfront houses on a terrace above the beach
  for (let i = 0; i < 16; i++) {
    const a = dockAngle + (rand() - 0.5) * 1.5;
    const r = isl.radius * (0.55 + rand() * 0.3);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const hh = house(rand);
    hh.position.set(isl.x + x, Math.max(1.5, islandHeight(isl, x, z)) - 0.4, isl.z + z);
    hh.rotation.y = -a + Math.PI / 2 + (rand() - 0.5) * 0.4;
    g.add(hh);
  }
  // lighthouse on the point
  const la = dockAngle + 1.1;
  const lx = Math.cos(la) * isl.radius * 0.8, lz = Math.sin(la) * isl.radius * 0.8;
  const ly = Math.max(1, islandHeight(isl, lx, lz));
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.6, 22, 12), walls[0]);
  tower.position.set(isl.x + lx, ly + 11, isl.z + lz);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.7, 2.2, 12), roofs[0]);
  band.position.set(isl.x + lx, ly + 15, isl.z + lz);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.6, 10), new THREE.MeshStandardMaterial({ color: 0x332a1a, emissive: 0xffc46a, emissiveIntensity: 2.4 }));
  lamp.position.set(isl.x + lx, ly + 23.3, isl.z + lz);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3, 10), darkStone);
  cap.position.set(isl.x + lx, ly + 26, isl.z + lz);
  g.add(tower, band, lamp, cap);
  return shadowed(g);
}

/** Fort Cinder: a curtain wall with crenels, round bastions and guns, on volcanic rock. */
export function buildFort(isl, rand, facing) {
  const g = new THREE.Group();
  const cx = isl.x + Math.cos(facing) * isl.radius * 0.45;
  const cz = isl.z + Math.sin(facing) * isl.radius * 0.45;
  const base = Math.max(4, islandHeight(isl, cx - isl.x, cz - isl.z));
  const R = 26;
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a0 = facing - Math.PI * 0.75 + (i / n) * Math.PI * 1.5;
    const a1 = facing - Math.PI * 0.75 + ((i + 1) / n) * Math.PI * 1.5;
    const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R;
    const x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 9, 3), stone);
    wall.position.set((x0 + x1) / 2, base + 4.5, (z0 + z1) / 2);
    wall.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    g.add(wall);
    for (let k = 0; k < 4; k++) {
      const cren = new THREE.Mesh(new THREE.BoxGeometry(len / 8, 1.4, 3.2), stone);
      const f = (k + 0.5) / 4;
      cren.position.set(x0 + (x1 - x0) * f, base + 9.7, z0 + (z1 - z0) * f);
      cren.rotation.y = wall.rotation.y;
      g.add(cren);
    }
    const bastion = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 12, 14), stone);
    bastion.position.set(x0, base + 6, z0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5, 4, 14), roofs[2]);
    roof.position.set(x0, base + 14, z0);
    g.add(bastion, roof);
  }
  const keep = new THREE.Mesh(new THREE.BoxGeometry(14, 16, 14), stone);
  keep.position.set(cx, base + 8, cz);
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 10, 6), wood);
  flagPole.position.set(cx, base + 21, cz);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.6), new THREE.MeshStandardMaterial({ color: 0xc4512a, side: THREE.DoubleSide }));
  banner.position.set(cx + 2, base + 24.5, cz);
  g.add(keep, flagPole, banner);
  return shadowed(g);
}

/** Drowned Reach ruins: broken colonnades and arches standing in the shallows. */
export function buildRuins(isl, rand) {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.3;
    const r = isl.radius * (0.75 + rand() * 0.6);
    const x = isl.x + Math.cos(a) * r, z = isl.z + Math.sin(a) * r;
    const h = 6 + rand() * 12;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, h, 10), rand() > 0.5 ? mossStone : stone);
    col.position.set(x, h / 2 - 2, z);
    col.rotation.z = (rand() - 0.5) * 0.25;
    g.add(col);
    if (i % 3 === 0) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(5, 0.9, 6, 14, Math.PI), mossStone);
      arch.position.set(x, h - 2, z);
      arch.rotation.y = a;
      g.add(arch);
    }
  }
  return shadowed(g);
}

/** The landmark of the Reach: a colossal stone crown, tilted and half swallowed by the sea. */
export function buildCrownMonument(x, z) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 9, 28, 1, true), mossStone);
  ring.material = mossStone.clone();
  ring.material.side = THREE.DoubleSide;
  g.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(2.6, 11, 4), mossStone);
    spike.position.set(Math.cos(a) * 16, 9.5, Math.sin(a) * 16);
    g.add(spike);
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(1.4), new THREE.MeshStandardMaterial({ color: 0x0f3b36, emissive: 0x3fe0c0, emissiveIntensity: 1.6 }));
    jewel.position.set(Math.cos(a) * 16.9, 1, Math.sin(a) * 16.9);
    g.add(jewel);
  }
  g.position.set(x, -3, z);
  g.rotation.set(0.32, 0.4, -0.18);
  return shadowed(g);
}
