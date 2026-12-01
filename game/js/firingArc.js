// The cannon arc drawn on the water. Its shape comes from broadsideArc() in combat.js, the same
// wedge every fired ball lands in, and it rides the same Gerstner swell as the sea. Gold when
// loaded, a filling red sweep while reloading, sea-green when a raking broadside is ready,
// and hot red over an enemy's side while she runs out her guns.

import * as THREE from 'three';
import { GERSTNER_GLSL, waveUniformValues } from './waves.js';

export function createArc(scene) {
  const geo = new THREE.PlaneGeometry(1, 1, 28, 10); // x = angle (-0.5..0.5), y = radius (-0.5..0.5)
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
      void main() {
        float a = uAngle + position.x * 2.0 * uHalf;
        float r = mix(uInner, uRange, position.y + 0.5);
        vec3 w = vec3(uCenter.x + sin(a) * r, 0.0, uCenter.y + cos(a) * r);
        vec3 n;
        vec3 p = gerstner(w, uTime, n);
        p.y += 0.35;
        vPolar = vec2(position.x * 2.0, position.y + 0.5);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uReady, uOpacity, uPulse, uTime, uRange, uFill;
      varying vec2 vPolar;
      void main() {
        float r = vPolar.y;
        float side = abs(vPolar.x);
        float edge = smoothstep(0.9, 0.99, side) * (1.0 - smoothstep(0.995, 1.0, side) * 0.5) + smoothstep(0.96, 0.995, r);
        // range rings every 25 m, like soundings on a chart
        float rings = smoothstep(0.92, 1.0, abs(fract(r * uRange / 25.0) * 2.0 - 1.0)) * 0.35;
        float fill = 0.26 + 0.14 * uPulse * (0.5 + 0.5 * sin(uTime * 6.0 - r * 9.0));
        float loaded = step(r, uReady);
        float a = ((fill * loaded + 0.08) * uFill + edge * 1.0 + rings) * (1.0 - smoothstep(0.85, 1.0, side) * 0.3);
        a *= smoothstep(0.0, 0.08, r);
        vec3 col = mix(uColor * 0.55, uColor, loaded);
        gl_FragColor = vec4(col, a * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
  const make = () => {
    const m = new THREE.Mesh(geo, mat.clone());
    m.frustumCulled = false;
    m.renderOrder = 5;
    scene.add(m);
    return m;
  };
  const pool = [];
  let used = 0;
  return {
    begin() {
      used = 0;
    },
    /** Draw one arc this frame. style: 'ready' | 'reload' | 'raking' | 'enemy' */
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
      u.uPulse.value = style === 'raking' || style === 'enemy' ? 1 : 0;
      u.uFill.value = style === 'enemy' ? 0.35 : 1;
      u.uColor.value.set(style === 'raking' ? 0x5ef0d0 : style === 'enemy' ? 0xff3a1e : style === 'reload' ? 0xc0603a : 0xffb53a);
    },
    end() {
      for (let i = used; i < pool.length; i++) pool[i].visible = false;
    },
    setSwell(s) {
      for (const m of pool) m.material.uniforms.uSwell.value = s;
    },
  };
}
