// Procedural ships. The hull is lofted from cross-sections (a keel-to-gunwale curve at each
// station from stern to bow), planked by a painted texture, then fitted out with gunports,
// cannon, masts, yards, billowing sails, rigging, a stern gallery and the house flag.
// Local frame: +z is the bow, +x is port, y = 0 is the waterline.

import * as THREE from 'three';
import { LIVERIES, hullTexture, deckTexture, sailTexture, flagTexture, sternTexture, sternEmissive, puffTexture } from './textures.js';

const CLASSES = {
  brig: { masts: [[0.68, 19], [0.4, 21.5]], tiers: 3, freeboard: 3.1, castle: 1.7, draft: 2.4 },
  merchant: { masts: [[0.66, 17], [0.38, 18.5]], tiers: 2, freeboard: 2.8, castle: 1.4, draft: 2.6, fat: 1.12 },
  frigate: { masts: [[0.72, 22], [0.48, 25.5], [0.22, 19]], tiers: 3, freeboard: 3.5, castle: 1.9, draft: 2.8 },
  cutter: { masts: [[0.56, 19]], tiers: 1, gaffMain: true, freeboard: 1.8, castle: 0.6, draft: 2.0 },
  galleon: { masts: [[0.72, 25], [0.48, 30], [0.22, 22]], tiers: 3, freeboard: 3.6, castle: 5.2, draft: 3.0, fat: 1.1 },
};

const EMBLEM = { player: 'blacktide', navy: 'ember', merchant: 'wren', ghost: 'ghost', pirate: 'blades' };

/** Half-beam, deck height and keel depth at station t (0 stern .. 1 bow). */
function stationShape(t, L, B, cls) {
  let hb;
  if (t < 0.42) hb = 0.78 + 0.22 * Math.sin((t / 0.42) * Math.PI * 0.5);
  else {
    const u = (t - 0.42) / 0.58;
    hb = Math.pow(Math.max(0, 1 - Math.pow(u, 2.1)), 0.72);
  }
  hb *= (B / 2) * (cls.fat ?? 1);
  let top = cls.freeboard;
  if (t < 0.3) top += cls.castle * Math.pow(1 - t / 0.3, 1.6);
  if (t > 0.72) top += 1.0 * Math.pow((t - 0.72) / 0.28, 2);
  let bottom = -cls.draft;
  if (t > 0.42) {
    const u = (t - 0.42) / 0.58;
    bottom = -cls.draft * (1 - Math.pow(u, 2.6)) - 0.1 * Math.pow(u, 2.6);
  } else if (t < 0.1) bottom = -cls.draft * (0.82 + 0.18 * (t / 0.1));
  return { hb, top, bottom, z: -L / 2 + t * L };
}

/** A point on the hull skin: s runs keel (0) to gunwale (1). */
function skin(st, s) {
  const tumble = 1 - 0.07 * Math.max(0, (s - 0.78) / 0.22) ** 2;
  const x = st.hb * Math.pow(Math.sin((s * Math.PI) / 2), 0.62) * tumble;
  const y = st.bottom + (st.top - st.bottom) * Math.pow(s, 1.05);
  return [x, y, st.z];
}

function loftHull(L, B, cls, livery) {
  const NS = 34;
  const NJ = 12;
  const stations = [];
  for (let i = 0; i <= NS; i++) stations.push(stationShape(i / NS, L, B, cls));
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const below = new THREE.Color(livery.below);
  for (const sideSign of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= NS; i++) {
      for (let j = 0; j <= NJ; j++) {
        const s = j / NJ;
        const [x, y, z] = skin(stations[i], s);
        pos.push(x * sideSign, y, z);
        uv.push(z / 9, s);
        const k = THREE.MathUtils.smoothstep(y, -0.2, 0.35);
        col.push(below.r + (1 - below.r) * k, below.g + (1 - below.g) * k, below.b + (1 - below.b) * k);
      }
    }
    for (let i = 0; i < NS; i++) {
      for (let j = 0; j < NJ; j++) {
        const a = base + i * (NJ + 1) + j;
        const b = a + NJ + 1;
        if (sideSign > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
        else idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geometry: g, stations };
}

function deckGeometry(stations) {
  const pos = [];
  const uv = [];
  const idx = [];
  stations.forEach((st, i) => {
    const [x, y] = skin(st, 0.9);
    const yd = st.top - 0.9;
    pos.push(x * 0.94, yd, st.z, -x * 0.94, yd, st.z);
    uv.push(x / 3, st.z / 6, -x / 3, st.z / 6);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function transomGeometry(st) {
  const pts = [];
  for (let j = 0; j <= 12; j++) pts.push(skin(st, j / 12));
  const pos = [0, (st.top + st.bottom) / 2, st.z];
  for (const [x, y] of pts) pos.push(x, y, st.z);
  for (let j = pts.length - 1; j >= 0; j--) pos.push(-pts[j][0], pts[j][1], st.z);
  const idx = [];
  const n = pos.length / 3 - 1;
  for (let k = 1; k < n; k++) idx.push(0, k + 1, k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function railTube(stations, side, y0, radius, mat) {
  const pts = stations.map((st) => {
    const [x, y, z] = skin(st, 1);
    return new THREE.Vector3(x * side, y + y0, z);
  });
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, radius, 5), mat);
}

function sailGeometry(w, h, flare = 0.12) {
  const g = new THREE.PlaneGeometry(w, h, 12, 10);
  g.translate(0, -h / 2, 0); // hang from the yard
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = -p.getY(i) / h; // 0 at the yard, 1 at the foot
    p.setX(i, p.getX(i) * (1 + flare * v));
  }
  g.userData.base = Float32Array.from(p.array);
  g.userData.w = w * (1 + flare);
  g.userData.h = h;
  return g;
}

export function buildShip(spec) {
  const cls = CLASSES[spec.cls] ?? CLASSES.brig;
  const livery = LIVERIES[spec.kind === 'player' ? 'player' : spec.kind];
  const L = spec.length;
  const B = spec.beam;
  const ghost = spec.kind === 'ghost';
  const root = new THREE.Group();
  const body = new THREE.Group(); // pitches and rolls on the swell
  root.add(body);

  const hullMat = new THREE.MeshStandardMaterial({ map: hullTexture(livery, L * 7), vertexColors: true, roughness: 0.78, metalness: 0.02, side: THREE.DoubleSide });
  const woodDark = new THREE.MeshStandardMaterial({ color: ghost ? 0x2c3533 : 0x2a1c12, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: livery.trim, roughness: 0.4, metalness: 0.55 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.42, metalness: 0.7 });
  const deckMat = new THREE.MeshStandardMaterial({ map: deckTexture(L), color: ghost ? 0x6a7570 : 0xffffff, roughness: 0.9 });
  const ropeMat = new THREE.LineBasicMaterial({ color: ghost ? 0x6f9f96 : 0x24180f, transparent: true, opacity: 0.85 });

  const { geometry, stations } = loftHull(L, B, cls, livery);
  const hull = new THREE.Mesh(geometry, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  body.add(hull);
  const deck = new THREE.Mesh(deckGeometry(stations), deckMat);
  deck.receiveShadow = true;
  body.add(deck);
  body.add(new THREE.Mesh(transomGeometry(stations[0]), woodDark));
  body.add(railTube(stations, 1, 0.05, 0.13, woodDark), railTube(stations, -1, 0.05, 0.13, woodDark));
  body.add(railTube(stations, 1, -0.42, 0.07, trimMat), railTube(stations, -1, -0.42, 0.07, trimMat));

  // Stern gallery: lit windows under the taffrail.
  const st0 = stations[0];
  const galW = st0.hb * 1.7;
  const gallery = new THREE.Mesh(
    new THREE.PlaneGeometry(galW, Math.min(2.4, st0.top * 0.62)),
    new THREE.MeshStandardMaterial({ map: sternTexture(livery), emissiveMap: sternEmissive(ghost ? '#7ff0d6' : '#ffcf7a'), emissive: 0xffffff, emissiveIntensity: ghost ? 1.6 : 1.1, roughness: 0.6 }),
  );
  gallery.position.set(0, st0.top - 1.45, st0.z - 0.05);
  gallery.rotation.y = Math.PI;
  body.add(gallery);
  // Stern lantern.
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshStandardMaterial({ color: 0x221a10, emissive: ghost ? 0x58ffd8 : 0xffb347, emissiveIntensity: 2.2 }));
  lantern.position.set(0, st0.top + 1.1, st0.z - 0.25);
  body.add(lantern);
  // Quarterdeck and forecastle bulkheads.
  const qd = new THREE.Mesh(new THREE.BoxGeometry(st0.hb * 1.75, 0.9, 0.25), woodDark);
  qd.position.set(0, stationShape(0.27, L, B, cls).top - 0.5, -L / 2 + 0.27 * L);
  body.add(qd);

  // Gunports and cannon, both sides. gunLocal holds muzzle positions for smoke and flashes.
  const gunLocal = { port: [], starboard: [] };
  const lidMat = new THREE.MeshStandardMaterial({ color: livery.stripe, roughness: 0.6 });
  const portHole = new THREE.MeshStandardMaterial({ color: 0x0b0705, roughness: 1 });
  const guns = spec.guns;
  for (const [side, sign] of [['port', 1], ['starboard', -1]]) {
    for (let i = 0; i < guns; i++) {
      const t = 0.24 + (guns === 1 ? 0.25 : (i / (guns - 1)) * 0.48);
      const st = stationShape(t, L, B, cls);
      const s = Math.min(0.86, 1 - 0.85 / (st.top - st.bottom));
      const [x, y, z] = skin(st, s);
      const st2 = stationShape(t + 0.01, L, B, cls);
      const [x2] = skin(st2, s);
      const yaw = Math.atan2((x2 - x) * sign, st2.z - st.z);
      const holder = new THREE.Group();
      holder.position.set(x * sign, y, z);
      holder.rotation.y = yaw;
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.7), portHole);
      hole.position.x = 0.02 * sign;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.66, 0.74), lidMat);
      lid.position.set(0.28 * sign, 0.55, 0);
      lid.rotation.z = -1.1 * sign;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 1.7, 10), ironMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.x = 0.35 * sign;
      barrel.castShadow = true;
      holder.add(hole, lid, barrel);
      body.add(holder);
      gunLocal[side].push({ pos: new THREE.Vector3(x * sign + 1.3 * sign, y, z), barrel, rest: 0.35 * sign, sign });
    }
  }

  // Masts, yards and sails.
  const sails = [];
  const yards = [];
  const sailMat = new THREE.MeshStandardMaterial({
    map: sailTexture(livery, spec.flag ?? EMBLEM[spec.kind] ?? null, ghost, L * 3),
    side: THREE.DoubleSide,
    roughness: 0.92,
    transparent: ghost,
    alphaTest: ghost ? 0.4 : 0,
    emissive: ghost ? 0x3fd8b8 : new THREE.Color(livery.sail),
    emissiveIntensity: ghost ? 0.62 : spec.kind === 'player' ? 0.16 : 0.2,
  });
  if (ghost) sailMat.emissiveMap = sailMat.map;
  const plainSailMat = sailMat.clone();
  plainSailMat.map = sailTexture(livery, null, ghost, L * 5);
  if (ghost) plainSailMat.emissiveMap = plainSailMat.map;
  if (!ghost) {
    // canvas glows a little with the light coming through it
    sailMat.emissive.set(0xffffff);
    plainSailMat.emissive.set(0xffffff);
    sailMat.emissiveMap = sailMat.map;
    plainSailMat.emissiveMap = plainSailMat.map;
  }
  // Canvas lets the sun through: the side of a sail turned from the sun glows with the light
  // passing through it, so black sails keep their seams in shadow and backlit sails burn at sunset.
  for (const m of [sailMat, plainSailMat]) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float through = max(0.0, -dot(normal, directionalLights[0].direction));
          reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * through * ${spec.kind === 'player' ? '0.2' : '0.14'};
        #endif`,
      );
    };
    m.customProgramCacheKey = () => `sail-${spec.kind === 'player'}`;
  }
  const mastTops = [];
  cls.masts.forEach(([t, h], mi) => {
    const st = stationShape(t, L, B, cls);
    const baseY = st.top - 0.9;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.36, h, 10), woodDark);
    mast.position.set(0, baseY + h / 2, st.z);
    mast.castShadow = true;
    body.add(mast);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.1, 0.3, 12), woodDark);
    top.position.set(0, baseY + h * 0.47, st.z);
    body.add(top);
    mastTops.push(new THREE.Vector3(0, baseY + h, st.z));
    if (cls.gaffMain) return;
    const tiers = [
      { w: B * 2.15, h: h * 0.3, y: h * 0.44, lvl: 2 },
      { w: B * 1.75, h: h * 0.25, y: h * 0.71, lvl: 1 },
      { w: B * 1.25, h: h * 0.17, y: h * 0.92, lvl: 3 },
    ].slice(0, cls.tiers);
    for (const [k, tier] of tiers.entries()) {
      const pivot = new THREE.Group();
      pivot.position.set(0, baseY + tier.y, st.z + 0.45);
      const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, tier.w * 1.12, 6), woodDark);
      yard.rotation.z = Math.PI / 2;
      yard.castShadow = true;
      pivot.add(yard);
      const emblemSail = k === 0 && mi === cls.masts.length - (cls.masts.length > 2 ? 2 : 1);
      const sail = new THREE.Mesh(sailGeometry(tier.w, tier.h), emblemSail ? sailMat : plainSailMat);
      sail.castShadow = true;
      sail.position.z = 0.25;
      pivot.add(sail);
      body.add(pivot);
      yards.push(pivot);
      sails.push({ mesh: sail, level: tier.lvl, square: true, furl: 1 });
    }
  });

  // Bowsprit and jib.
  const bowSt = stations[stations.length - 1];
  const bowY = bowSt.top - 0.2;
  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.26, L * 0.38, 8), woodDark);
  bowsprit.rotation.x = Math.PI / 2 - 0.28;
  bowsprit.position.set(0, bowY + Math.sin(0.28) * L * 0.17, bowSt.z + L * 0.17);
  body.add(bowsprit);
  const sprTip = new THREE.Vector3(0, bowY + Math.sin(0.28) * L * 0.36, bowSt.z + L * 0.35);
  const fore = mastTops[0];
  const foreY = fore.y - (cls.gaffMain ? 2 : 6);
  const jibGeo = new THREE.BufferGeometry();
  jibGeo.setAttribute('position', new THREE.Float32BufferAttribute([sprTip.x, sprTip.y, sprTip.z, 0, foreY, fore.z + 0.4, 0, bowY + 1.2, bowSt.z - 0.8], 3));
  jibGeo.setAttribute('uv', new THREE.Float32BufferAttribute([1, 0, 0.5, 1, 0, 0], 2));
  jibGeo.computeVertexNormals();
  const jib = new THREE.Mesh(jibGeo, plainSailMat);
  jib.castShadow = true;
  body.add(jib);
  sails.push({ mesh: jib, level: 1, square: false, furl: 1, jib: true });

  // Fore-and-aft sail on the aftmost mast (the cutter's mainsail, the others' spanker).
  const aft = mastTops[mastTops.length - 1];
  const aftT = cls.masts[cls.masts.length - 1][0];
  const aftBase = stationShape(aftT, L, B, cls).top - 0.9;
  const boomLen = cls.gaffMain ? L * 0.55 : L * 0.3;
  const luff = cls.gaffMain ? (aft.y - aftBase) * 0.78 : (aft.y - aftBase) * 0.45;
  const spankerPivot = new THREE.Group();
  spankerPivot.position.set(0, aftBase + 2.2, aft.z - 0.3);
  const spGeo = new THREE.BufferGeometry();
  const gaffDrop = cls.gaffMain ? 2.2 : 1.2;
  spGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, luff, 0, 0, luff - gaffDrop, -boomLen * 0.82, 0, 0, -boomLen, 0, 0, 0, 0, luff - gaffDrop, -boomLen * 0.82], 3));
  spGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0.9, 1, 0, 0, 0, 1, 0.9], 2));
  spGeo.computeVertexNormals();
  const spanker = new THREE.Mesh(spGeo, cls.gaffMain ? sailMat : plainSailMat);
  spanker.castShadow = true;
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, boomLen, 6), woodDark);
  boom.rotation.x = Math.PI / 2;
  boom.position.z = -boomLen / 2;
  spankerPivot.add(spanker, boom);
  body.add(spankerPivot);
  sails.push({ mesh: spanker, level: 1, square: false, furl: 1, pivot: spankerPivot });

  // Rigging: shrouds to the chainwales, stays fore and aft.
  const rope = [];
  mastTops.forEach((top, mi) => {
    const t = cls.masts[mi][0];
    for (const sign of [1, -1]) {
      for (let k = -2; k <= 2; k++) {
        const st = stationShape(Math.min(0.97, Math.max(0.03, t + k * 0.018)), L, B, cls);
        const [x, y, z] = skin(st, 1);
        rope.push(0, top.y * 0.72 + 0.4, top.z, x * sign * 1.05, y, z);
      }
      const st = stationShape(Math.max(0.02, t - 0.12), L, B, cls);
      const [x, y, z] = skin(st, 1);
      rope.push(0, top.y, top.z, x * sign, y, z); // backstays
    }
    const next = mi === 0 ? sprTip : mastTops[mi - 1];
    rope.push(top.x, top.y - 0.3, top.z, next.x, mi === 0 ? next.y : next.y * 0.6, next.z);
  });
  rope.push(aft.x, aft.y, aft.z, 0, st0.top + 0.5, st0.z + 0.6);
  const rigging = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(rope, 3)), ropeMat);
  body.add(rigging);

  // House flag at the main truck.
  const mainTop = mastTops.length > 1 ? mastTops[1] : mastTops[0];
  const flagGeo = new THREE.PlaneGeometry(3.6, 2.2, 12, 6);
  flagGeo.translate(-1.8, 0, 0);
  flagGeo.userData.base = Float32Array.from(flagGeo.attributes.position.array);
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: flagTexture(livery, spec.kind === 'merchant' ? 'stripes' : spec.flag ?? EMBLEM[spec.kind]), side: THREE.DoubleSide, roughness: 0.9 }));
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, mainTop.y + 0.9, mainTop.z);
  flagPivot.add(flag);
  body.add(flagPivot);

  if (ghost) {
    const broken = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 9, 8), woodDark);
    const mz = mastTops[mastTops.length - 1];
    broken.position.set(1.8, mz.y - 1.5, mz.z - 3);
    broken.rotation.set(0.5, 0, 0.9);
    body.add(broken);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x0d2a26, emissive: 0x58ffd8, emissiveIntensity: 2.4 });
    for (const t of [0.12, 0.3, 0.55, 0.8]) {
      for (const sign of [1, -1]) {
        const [x, y, z] = skin(stationShape(t, L, B, cls), 1);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), lampMat);
        lamp.position.set(x * sign, y + 0.6, z);
        body.add(lamp);
      }
    }
  }

  const halos = [];
  if (ghost && spec.cls === 'galleon') {
    // The Drowned Crown: weed hanging from her wales, corpse-lights at every truck, a green
    // glow in her waist and a crown of lanterns over the towering stern.
    const weed = [];
    for (let i = 0; i < 70; i++) {
      const t = 0.05 + (i / 70) * 0.85;
      const sign = i % 2 ? 1 : -1;
      const [x, y, z] = skin(stationShape(t, L, B, cls), 0.97);
      const len = 1.5 + ((i * 37) % 11) * 0.35;
      weed.push(x * sign * 1.01, y, z, x * sign * 1.04, y - len, z + 0.2);
    }
    body.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(weed, 3)), new THREE.LineBasicMaterial({ color: 0x3f6b4a })));
    const halo = new THREE.SpriteMaterial({ map: puffTexture(), color: 0x6fffe0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 });
    for (const top of mastTops) {
      const sp = new THREE.Sprite(halo);
      sp.position.copy(top).add(new THREE.Vector3(0, 0.6, 0));
      sp.scale.setScalar(5);
      body.add(sp);
      halos.push(sp);
    }
    for (const dx of [-2.2, 0, 2.2]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshStandardMaterial({ color: 0x0d2a26, emissive: 0x58ffd8, emissiveIntensity: 3 }));
      lamp.position.set(dx, st0.top + 1.6, st0.z + 0.3);
      body.add(lamp);
      const sp = new THREE.Sprite(halo);
      sp.position.copy(lamp.position);
      sp.scale.setScalar(3.2);
      body.add(sp);
      halos.push(sp);
    }
    const glow = new THREE.PointLight(0x3fffd0, 140, 70, 1.6);
    glow.position.set(0, cls.freeboard + 4, 0);
    body.add(glow);
    body.scale.setScalar(1.12);
  }

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.castShadow || false;
  });

  return {
    root,
    body,
    sails,
    yards,
    spankerPivot,
    flag,
    flagPivot,
    gunLocal,
    lantern,
    deckY: stations[Math.floor(stations.length / 2)].top - 0.9,
    mastTops,
    sailMats: [sailMat, plainSailMat],
    halos,
  };
}

/** Billow, brace and furl the canvas for this frame. */
export function animateRig(rig, ship, windRel, t) {
  const fill = Math.max(0.15, Math.cos(windRel * 0.5)) * (0.4 + 0.6 * ship.sailHealth);
  for (const s of rig.sails) {
    const want = ship.alive && !ship.struck && ship.sail >= s.level ? 1 : 0.06;
    s.furl += (want - s.furl) * 0.05;
    if (s.square) {
      const g = s.mesh.geometry;
      const base = g.userData.base;
      const p = g.attributes.position;
      const { w, h } = g.userData;
      for (let i = 0; i < p.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const u = bx / w + 0.5;
        const v = -by / h;
        const belly = Math.sin(Math.PI * Math.min(1, Math.max(0, u))) * (0.35 + 0.65 * Math.sin(Math.PI * (0.12 + 0.8 * v)));
        // luffing when the wind is poor, and always a slow ripple running down the cloth
        const flutter = Math.sin(t * 7 + u * 9 + v * 5) * 0.05 * (1 - fill) + Math.sin(t * 2.4 - v * 5.5 + u * 1.7) * 0.012 * h * fill;
        p.setY(i, by * s.furl);
        p.setZ(i, (belly * fill * h * 0.22 + flutter) * s.furl);
      }
      p.needsUpdate = true;
      g.computeVertexNormals(); // the belly catches the light
    } else {
      s.mesh.scale.set(1, Math.max(0.05, s.furl), 1);
    }
  }
  // Brace the yards and sheet the spanker to the wind.
  const brace = Math.max(-0.6, Math.min(0.6, -Math.sin(windRel) * 0.6));
  for (const y of rig.yards) y.rotation.y += (brace - y.rotation.y) * 0.04;
  rig.spankerPivot.rotation.y += (Math.max(-0.7, Math.min(0.7, -Math.sin(windRel) * 0.9)) - rig.spankerPivot.rotation.y) * 0.04;
  // Flag streams downwind.
  const fg = rig.flag.geometry;
  const fb = fg.userData.base;
  const fp = fg.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fb[i * 3];
    const a = -x / 3.6;
    fp.setZ(i, Math.sin(t * 6 + x * 1.8) * 0.35 * a);
  }
  fp.needsUpdate = true;
  rig.flagPivot.rotation.y = windRel + Math.PI / 2;
  for (const [i, h] of (rig.halos ?? []).entries()) h.material.opacity = 0.6 + 0.3 * Math.sin(t * 3 + i * 1.7);
}
