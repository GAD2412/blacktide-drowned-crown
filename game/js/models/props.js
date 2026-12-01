// Landmarks that make the chart worth reading, each composed to be sailed past:
//  - Saltmere: a stone quay and timber piers, warehouses, a terraced town of shuttered houses,
//    a church tower and the lighthouse on the point, crates and barrels on the wharf;
//  - Fort Cinder: a curtain wall and round bastions on black rock, guns in the embrasures,
//    a sea gate, a keep and braziers that burn through the Ember Strait's sunset;
//  - the Drowned Reach: a sunken temple of steps, colonnades and a fallen head, and the
//    colossal stone crown of the old kingdom, tilted and half swallowed by the sea.

import * as THREE from 'three';
import { islandHeight } from './island.js';

const stone = new THREE.MeshStandardMaterial({ color: 0x9a907c, roughness: 0.92 });
const darkStone = new THREE.MeshStandardMaterial({ color: 0x4d4640, roughness: 0.95 });
const fortStone = new THREE.MeshStandardMaterial({ color: 0x6e6158, roughness: 0.93 });
const mossStone = new THREE.MeshStandardMaterial({ color: 0x5f7064, roughness: 0.95 });
const wood = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 0.9 });
const darkWood = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
const iron = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.45, metalness: 0.7 });
const roofs = [0x9f342e, 0x8a4a2c, 0x6d3b2a, 0xb0663a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
const fire = new THREE.MeshStandardMaterial({ color: 0x331a08, emissive: 0xff7a22, emissiveIntensity: 3 });
const glowLamp = new THREE.MeshStandardMaterial({ color: 0x332a1a, emissive: 0xffc46a, emissiveIntensity: 2.4 });

/** Plaster front with two rows of shuttered windows and a door, drawn once and tinted per house. */
function facadeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(90,70,50,${Math.random() * 0.06})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 6, 2 + Math.random() * 6);
  }
  const win = (x, y) => {
    g.fillStyle = '#2a1d14';
    g.fillRect(x, y, 16, 20);
    g.fillStyle = '#3f6a5c';
    g.fillRect(x - 7, y, 6, 20);
    g.fillRect(x + 17, y, 6, 20);
    g.fillStyle = 'rgba(255,214,140,0.5)';
    g.fillRect(x + 3, y + 3, 10, 6);
  };
  win(22, 22);
  win(84, 22);
  win(22, 70);
  g.fillStyle = '#4a3020';
  g.fillRect(80, 76, 22, 52);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, 118, 128, 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let facade;
const wallTints = [0xf0dfb8, 0xe6d2a8, 0xd8e0d2, 0xf2d3b0, 0xe9c9a0, 0xcfd9e0];
let wallMats;

function shadowed(o) {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return o;
}

function gable(w, d, h, mat) {
  // a triangular prism: ridge along x
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(d * 0.62, d * 0.62, w * 1.08, 3), mat);
  roof.rotation.z = Math.PI / 2;
  roof.rotation.x = -Math.PI / 2; // apex up; the eaves sit d * 0.31 below the centre
  return roof;
}

function house(rand, big = false) {
  const g = new THREE.Group();
  const w = (big ? 8 : 4.5) + rand() * 3, d = 4.5 + rand() * 2.5, h = (big ? 6 : 4) + rand() * 3;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMats[Math.floor(rand() * wallMats.length)]);
  body.position.y = h / 2;
  const roof = gable(w, d, 2.4 + rand(), roofs[Math.floor(rand() * roofs.length)]);
  roof.position.y = h + d * 0.31;
  g.add(body, roof);
  if (rand() > 0.5) {
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 0.8), darkStone);
    chim.position.set(w * 0.3, h + 1.4, d * 0.1);
    g.add(chim);
  }
  return g;
}

function cargoPile(rand, x, y, z, n) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const crate = rand() > 0.45;
    const m = crate ? new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), wood) : new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 10), darkWood);
    m.position.set(x + (rand() - 0.5) * 3, y + 0.55 + (i > n / 2 ? 1.1 : 0), z + (rand() - 0.5) * 3);
    m.rotation.y = rand() * 3;
    g.add(m);
  }
  return g;
}

/** Saltmere: quay, piers, warehouses, a terraced town, a church tower and the lighthouse. */
export function buildHarbour(isl, rand, dockAngle, haven = false) {
  facade = facade ?? facadeTexture();
  wallMats = wallMats ?? wallTints.map((c) => new THREE.MeshStandardMaterial({ color: c, map: facade, roughness: 0.85 }));
  const g = new THREE.Group();
  const ax = Math.cos(dockAngle), az = Math.sin(dockAngle);
  const shore = isl.radius * 0.97;
  const at = (a, r) => [isl.x + Math.cos(a) * r, isl.z + Math.sin(a) * r];
  // stone quay along the bay, with bollards and lamps
  for (let k = -6; k <= 6; k++) {
    const a = dockAngle + k * 0.085;
    const [x, z] = at(a, shore);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.2, 5), stone);
    seg.position.set(x, 0.6, z);
    seg.rotation.y = -a;
    g.add(seg);
    if (k % 2 === 0) {
      const [bx, bz] = at(a, shore + 2);
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.8, 8), iron);
      bollard.position.set(bx, 3.1, bz);
      g.add(bollard);
    }
    if (k % 3 === 0) {
      const [lx, lz] = at(a, shore - 1.5);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.5, 6), iron);
      post.position.set(lx, 4.4, lz);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), glowLamp);
      lamp.position.set(lx, 6.3, lz);
      g.add(post, lamp);
    }
  }
  // piers out into the bay, laden
  for (const off of [-16, 12]) {
    const pier = new THREE.Group();
    const len = 38;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.5, len), wood);
    deck.position.set(0, 1.8, len / 2);
    pier.add(deck);
    for (let k = 0; k < 10; k++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 6.5, 6), darkWood);
      post.position.set(k % 2 ? 2 : -2, -1.1, 2 + Math.floor(k / 2) * (len / 5));
      pier.add(post);
    }
    pier.add(cargoPile(rand, 0.6, 2, len * 0.45, 6));
    // a cargo crane at the pier head
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 8, 6), darkWood);
    mast.position.set(-1.5, 6, len - 3);
    const jib = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 7, 6), darkWood);
    jib.position.set(1.2, 9, len - 3);
    jib.rotation.z = -1.1;
    pier.add(mast, jib);
    const [px, pz] = at(dockAngle, shore + 1);
    pier.position.set(px - az * off, 0, pz + ax * off);
    pier.rotation.y = Math.atan2(ax, az);
    g.add(pier);
  }
  // warehouses behind the quay
  for (let k = -2; k <= 2; k++) {
    const a = dockAngle + k * 0.2 + 0.04;
    const [x, z] = at(a, shore - 9);
    const w = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 7), k % 2 ? stone : wallMats[1]);
    body.position.y = 3;
    const roof = gable(12, 7, 3, roofs[k & 1 ? 1 : 2]);
    roof.position.y = 6 + 7 * 0.31;
    w.add(body, roof);
    w.position.set(x, Math.max(2.2, islandHeight(isl, x - isl.x, z - isl.z)) - 0.3, z);
    w.rotation.y = -a + Math.PI / 2;
    g.add(w);
    g.add(cargoPile(rand, x + Math.cos(a) * 5, Math.max(2.2, islandHeight(isl, x - isl.x, z - isl.z)), z + Math.sin(a) * 5, 4));
  }
  // the town climbing the hill in terraces
  for (let i = 0; i < (haven ? 30 : 46); i++) {
    const a = dockAngle + (rand() - 0.5) * 1.9;
    const r = isl.radius * (0.38 + rand() * 0.42);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = islandHeight(isl, x, z);
    if (y < 2) continue;
    const hh = house(rand, rand() > 0.8);
    hh.position.set(isl.x + x, y - 0.5, isl.z + z);
    hh.rotation.y = -a + Math.PI / 2 + (rand() - 0.5) * 0.3;
    g.add(hh);
  }
  // Rook's Nest flies the Brethren's black and red over its quay instead of a church spire
  if (haven) {
    const a = dockAngle - 0.3;
    const r = isl.radius * 0.5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = islandHeight(isl, x, z) - 0.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 30, 8), iron);
    pole.position.set(isl.x + x, y + 15, isl.z + z);
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 160;
    const c2 = cv.getContext('2d');
    c2.fillStyle = '#141110';
    c2.fillRect(0, 0, 256, 160);
    c2.fillStyle = '#9f342e';
    c2.fillRect(0, 120, 256, 40);
    c2.strokeStyle = '#e8d5aa';
    c2.lineWidth = 10;
    c2.lineCap = 'round';
    c2.beginPath();
    c2.moveTo(80, 30); c2.lineTo(176, 100); c2.moveTo(176, 30); c2.lineTo(80, 100);
    c2.stroke();
    const flagTex = new THREE.CanvasTexture(cv);
    flagTex.colorSpace = THREE.SRGBColorSpace;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(9, 5.6), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9 }));
    flag.position.set(isl.x + x + 4.6, y + 27, isl.z + z);
    g.add(pole, flag);
  } else {
    const a = dockAngle - 0.35;
    const r = isl.radius * 0.42;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = islandHeight(isl, x, z) - 0.5;
    const ch = new THREE.Group();
    const nave = new THREE.Mesh(new THREE.BoxGeometry(14, 8, 8), wallMats[0]);
    nave.position.y = 4;
    const roof = gable(14, 8, 4, roofs[0]);
    roof.position.y = 8 + 8 * 0.31;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4.4, 18, 4.4), wallMats[2]);
    tower.position.set(-8, 9, 0);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7, 4), roofs[2]);
    spire.position.set(-8, 21.5, 0);
    spire.rotation.y = Math.PI / 4;
    ch.add(nave, roof, tower, spire);
    ch.position.set(isl.x + x, y, isl.z + z);
    ch.rotation.y = -a + Math.PI / 2;
    g.add(ch);
  }
  // lighthouse on the point
  const la = dockAngle + 1.1;
  const lx = Math.cos(la) * isl.radius * 0.8, lz = Math.sin(la) * isl.radius * 0.8;
  const ly = Math.max(1, islandHeight(isl, lx, lz));
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.6, 22, 14), wallMats[0]);
  tower.position.set(isl.x + lx, ly + 11, isl.z + lz);
  for (const yy of [6, 15]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.5 + (22 - yy) * 0.05, 2.7 + (22 - yy) * 0.05, 2.2, 14), roofs[0]);
    band.position.set(isl.x + lx, ly + yy, isl.z + lz);
    g.add(band);
  }
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.5, 14), iron);
  gallery.position.set(isl.x + lx, ly + 22.2, isl.z + lz);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.6, 10), glowLamp);
  lamp.position.set(isl.x + lx, ly + 23.7, isl.z + lz);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3, 10), darkStone);
  cap.position.set(isl.x + lx, ly + 26.4, isl.z + lz);
  g.add(tower, gallery, lamp, cap);
  return shadowed(g);
}

/** Fort Cinder: curtain wall and bastions with guns, a keep, a sea gate and burning braziers. */
export function buildFort(isl, rand, facing) {
  const g = new THREE.Group();
  const fires = [];
  const cx = isl.x + Math.cos(facing) * isl.radius * 0.45;
  const cz = isl.z + Math.sin(facing) * isl.radius * 0.45;
  const base = Math.max(4, islandHeight(isl, cx - isl.x, cz - isl.z));
  const R = 30;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a0 = facing - Math.PI * 0.8 + (i / n) * Math.PI * 1.6;
    const a1 = facing - Math.PI * 0.8 + ((i + 1) / n) * Math.PI * 1.6;
    const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R;
    const x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const rot = -Math.atan2(z1 - z0, x1 - x0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 11, 4), fortStone);
    wall.position.set((x0 + x1) / 2, base + 3.5, (z0 + z1) / 2);
    wall.rotation.y = rot;
    g.add(wall);
    // a sloped plinth (talus) where the wall meets the rock
    const talus = new THREE.Mesh(new THREE.BoxGeometry(len, 3, 6.5), darkStone);
    talus.position.set((x0 + x1) / 2, base - 1.2, (z0 + z1) / 2);
    talus.rotation.y = rot;
    g.add(talus);
    const out = [Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)];
    for (let k = 0; k < 5; k++) {
      const f = (k + 0.5) / 5;
      const cren = new THREE.Mesh(new THREE.BoxGeometry(len / 9, 1.6, 4.3), fortStone);
      cren.position.set(x0 + (x1 - x0) * f, base + 9.8, z0 + (z1 - z0) * f);
      cren.rotation.y = rot;
      g.add(cren);
      if (k % 2 === 1) {
        // a gun in the embrasure between merlons
        const gx = x0 + (x1 - x0) * (f + 0.1), gz = z0 + (z1 - z0) * (f + 0.1);
        const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 3, 10), iron);
        gun.rotation.z = Math.PI / 2;
        const holder = new THREE.Group();
        holder.add(gun);
        holder.position.set(gx + out[0] * 2.2, base + 9.4, gz + out[1] * 2.2);
        holder.rotation.y = -Math.atan2(out[1], out[0]);
        g.add(holder);
      }
    }
    const bastion = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 6.4, 14, 16), fortStone);
    bastion.position.set(x0, base + 5, z0);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 1, 16), darkStone);
    ring.position.set(x0, base + 12.2, z0);
    g.add(bastion, ring);
    if (i % 2 === 0) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(6, 5, 16), roofs[2]);
      roof.position.set(x0, base + 15, z0);
      g.add(roof);
    } else {
      // an open bastion with a brazier burning on it
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.6, 1, 10), iron);
      bowl.position.set(x0, base + 13, z0);
      const coals = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 6), fire);
      coals.position.set(x0, base + 13.5, z0);
      g.add(bowl, coals);
      fires.push({ x: x0, y: base + 14, z: z0 });
    }
  }
  const keep = new THREE.Mesh(new THREE.BoxGeometry(16, 20, 16), fortStone);
  keep.position.set(cx, base + 10, cz);
  g.add(keep);
  for (const [dx, dz] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) {
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 6, 10), fortStone);
    turret.position.set(cx + dx, base + 22, cz + dz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4, 10), roofs[0]);
    cap.position.set(cx + dx, base + 27, cz + dz);
    g.add(turret, cap);
  }
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 12, 6), wood);
  flagPole.position.set(cx, base + 26, cz);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.2), new THREE.MeshStandardMaterial({ color: 0xc4512a, side: THREE.DoubleSide }));
  banner.position.set(cx + 2.5, base + 30.4, cz);
  g.add(flagPole, banner);
  // the sea gate: a tower and a mole running into the water below the walls
  const ga = facing;
  const gx = isl.x + Math.cos(ga) * isl.radius * 0.98, gz = isl.z + Math.sin(ga) * isl.radius * 0.98;
  const gate = new THREE.Mesh(new THREE.CylinderGeometry(5, 6, 18, 14), fortStone);
  gate.position.set(gx, 7, gz);
  const gcap = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 1.2, 14), darkStone);
  gcap.position.set(gx, 16.4, gz);
  const mole = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 30), darkStone);
  mole.position.set(gx + Math.cos(ga) * 14, 0.5, gz + Math.sin(ga) * 14);
  mole.rotation.y = -ga + Math.PI / 2;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 6), fire);
  bowl.position.set(gx, 17.6, gz);
  g.add(gate, gcap, mole, bowl);
  fires.push({ x: gx, y: 18, z: gz });
  g.userData.fires = fires;
  return shadowed(g);
}

/** The Drowned Steps: a sunken temple platform, colonnades with lintels and a fallen stone head. */
export function buildRuins(isl, rand) {
  const g = new THREE.Group();
  // stepped platform rising out of the shallows on the seaward side
  const pa = rand() * Math.PI * 2;
  const px = isl.x + Math.cos(pa) * isl.radius * 0.9, pz = isl.z + Math.sin(pa) * isl.radius * 0.9;
  for (let k = 0; k < 4; k++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(30 - k * 6, 2.2, 22 - k * 5), k % 2 ? stone : mossStone);
    step.position.set(px, -1 + k * 2.2, pz);
    step.rotation.y = pa;
    g.add(step);
  }
  // a colonnade on the platform, some columns fallen
  for (let i = 0; i < 6; i++) {
    const f = (i - 2.5) * 3.4;
    const x = px + Math.cos(pa + Math.PI / 2) * f, z = pz + Math.sin(pa + Math.PI / 2) * f;
    const standing = i !== 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 9, 12), i % 2 ? stone : mossStone);
    if (standing) col.position.set(x, 7.8 + 4.5, z);
    else {
      col.position.set(x + 4, 7.3, z + 2);
      col.rotation.set(Math.PI / 2, 0, pa);
    }
    g.add(col);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 10.5), stone);
  lintel.position.set(px + Math.cos(pa + Math.PI / 2) * 5.1, 17.4, pz + Math.sin(pa + Math.PI / 2) * 5.1);
  lintel.rotation.y = -pa;
  g.add(lintel);
  // scattered columns and arches standing in the water round the isle
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.3;
    if (Math.abs(Math.atan2(Math.sin(a - pa), Math.cos(a - pa))) < 0.5) continue;
    const r = isl.radius * (0.8 + rand() * 0.55);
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
  // a colossal fallen head, face up in the surf
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(5, 18, 14), mossStone);
  skull.scale.set(1, 1.25, 1);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(7, 1.4, 2), stone);
  brow.position.set(0, 1.6, 4.4);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3, 4), stone);
  nose.position.set(0, 0, 5.3);
  nose.rotation.x = Math.PI / 2;
  const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.1, 2.2, 16, 1, true), stone);
  crownBand.position.y = 4.8;
  crownBand.material = stone;
  head.add(skull, brow, nose, crownBand);
  const ha = pa + 1.7;
  head.position.set(isl.x + Math.cos(ha) * isl.radius * 1.05, 0.5, isl.z + Math.sin(ha) * isl.radius * 1.05);
  head.rotation.set(-1.15, ha, 0.3);
  g.add(head);
  return shadowed(g);
}

/** The landmark of the Reach: a colossal stone crown, tilted and half swallowed by the sea. */
export function buildCrownMonument(x, z) {
  const g = new THREE.Group();
  const ringMat = mossStone.clone();
  ringMat.side = THREE.DoubleSide;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 10, 32, 1, true), ringMat);
  g.add(ring);
  const band = new THREE.Mesh(new THREE.TorusGeometry(16.6, 1.1, 8, 40), stone);
  band.rotation.x = Math.PI / 2;
  band.position.y = 4.5;
  g.add(band);
  const jewelMat = new THREE.MeshStandardMaterial({ color: 0x0f3b36, emissive: 0x1fb898, emissiveIntensity: 1.3 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(2.8, 13, 4), mossStone);
    spike.position.set(Math.cos(a) * 16, 11, Math.sin(a) * 16);
    g.add(spike);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 8), stone);
    orb.position.set(Math.cos(a) * 16, 18.2, Math.sin(a) * 16);
    g.add(orb);
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(1.6), jewelMat);
    jewel.position.set(Math.cos(a) * 17.2, 1.5, Math.sin(a) * 17.2);
    g.add(jewel);
  }
  g.position.set(x, -1, z);
  g.rotation.set(0.26, 0.4, -0.16);
  g.scale.setScalar(1.45);
  return shadowed(g);
}
