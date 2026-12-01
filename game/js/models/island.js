// Island terrain and its planting: a radial heightfield painted by height and slope
// (wet sand, beach, grass, scrub, bare rock), instanced palms and boulders.

import * as THREE from 'three';

function hash(x, y, s) {
  const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, s) {
  let a = 0.5, t = 0;
  for (let i = 0; i < 4; i++) {
    t += a * vnoise(x, y, s + i * 13);
    x *= 2.1;
    y *= 2.1;
    a *= 0.5;
  }
  return t;
}

const STYLES = {
  tropic: { peak: 0.42, sharp: 1.6, grass: 0x4f8a3a, scrub: 0x2f5f2c, rock: 0x7b6a55, sand: 0xe3cf98 },
  volcanic: { peak: 0.75, sharp: 2.4, grass: 0x55603a, scrub: 0x3a3a2c, rock: 0x3a302c, sand: 0x9b8a72 },
  reef: { peak: 0.12, sharp: 1.0, grass: 0x6f9a4a, scrub: 0x4d7a3a, rock: 0x8a7d66, sand: 0xeadaa6 },
  ruin: { peak: 0.3, sharp: 1.4, grass: 0x4c6a52, scrub: 0x34503f, rock: 0x6a7068, sand: 0xb9b294 },
};

/** Terrain height at local (x, z) for an island; exported so props can sit on the ground. */
export function islandHeight(isl, x, z) {
  const st = STYLES[isl.style];
  const r = Math.hypot(x, z);
  const ang = Math.atan2(z, x);
  const wobble = 1 + (fbm(Math.cos(ang) * 1.7 + isl.seed, Math.sin(ang) * 1.7, isl.seed) - 0.5) * 0.45;
  const R = isl.radius * wobble;
  const k = r / R;
  const dome = Math.max(0, 1 - Math.pow(k, st.sharp));
  const detail = fbm(x * 0.03 + isl.seed, z * 0.03, isl.seed + 3);
  let h = dome * isl.radius * st.peak * (0.7 + detail * 0.7);
  h += 2.2 - 6 * Math.max(0, k - 0.85); // beach shelf falling under the sea
  if (k > 1.2) h -= (k - 1.2) * 14;
  return h;
}

export function buildIslandMesh(isl) {
  const st = STYLES[isl.style];
  const rings = 46;
  const segs = 96;
  const Rmax = isl.radius * 1.45;
  const pos = [];
  const col = [];
  const idx = [];
  const cSand = new THREE.Color(st.sand), cWet = new THREE.Color(st.sand).multiplyScalar(0.62);
  const cGrass = new THREE.Color(st.grass), cScrub = new THREE.Color(st.scrub), cRock = new THREE.Color(st.rock);
  const tmp = new THREE.Color();
  pos.push(0, islandHeight(isl, 0, 0), 0);
  col.push(cRock.r, cRock.g, cRock.b);
  for (let i = 1; i <= rings; i++) {
    const r = Rmax * Math.pow(i / rings, 1.15);
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = islandHeight(isl, x, z);
      pos.push(x, y, z);
      // slope from neighbours
      const e = 1.5;
      const sl = Math.hypot(islandHeight(isl, x + e, z) - y, islandHeight(isl, x, z + e) - y) / e;
      const n = fbm(x * 0.08, z * 0.08, isl.seed + 9);
      if (y < 0.6) tmp.copy(cWet).lerp(cSand, THREE.MathUtils.smoothstep(y, -1.5, 0.6));
      else if (y < 2.6 + n * 1.5) tmp.copy(cSand);
      else tmp.copy(cGrass).lerp(cScrub, n);
      tmp.lerp(cRock, THREE.MathUtils.smoothstep(sl, 0.55, 1.1));
      if (y > isl.radius * st.peak * 0.75) tmp.lerp(cRock, 0.6);
      tmp.multiplyScalar(0.88 + n * 0.24);
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + ((j + 1) % segs), 1 + j);
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = 1 + (i - 1) * segs + j;
      const b = 1 + (i - 1) * segs + ((j + 1) % segs);
      const c = a + segs;
      const d = b + segs;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: false }));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.position.set(isl.x, 0, isl.z);
  return mesh;
}

/** Concatenate non-indexed geometries that share position/normal/color attributes. */
export function mergeGeometries(list) {
  const out = { position: [], normal: [], color: [] };
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    for (const k of Object.keys(out)) out[k].push(...g.attributes[k].array);
  }
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(out)) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], 3));
  return g;
}

function painted(g, hex) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** One palm: a bowed, ringed trunk and a crown of drooping fronds. */
export function palmGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.22, 0.38, 9, 7, 12);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 4.5;
    const ring = 1 + 0.08 * Math.sin(y * 6);
    p.setX(i, p.getX(i) * ring + Math.pow(y / 9, 2) * 1.8);
    p.setZ(i, p.getZ(i) * ring);
    p.setY(i, y);
  }
  trunk.computeVertexNormals();
  parts.push(painted(trunk, 0x6b5238));
  for (let k = 0; k < 12; k++) {
    const len = 5.4 + (k % 3) * 0.6;
    const frond = new THREE.PlaneGeometry(1.8, len, 2, 7);
    frond.translate(0, len / 2, 0);
    const fp = frond.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const y = fp.getY(i);
      const x = fp.getX(i);
      // droop along the rib and fold along the midrib so the leaf has a crease that catches light
      fp.setZ(i, -Math.pow(y / len, 2) * 2.8 - Math.abs(x) * 0.35);
      fp.setX(i, x * Math.sin((y / len) * Math.PI) * 1.25);
    }
    frond.rotateX(-Math.PI / 2 + 0.35 + (k % 2) * 0.35);
    frond.rotateY((k / 12) * Math.PI * 2 + k * 0.3);
    frond.translate(1.8, 9, 0);
    frond.computeVertexNormals();
    parts.push(painted(frond, [0x3e7d34, 0x4f9140, 0x5c9a3a][k % 3]));
  }
  const nut = new THREE.IcosahedronGeometry(0.45, 0);
  nut.translate(1.8, 8.6, 0);
  parts.push(painted(nut, 0x4a3a22));
  return mergeGeometries(parts);
}

/** A shrub: three lumpy lobes, painted per instance. */
export function bushGeometry() {
  const parts = [];
  for (const [x, y, z, r] of [[0, 0.9, 0, 1.3], [1.0, 0.7, 0.3, 0.95], [-0.8, 0.6, -0.4, 1.0]]) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = 0.8 + fbm(p.getX(i) * 2 + x, p.getY(i) * 2, 5 + z) * 0.4;
      p.setXYZ(i, p.getX(i) * n + x, p.getY(i) * n * 0.8 + y, p.getZ(i) * n + z);
    }
    parts.push(painted(g, 0xffffff));
  }
  const g = mergeGeometries(parts.map((p) => (p.computeVertexNormals(), p)));
  return g;
}

export function rockGeometry(seed = 1) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.75 + fbm(x * 1.6 + seed, y * 1.6 + z, seed) * 0.55;
    p.setXYZ(i, x * n, y * n * 0.8, z * n);
  }
  g.computeVertexNormals();
  return painted(g, 0xffffff);
}

/** Scatter palms and boulders on an island, avoiding the beach line and steep rock. */
export function plantIsland(isl, palmsMesh, rocksMesh, rand, counts, bushMesh) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const pv = new THREE.Vector3();
  let palms = 0;
  for (let tries = 0; tries < counts.palms * 8 && palms < counts.palms; tries++) {
    const a = rand() * Math.PI * 2;
    const r = isl.radius * (0.35 + rand() * 0.6);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = islandHeight(isl, x, z);
    if (y < 1.4 || y > isl.radius * 0.25) continue;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2);
    s.setScalar(0.75 + rand() * 0.55);
    pv.set(isl.x + x, y - 0.3, isl.z + z);
    palmsMesh.setMatrixAt(palmsMesh.count++, m.compose(pv, q, s));
    palms++;
  }
  const greens = [0x2f6a2a, 0x3f7f30, 0x4c8a36, 0x2a5a30, 0x5b8f3a];
  for (let i = 0, tries = 0; bushMesh && i < (counts.bushes ?? 0) && tries < counts.bushes * 6; tries++) {
    const a = rand() * Math.PI * 2;
    const r = isl.radius * (0.15 + rand() * 0.85);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = islandHeight(isl, x, z);
    if (y < 2.2 || y > isl.radius * 0.33) continue;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2);
    s.setScalar(0.9 + rand() * 1.6);
    pv.set(isl.x + x, y - 0.4, isl.z + z);
    bushMesh.setColorAt(bushMesh.count, new THREE.Color(greens[Math.floor(rand() * greens.length)]).multiplyScalar(0.85 + rand() * 0.3));
    bushMesh.setMatrixAt(bushMesh.count++, m.compose(pv, q, s));
    i++;
  }
  for (let i = 0; i < counts.rocks; i++) {
    const a = rand() * Math.PI * 2;
    const r = isl.radius * (0.85 + rand() * 0.5);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = Math.max(islandHeight(isl, x, z), -1.5);
    q.setFromEuler(new THREE.Euler(rand(), rand() * 6, rand()));
    s.set(1.5 + rand() * 4, 1.2 + rand() * 3, 1.5 + rand() * 4);
    pv.set(isl.x + x, y, isl.z + z);
    rocksMesh.setColorAt(rocksMesh.count, new THREE.Color(isl.rockColor ?? 0x6f6252).multiplyScalar(0.8 + rand() * 0.4));
    rocksMesh.setMatrixAt(rocksMesh.count++, m.compose(pv, q, s));
  }
}
