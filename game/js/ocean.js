// The sea: a camera-following grid displaced by the shared Gerstner swell, shaded deep to
// shallow around each island's shelf, with fresnel sky, a sun glitter path, crest foam,
// surf lines on the shores and the same haze as the sky.

import * as THREE from 'three';
import { GERSTNER_GLSL, waveUniformValues } from './waves.js';

const MAX_ISLANDS = 16;

export function createOcean(islands) {
  const geo = new THREE.PlaneGeometry(2600, 2600, 360, 360);
  geo.rotateX(-Math.PI / 2);
  const wv = waveUniformValues();
  const isl = [];
  for (let i = 0; i < MAX_ISLANDS; i++) {
    const s = islands[i];
    isl.push(s ? new THREE.Vector4(s.x, s.z, s.radius, s.shelf) : new THREE.Vector4(1e6, 1e6, 0, 1));
  }
  const uniforms = {
    uTime: { value: 0 },
    uWaves: { value: wv.waves.map((w) => new THREE.Vector4(...w)) },
    uWaveW: { value: wv.w },
    uSwell: { value: 1 },
    uIslands: { value: isl },
    uSunDir: { value: new THREE.Vector3(0.5, 0.45, -0.6).normalize() },
    uSunColor: { value: new THREE.Color(1.0, 0.86, 0.66) },
    uDeep: { value: new THREE.Color(0x0b3442) },
    uMid: { value: new THREE.Color(0x15606a) },
    uShallow: { value: new THREE.Color(0x3cc3b4) },
    uSand: { value: new THREE.Color(0xd8c48e) },
    uSky: { value: new THREE.Color(0x9fd0d8) },
    uFogColor: { value: new THREE.Color(0xb8d3cf) },
    uFogDensity: { value: 0.00055 },
    uCamPos: { value: new THREE.Vector3() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      ${GERSTNER_GLSL}
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vCrest;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec3 n;
        float fade = 1.0 - smoothstep(700.0, 1250.0, length(w.xz - cameraPosition.xz));
        vec3 p = gerstner(w.xyz, uTime, n);
        p = mix(w.xyz, p, fade);
        vNormal = normalize(mix(vec3(0.0, 1.0, 0.0), n, fade));
        vCrest = p.y;
        vWorld = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec4 uIslands[${MAX_ISLANDS}];
      uniform vec3 uSunDir, uSunColor, uDeep, uMid, uShallow, uSand, uSky, uFogColor, uCamPos;
      uniform float uFogDensity;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vCrest;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      // small ripples on top of the swell
      vec3 ripple(vec2 p) {
        float t = uTime;
        vec2 g = vec2(0.0);
        // seven ripple trains at odd angles and lengths, so no grid pattern shows
        const vec3 R[7] = vec3[7](vec3(0.83, 0.55, 0.61), vec3(-0.31, 0.95, 0.93), vec3(0.97, -0.26, 1.37),
          vec3(-0.71, -0.7, 1.91), vec3(0.2, 0.98, 2.63), vec3(0.6, -0.8, 3.71), vec3(-0.94, 0.33, 5.3));
        for (int i = 0; i < 7; i++) {
          vec2 d = R[i].xy;
          float k = R[i].z;
          float ph = dot(d, p) * k + t * sqrt(9.8 * k) * 0.55 + float(i) * 1.7;
          float a = 0.055 / sqrt(k);
          g += d * cos(ph) * a * k;
        }
        g += (vec2(noise(p * 0.7 + t * 0.3), noise(p.yx * 0.7 - t * 0.25)) - 0.5) * 0.12;
        return normalize(vec3(-g.x, 1.0, -g.y));
      }
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float dist = length(cameraPosition - vWorld);
        vec3 r = ripple(vWorld.xz);
        float rippleFade = smoothstep(8.0, 60.0, dist) * (1.0 - smoothstep(120.0, 800.0, dist));
        vec3 N = normalize(vNormal + vec3(r.x, 0.0, r.z) * (0.45 + 0.55 * rippleFade));

        // distance to the nearest shore, in metres beyond the island's waterline
        float shore = 1e5;
        float shelf = 1.0;
        for (int i = 0; i < ${MAX_ISLANDS}; i++) {
          float d = length(vWorld.xz - uIslands[i].xy) - uIslands[i].z;
          d += (noise(vWorld.xz * 0.045 + float(i) * 7.0) - 0.5) * 9.0;
          if (d < shore) { shore = d; shelf = uIslands[i].w; }
        }
        float shallow = 1.0 - smoothstep(0.0, shelf, shore);
        float lagoon = 1.0 - smoothstep(0.0, shelf * 0.35, shore);

        float facing = clamp(dot(N, V), 0.0, 1.0);
        float fres = pow(1.0 - facing, 4.0);
        vec3 water = mix(uMid, uDeep, smoothstep(0.2, 0.9, facing));
        water = mix(water, uShallow, shallow * 0.85);
        water = mix(water, mix(uShallow, uSand, 0.45), lagoon * 0.55);
        // light through the crests
        water += uShallow * 0.25 * smoothstep(0.3, 1.4, vCrest) * (1.0 - shallow);

        vec3 col = mix(water, uSky, fres * 0.75);
        // sun glitter
        vec3 H = normalize(uSunDir + V);
        float spec = min(pow(max(dot(N, H), 0.0), 360.0) * 3.0, 1.6) + pow(max(dot(N, H), 0.0), 48.0) * 0.2;
        col += uSunColor * spec;
        col += uSunColor * 0.08 * max(dot(N, uSunDir), 0.0);

        // crest foam and shore surf
        float n1 = noise(vWorld.xz * 0.11 + uTime * 0.15) * 0.6 + noise(vWorld.xz * 0.31 - uTime * 0.2) * 0.4;
        float n2 = noise(vWorld.xz * 0.9 - uTime * 0.4) * 0.5 + noise(vWorld.xz * 2.1 + uTime * 0.5) * 0.5;
        float crest = smoothstep(0.85, 1.5, vCrest + n1 * 0.6) * smoothstep(0.45, 0.75, n2) * 0.6;
        float surf = (1.0 - smoothstep(0.0, 7.0, shore)) * smoothstep(0.25, 0.65, n1 + 0.25 * sin(shore * 0.9 - uTime * 2.2));
        float edge = 1.0 - smoothstep(-1.5, 1.5, abs(shore - 1.0));
        float foam = clamp(crest * 0.65 + surf * 0.85 + edge * 0.8, 0.0, 1.0);
        col = mix(col, vec3(0.93, 0.97, 0.95), foam * (1.0 - smoothstep(500.0, 1100.0, dist)));

        float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;
  return {
    mesh,
    uniforms,
    update(t, cam) {
      uniforms.uTime.value = t;
      // follow the camera in whole grid cells so the swell never swims
      const cell = 2600 / 360;
      mesh.position.x = Math.round(cam.position.x / cell) * cell;
      mesh.position.z = Math.round(cam.position.z / cell) * cell;
    },
  };
}
