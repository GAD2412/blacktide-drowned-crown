// Effects: pooled particles for powder smoke, muzzle flashes, spray, splinters, fire and wakes,
// plus the cannonballs in flight. Lifetimes and counts are capped so a broadside reads as
// weight and smoke, never as a curtain that hides the next decision.

import * as THREE from 'three';
import { puffTexture } from './models/textures.js';
import { waveHeight } from './waves.js';

class Particles {
  constructor(max, blending) {
    this.max = max;
    this.n = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.a0 = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: puffTexture() }, uScale: { value: innerHeight * 0.9 }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float size; attribute float alpha; attribute vec3 color;
        varying vec3 vColor; varying float vAlpha; varying float vDepth;
        uniform float uScale;
        void main() {
          vColor = color; vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDepth = -mv.z;
          gl_PointSize = size * uScale / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform vec3 fogColor; uniform float fogDensity;
        varying vec3 vColor; varying float vAlpha; varying float vDepth;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          float fog = 1.0 - exp(-fogDensity * fogDensity * vDepth * vDepth);
          gl_FragColor = vec4(mix(vColor, fogColor, fog), t.a * vAlpha);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
  }
  spawn(x, y, z, vx, vy, vz, life, size, grow, color, alpha, grav = 0, drag = 0.5) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([color.r, color.g, color.b], i * 3);
    this.life[i] = 0;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.grow[i] = grow;
    this.a0[i] = alpha;
    this.alpha[i] = alpha;
    this.grav[i] = grav;
    this.drag[i] = drag;
  }
  update(dt, wind, fog) {
    let i = 0;
    while (i < this.n) {
      this.life[i] += dt;
      if (this.life[i] >= this.maxLife[i]) {
        const last = --this.n;
        if (i !== last) this.copy(last, i);
        continue;
      }
      const k = this.life[i] / this.maxLife[i];
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] = this.vel[i * 3] * d + wind[0] * dt * this.drag[i];
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt;
      this.vel[i * 3 + 2] = this.vel[i * 3 + 2] * d + wind[1] * dt * this.drag[i];
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = this.a0[i] * Math.min(1, k * 12) * (1 - k) * (1 - k * 0.3);
      i++;
    }
    const g = this.points.geometry;
    for (const a of ['position', 'color', 'size', 'alpha']) g.attributes[a].needsUpdate = true;
    g.setDrawRange(0, this.n);
    this.points.material.uniforms.fogColor.value.copy(fog.color);
    this.points.material.uniforms.fogDensity.value = fog.density;
  }
  copy(from, to) {
    for (const arr of [this.pos, this.vel, this.col]) arr.copyWithin(to * 3, from * 3, from * 3 + 3);
    for (const arr of [this.size, this.alpha, this.life, this.maxLife, this.grow, this.grav, this.drag, this.a0]) arr[to] = arr[from];
  }
}

const C = {
  smoke: new THREE.Color(0.82, 0.8, 0.76),
  darkSmoke: new THREE.Color(0.22, 0.2, 0.19),
  flash: new THREE.Color(1.0, 0.62, 0.22),
  spray: new THREE.Color(0.92, 0.97, 0.98),
  foam: new THREE.Color(0.9, 0.96, 0.96),
  wood: new THREE.Color(0.42, 0.28, 0.16),
  fire: new THREE.Color(1.0, 0.45, 0.12),
  ghost: new THREE.Color(0.35, 1.0, 0.85),
  ghostSmoke: new THREE.Color(0.42, 0.55, 0.52),
  core: new THREE.Color(1.0, 0.95, 0.8),
  spark: new THREE.Color(1.0, 0.7, 0.3),
  woodLight: new THREE.Color(0.66, 0.5, 0.32),
  mist: new THREE.Color(0.5, 0.62, 0.63),
};

export function createFx(scene) {
  const soft = new Particles(7000, THREE.NormalBlending);
  const glow = new Particles(1500, THREE.AdditiveBlending);
  scene.add(soft.points, glow.points);
  const ballGeo = new THREE.SphereGeometry(0.34, 10, 8);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.4, metalness: 0.6 });
  const balls = new THREE.InstancedMesh(ballGeo, ballMat, 400);
  balls.frustumCulled = false;
  scene.add(balls);
  const flashLight = new THREE.PointLight(0xffa040, 0, 60, 2);
  scene.add(flashLight);
  const m4 = new THREE.Matrix4();
  let t = 0;

  return {
    soft,
    glow,
    muzzle(x, y, z, dirX, dirZ, ghost = false) {
      const c = ghost ? C.ghost : C.flash;
      // layered flash: a white-hot core, an orange tongue of fire, then sparks
      glow.spawn(x, y, z, dirX * 4, 0, dirZ * 4, 0.07, 5.5, -30, C.core, 1.0, 0, 6);
      for (let k = 0; k < 5; k++) glow.spawn(x + dirX * k * 1.0, y + (Math.random() - 0.5) * 0.3, z + dirZ * k * 1.0, dirX * 16, 0.5, dirZ * 16, 0.1 + Math.random() * 0.08, 6.5 - k, -16, c, 1.0, 0, 4);
      for (let k = 0; k < 8; k++) glow.spawn(x, y, z, dirX * (10 + Math.random() * 14) + (Math.random() - 0.5) * 6, 2 + Math.random() * 5, dirZ * (10 + Math.random() * 14) + (Math.random() - 0.5) * 6, 0.35 + Math.random() * 0.4, 0.35, -0.2, ghost ? C.ghost : C.spark, 1, 9, 0.6);
      // a bank of powder smoke rolling out from the port, swelling, then drifting downwind
      for (let k = 0; k < 14; k++) {
        const s = 2 + Math.random() * 10;
        soft.spawn(x + dirX * 1.5, y + Math.random() * 1.5, z + dirZ * 1.5, dirX * s + (Math.random() - 0.5) * 3, 0.6 + Math.random() * 1.6, dirZ * s + (Math.random() - 0.5) * 3, 4.5 + Math.random() * 3.5, 3 + Math.random() * 2, 6, ghost ? C.ghostSmoke : C.smoke, 0.4, -0.12, 1.1);
      }
      flashLight.position.set(x, y + 2, z);
      flashLight.color.copy(c);
      flashLight.intensity = 900;
    },
    splash(x, z, big = 1) {
      const y = waveHeight(x, z, t);
      // a tall white column that falls back as spray
      for (let k = 0; k < 22 * big; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 2.2;
        soft.spawn(x + Math.cos(a) * r * 0.3, y, z + Math.sin(a) * r * 0.3, Math.cos(a) * r, 7 + Math.random() * 10 * big, Math.sin(a) * r, 1.1 + Math.random() * 0.6, 1.7, 2.2, C.spray, 0.9, 13, 0.35);
      }
      // the ring of foam spreading where it went in, and a fine mist hanging after
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        soft.spawn(x, y + 0.2, z, Math.cos(a) * 4, 0, Math.sin(a) * 4, 2.2, 1.6, 2.6, C.foam, 0.55, 0, 1.4);
      }
      for (let k = 0; k < 3; k++) soft.spawn(x, y + 3 + k * 2, z, 0, 0.5, 0, 2.5, 3, 3, C.spray, 0.25, 0, 0.6);
    },
    hit(x, y, z, ghost = false) {
      // splinters and a few heavy planks, falling into the sea
      for (let k = 0; k < 30; k++) {
        const big = k < 5;
        soft.spawn(x, y, z, (Math.random() - 0.5) * 16, 4 + Math.random() * 9, (Math.random() - 0.5) * 14, 1.2 + Math.random() * 0.7, big ? 1.3 : 0.45 + Math.random() * 0.4, 0, Math.random() > 0.5 ? C.wood : C.woodLight, 1, 16, 0.3);
      }
      for (let k = 0; k < 6; k++) glow.spawn(x, y, z, (Math.random() - 0.5) * 12, 3 + Math.random() * 6, (Math.random() - 0.5) * 12, 0.5 + Math.random() * 0.5, 0.3, 0, ghost ? C.ghost : C.spark, 1, 10, 0.4);
      for (let k = 0; k < 4; k++) soft.spawn(x, y, z, (Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3, 2.2, 3, 2.5, C.darkSmoke, 0.55, -0.3, 0.8);
      glow.spawn(x, y, z, 0, 0, 0, 0.18, 6, -10, ghost ? C.ghost : C.fire, 1, 0, 0);
    },
    burn(x, y, z, heavy, ghost = false) {
      if (Math.random() < 0.5 * heavy) soft.spawn(x + (Math.random() - 0.5) * 3, y, z + (Math.random() - 0.5) * 6, 0, 2.5, 0, 3.5, 2.2, 2.8, ghost ? C.ghostSmoke : C.darkSmoke, 0.45, -0.4, 0.6);
      if (Math.random() < 0.35 * heavy) glow.spawn(x + (Math.random() - 0.5) * 2, y, z + (Math.random() - 0.5) * 4, 0, 2.2, 0, 0.5, 1.6, -1.5, ghost ? C.ghost : C.fire, 0.8, -1, 0.5);
    },
    /** Sea mist drifting low over the Reach round (x, z); k is how thick it lies. */
    mist(x, z, k, dt) {
      if (Math.random() < dt * 14 * k) {
        const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 220;
        soft.spawn(x + Math.cos(a) * r, 1 + Math.random() * 4, z + Math.sin(a) * r, 0, 0.1, 0, 12, 22 + Math.random() * 18, 2.5, C.mist, 0.16 * k, 0, 0.05);
      }
    },
    /** Green corpse-light and fog clinging to the Drowned Crown. */
    haunt(x, y, z, dt) {
      if (Math.random() < dt * 10) soft.spawn(x + (Math.random() - 0.5) * 40, y + Math.random() * 2, z + (Math.random() - 0.5) * 40, 0, 0.3, 0, 6, 12, 3, C.ghostSmoke, 0.22, 0, 0.1);
      if (Math.random() < dt * 8) glow.spawn(x + (Math.random() - 0.5) * 30, y + 2 + Math.random() * 20, z + (Math.random() - 0.5) * 30, 0, 1, 0, 2.5, 0.8, -0.1, C.ghost, 0.8, -0.2, 0.3);
    },
    /** Volcanic smoke rising from a peak, leaning downwind. */
    plume(x, y, z, size, dt) {
      if (Math.random() < dt * 6) soft.spawn(x + (Math.random() - 0.5) * 6 * size, y, z + (Math.random() - 0.5) * 6 * size, 0, 3 + Math.random() * 2, 0, 16, 9 * size, 5 * size, C.darkSmoke, 0.35, -0.05, 0.12);
    },
    /** Foam behind the stern and spray off the bow, proportional to speed. */
    wake(ship, fx, fz, dt) {
      if (!ship.alive || ship.speed < 0.8) return;
      // about 2 puffs a second per knot of speed, spread over frames by chance
      let rate = ship.speed * 1.1 * dt;
      for (; rate > 0; rate -= 1) {
        if (Math.random() > rate) break;
        const px = -fz, pz = fx;
        for (const side of [-1, 1]) {
          const sx = ship.x - fx * ship.length * 0.48 + px * side * ship.beam * 0.3;
          const sz = ship.z - fz * ship.length * 0.48 + pz * side * ship.beam * 0.3;
          soft.spawn(sx, waveHeight(sx, sz, t) + 0.15, sz, px * side * 0.8 - fx * 0.5, 0, pz * side * 0.8 - fz * 0.5, 5.5, 1.6, 1.2, C.foam, 0.3, 0, 0.3);
        }
        const bx = ship.x + fx * ship.length * 0.5, bz = ship.z + fz * ship.length * 0.5;
        const side = Math.random() > 0.5 ? 1 : -1;
        soft.spawn(bx + px * side * 1.5, waveHeight(bx, bz, t) + 0.3, bz + pz * side * 1.5, px * side * 2.5, 1.5 * Math.random() * ship.speed * 0.2, pz * side * 2.5, 1.4, 1.5, 1.6, C.spray, 0.55, 3, 0.8);
      }
    },
    update(dt, time, wind, fog, flying) {
      t = time;
      soft.update(dt, wind, fog);
      glow.update(dt, wind, fog);
      flashLight.intensity *= Math.exp(-dt * 22);
      let n = 0;
      for (const b of flying) {
        if (b.delay > 0) continue;
        m4.makeTranslation(b.x, b.y, b.z);
        balls.setMatrixAt(n++, m4);
        soft.spawn(b.x, b.y, b.z, 0, 0.2, 0, 0.6, 0.7, 1.4, C.smoke, 0.32, 0, 1); // a smoke trail marks every ball's flight
        if (n >= 400) break;
      }
      balls.count = n;
      balls.instanceMatrix.needsUpdate = true;
    },
  };
}
