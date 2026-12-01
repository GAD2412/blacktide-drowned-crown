// The cannon arc drawn on the water. Its shape comes from broadsideArc() in combat.js, the same
// wedge every fired ball lands in, and it rides the same Gerstner swell as the sea. It is drawn
// as a chart would draw it: hairline edges, faint range soundings and a whisper of tint, plus
// a dotted trajectory for each manned gun laid by aimGun(), the function the guns fire with.
// Gold when loaded, a sweep filling while reloading, sea-green when a raking broadside is
// ready, and red over an enemy's side while she runs out her guns.

import * as THREE from 'three';
import { GERSTNER_GLSL, waveUniformValues, waveHeight } from './waves.js';
import { aimGun } from './combat.js';
import { CANNON } from './config.js';
import { puffTexture } from './models/textures.js';

const DOTS = 30;

export function createArc(scene) {
  const geo = new THREE.PlaneGeometry(1, 1, 36, 12); // x = angle (-0.5..0.5), y = radius (-0.5..0.5)
  const wv = waveUniformValues();
  const uniforms = {
    uTime: { value: 0 },
    uWaves: { value: wv.waves.map((w) => new THREE.Vector4(...w)) },
    uWaveW: { value: wv.w },
    uSwell: { value: 1 },
    uCenter: { value: new THREE.Vector2() },
    uAngle: { value: 0 },
    uHalf: { value: 0.4 },
    uInner: { value: 3 },
    uRange: { value: 150 },
    uColor: { value: new THREE.Color(0xe8c27a) },
    uReady: { value: 1 },
    uOpacity: { value: 0 },
    uPulse: { value: 0 },
    uFill: { value: 1 },
    uRadial: { value: 1 },
    uRim: { value: new THREE.Color(0x3ff0c8) },
    uRimOn: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime, uAngle, uHalf, uInner, uRange;
      uniform vec2 uCenter;
      ${GERSTNER_GLSL}
      varying vec2 vPolar;
      varying float vMetres;
      void main() {
        float a = uAngle + position.x * 2.0 * uHalf;
        float r = mix(uInner, uRange, position.y + 0.5);
        vec3 w = vec3(uCenter.x + sin(a) * r, 0.0, uCenter.y + cos(a) * r);
        vec3 n;
        vec3 p = gerstner(w, uTime, n);
        p.y += 0.3;
        vPolar = vec2(position.x * 2.0, position.y + 0.5);
        vMetres = r;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uRim; uniform float uRimOn, uReady, uOpacity, uPulse, uTime, uRange, uInner, uFill, uRadial;
      varying vec2 vPolar;
      varying float vMetres;
      // a line about 'px' pixels wide, d being the distance from it in any unit
      float hair(float d, float px) { float w = fwidth(d) * px; return 1.0 - smoothstep(w * 0.5, w, abs(d)); }
      void main() {
        float r = vPolar.y;
        float side = abs(vPolar.x);
        float edges = max(hair(1.0 - side, 3.4) * uRadial, hair(1.0 - r, 3.8));
        // soundings every 25 m, dashed like a chart's range rings
        float ringD = (fract(vMetres / 25.0 + 0.5) - 0.5) * 25.0;
        float dash = step(0.45, fract(vPolar.x * 9.0));
        float rings = hair(ringD, 1.6) * 0.6 * dash * step(10.0, vMetres) * step(vMetres, uRange - 6.0);
        float loaded = step(r, uReady);
        float sweep = hair(r - uReady, 2.0) * (1.0 - step(0.999, uReady));
        float fill = (0.17 + 0.08 * uPulse * (0.5 + 0.5 * sin(uTime * 5.0 - r * 8.0))) * loaded * uFill;
        // the tint thins towards the outer range so hulls and sea stay readable
        fill *= 1.0 - 0.4 * r;
        float a = fill + edges * 0.9 + rings + sweep * 0.8;
        a *= smoothstep(0.0, 0.06, r);
        vec3 col = mix(uColor * 0.6, uColor, loaded);
        // the black tide: ink in the middle, a cold lantern-green rim that breathes
        float rim = hair(1.0 - r, 7.0) * (0.75 + 0.25 * sin(uTime * 2.2 + vPolar.x * 12.0));
        col = mix(col, uRim, rim * uRimOn);
        a = mix(a, max(a, rim), uRimOn);
        gl_FragColor = vec4(col, a * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
  mat.extensions = { derivatives: true };
  const make = () => {
    const m = new THREE.Mesh(geo, mat.clone());
    m.frustumCulled = false;
    m.renderOrder = 5;
    scene.add(m);
    return m;
  };
  const pool = [];
  let used = 0;

  // trajectory previews: dotted parabolas, one per manned gun
  const maxDots = 2 * 12 * DOTS;
  const dotPos = new Float32Array(maxDots * 3);
  const dotCol = new Float32Array(maxDots * 3);
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3).setUsage(THREE.DynamicDrawUsage));
  dotGeo.setAttribute('color', new THREE.BufferAttribute(dotCol, 3).setUsage(THREE.DynamicDrawUsage));
  const dots = new THREE.Points(dotGeo, new THREE.PointsMaterial({ size: 0.9, map: puffTexture(), alphaTest: 0.05, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true }));
  dots.frustumCulled = false;
  dots.renderOrder = 6;
  scene.add(dots);
  let nDots = 0;
  const tmpC = new THREE.Color();

  return {
    begin() {
      used = 0;
      nDots = 0;
    },
    /** Draw one arc this frame. style: 'ready' | 'reload' | 'raking' | 'enemy' | 'maelstrom' | 'lantern' (a whole ring when arc.half is PI) */
    draw(arc, style, ready, t, opacity = 1) {
      if (used >= pool.length) pool.push(make());
      const m = pool[used++];
      const u = m.material.uniforms;
      m.visible = true;
      u.uTime.value = t;
      u.uCenter.value.set(arc.x, arc.z);
      u.uAngle.value = arc.angle;
      u.uHalf.value = arc.half;
      u.uInner.value = arc.inner;
      u.uRange.value = arc.range;
      u.uReady.value = ready;
      u.uOpacity.value = opacity;
      const tide = style === 'tide';
      const ring = style === 'maelstrom' || style === 'lantern' || tide;
      u.uRimOn.value = tide ? 1 : 0;
      u.uPulse.value = style === 'raking' || style === 'enemy' || ring ? 1 : 0;
      u.uFill.value = tide ? 4.4 : style === 'enemy' ? 1.4 : ring ? 2.6 : 1;
      u.uRadial.value = arc.half > 3 ? 0 : 1;
      u.uColor.value.set(style === 'raking' ? 0x5ef0d0 : style === 'enemy' ? 0xff4a2a : style === 'reload' ? 0xd07a4a : style === 'maelstrom' ? 0x3ff0c8 : style === 'lantern' ? 0xffa040 : tide ? 0x041513 : 0xffc04a);
    },
    /** Dotted flight of each gun's ball on this side, laid by aimGun() at its true lay. */
    paths(ship, arc, guns, style, t) {
      const ammo = CANNON.ammo[ship.ammo];
      tmpC.set(style === 'raking' ? 0x7ff5dc : 0xffd27a);
      const off = (t * 0.9) % 1;
      for (let i = 0; i < guns && nDots + DOTS <= maxDots; i++) {
        const b = aimGun(ship, arc, ammo, i, guns, 0.5, 0.5, 0.5);
        for (let k = 0; k < DOTS; k++) {
          const s = ((k + off) / DOTS) * b.T;
          const x = b.x + b.vx * s, z = b.z + b.vz * s;
          const y = b.y + b.vy * s - 0.5 * CANNON.gravity * s * s + waveHeight(x, z, t) * 0.6;
          dotPos.set([x, y, z], nDots * 3);
          const fade = 0.35 + 0.65 * Math.sin(((k + off) / DOTS) * Math.PI);
          dotCol.set([tmpC.r * fade, tmpC.g * fade, tmpC.b * fade], nDots * 3);
          nDots++;
        }
      }
    },
    end() {
      for (let i = used; i < pool.length; i++) pool[i].visible = false;
      dotGeo.setDrawRange(0, nDots);
      dotGeo.attributes.position.needsUpdate = true;
      dotGeo.attributes.color.needsUpdate = true;
      dots.visible = nDots > 0;
    },
    setSwell(s) {
      for (const m of pool) m.material.uniforms.uSwell.value = s;
    },
  };
}
