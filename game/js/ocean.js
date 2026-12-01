// The sea: a camera-following grid displaced by the shared Gerstner swell. The fragment shader
// adds ripples that fade out before they alias, broad slow undulation so no tiling shows,
// Schlick fresnel against the same sky gradient as the dome, light through the crests,
// streaked crest foam, surf rolling in on every shore, and the foam each hull throws: a
// collar at the waterline, a bow wave and a Kelvin wake that trails behind her.

import * as THREE from 'three';
import { GERSTNER_GLSL, waveUniformValues } from './waves.js';

const MAX_ISLANDS = 16;
export const MAX_WAKES = 8;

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
    uShips: { value: Array.from({ length: MAX_WAKES }, () => new THREE.Vector4(1e6, 1e6, 0, 0)) },
    uShipDim: { value: Array.from({ length: MAX_WAKES }, () => new THREE.Vector2(1, 1)) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.45, -0.6).normalize() },
    uSunColor: { value: new THREE.Color(1.0, 0.86, 0.66) },
    uDeep: { value: new THREE.Color(0x0b3442) },
    uMid: { value: new THREE.Color(0x15606a) },
    uShallow: { value: new THREE.Color(0x3cc3b4) },
    uSand: { value: new THREE.Color(0xd8c48e) },
    uSky: { value: new THREE.Color(0x9fd0d8) },
    uZenith: { value: new THREE.Color(0x2f7fa8) },
    uFoamTint: { value: new THREE.Color(0.93, 0.97, 0.95) },
    uFogColor: { value: new THREE.Color(0xb8d3cf) },
    uFogDensity: { value: 0.00055 },
    uGlint: { value: 1 },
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
        vCrest = p.y / max(uSwell, 0.2);
        vWorld = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uSwell, uGlint;
      uniform vec4 uIslands[${MAX_ISLANDS}];
      uniform vec4 uShips[${MAX_WAKES}];
      uniform vec2 uShipDim[${MAX_WAKES}];
      uniform vec3 uSunDir, uSunColor, uDeep, uMid, uShallow, uSand, uSky, uZenith, uFoamTint, uFogColor;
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
      // gradient of value noise, for slow undulation normals
      vec2 noiseGrad(vec2 p) {
        float e = 0.35;
        float c = noise(p);
        return vec2(noise(p + vec2(e, 0.0)) - c, noise(p + vec2(0.0, e)) - c) / e;
      }
      // Ripple trains, each faded out once a pixel covers more than ~a third of its wavelength.
      vec2 ripple(vec2 p, float foot) {
        float t = uTime;
        vec2 g = vec2(0.0);
        const vec3 R[6] = vec3[6](vec3(0.83, 0.55, 0.42), vec3(-0.31, 0.95, 0.67), vec3(0.97, -0.26, 1.07),
          vec3(-0.71, -0.7, 1.63), vec3(0.2, 0.98, 2.41), vec3(0.6, -0.8, 3.53));
        for (int i = 0; i < 6; i++) {
          vec2 d = R[i].xy;
          float k = R[i].z;
          float lambda = 6.2832 / k;
          float lod = 1.0 - smoothstep(lambda * 0.12, lambda * 0.4, foot);
          float ph = dot(d, p) * k + t * sqrt(9.8 * k) * 0.6 + float(i) * 1.7;
          g += d * cos(ph) * (0.045 / sqrt(k)) * k * lod;
        }
        return g;
      }
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float dist = length(cameraPosition - vWorld);
        vec2 dx = dFdx(vWorld.xz), dy = dFdy(vWorld.xz);
        float foot = max(length(dx), length(dy));
        float near = 1.0 - smoothstep(250.0, 900.0, dist);

        // broad, slow swells of light and shadow that break up the regular Gerstner trains
        vec2 slow = noiseGrad(vWorld.xz * 0.018 + vec2(uTime * 0.02, -uTime * 0.015)) * 0.35
                  + noiseGrad(vWorld.xz * 0.06 - vec2(uTime * 0.05, uTime * 0.03)) * 0.18 * (1.0 - smoothstep(0.6, 3.0, foot));
        vec2 rg = ripple(vWorld.xz, foot) + slow * 0.6;
        vec3 N = normalize(vNormal + vec3(-rg.x, 0.0, -rg.y) * (0.55 * near + 0.15) * uSwell);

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

        // body colour: deep water looking down, mid water at a glance, the shelf glowing over sand
        float facing = clamp(dot(N, V), 0.0, 1.0);
        vec3 water = mix(uMid, uDeep, smoothstep(0.15, 0.85, facing));
        float sandy = noise(vWorld.xz * 0.08) * 0.5 + noise(vWorld.xz * 0.21) * 0.5;
        water = mix(water, uShallow * (0.9 + 0.2 * sandy), shallow * 0.85);
        water = mix(water, mix(uShallow, uSand, 0.5 + 0.2 * sandy), lagoon * 0.6);
        // sun through the back of the crests
        float back = pow(clamp(dot(-V, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.0);
        float sss = smoothstep(0.0, 1.3, vCrest) * (0.35 + 0.65 * back) * (1.0 - shallow * 0.7);
        water += uShallow * uSunColor * sss * 0.38;

        // fresnel reflection of the sky gradient
        vec3 Rv = reflect(-V, N);
        vec3 skyRef = mix(uSky, uZenith, pow(clamp(Rv.y, 0.0, 1.0), 0.6));
        float fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        fres = mix(fres, 0.55, smoothstep(250.0, 1100.0, dist) * 0.5);
        vec3 col = mix(water, skyRef, clamp(fres, 0.0, 0.9));

        // sun (or moon) glitter: tight highlight softened with distance so it never sparkles to noise
        vec3 H = normalize(uSunDir + V);
        float nh = max(dot(N, H), 0.0);
        float shin = mix(900.0, 90.0, smoothstep(0.08, 1.2, foot));
        float spec = pow(nh, shin) * (shin * 0.012) + pow(nh, 40.0) * 0.12;
        col += uSunColor * min(spec, 2.2) * uGlint;
        col += uSunColor * 0.05 * max(dot(N, uSunDir), 0.0);

        // ——— foam ———
        float fadeDetail = 1.0 - smoothstep(0.5, 2.2, foot);
        float streak = noise(vec2(dot(vWorld.xz, vec2(0.86, 0.5)) * 0.06, dot(vWorld.xz, vec2(-0.5, 0.86)) * 0.22) + uTime * vec2(0.05, 0.02));
        float cell = noise(vWorld.xz * 0.35 + uTime * 0.12) * 0.6 + noise(vWorld.xz * 0.9 - uTime * 0.2) * 0.4 * fadeDetail + 0.2 * (1.0 - fadeDetail);
        float crest = smoothstep(1.45, 2.05, vCrest + streak * 0.4) * smoothstep(0.45, 0.75, cell) * 0.55 * uSwell;

        // surf: lines rolling in on the shore, broken up along their length
        float roll = sin(shore * 0.55 + uTime * 1.6 + noise(vWorld.xz * 0.05) * 4.0);
        float surfBand = smoothstep(0.55, 0.95, roll) * (1.0 - smoothstep(2.0, 16.0, shore));
        float surf = surfBand * smoothstep(0.3, 0.6, cell + streak * 0.3);
        float edge = (1.0 - smoothstep(-1.0, 2.5, abs(shore - 0.8))) * smoothstep(0.25, 0.55, cell);
        float lace = (1.0 - smoothstep(0.0, 6.0, shore)) * smoothstep(0.55, 0.75, cell) * 0.6;

        // ships: waterline collar, bow wave, turbulent wake and the two Kelvin arms
        float wake = 0.0;
        for (int i = 0; i < ${MAX_WAKES}; i++) {
          vec4 s = uShips[i];
          if (s.w < 0.3) continue;
          vec2 d = vWorld.xz - s.xy;
          vec2 fw = vec2(sin(s.z), cos(s.z));
          float along = dot(d, fw);
          float lat = abs(d.x * fw.y - d.y * fw.x);
          float L = uShipDim[i].x, B = uShipDim[i].y;
          float sp = clamp(s.w / 7.0, 0.0, 1.3);
          float e = length(vec2(lat / (B * 0.55), along / (L * 0.52)));
          float collar = (1.0 - smoothstep(0.98, 1.12 + sp * 0.18, e)) * smoothstep(0.8, 0.98, e) * smoothstep(0.3, 0.6, cell + 0.2);
          float bow = smoothstep(0.1, 0.5, along / L) * collar;
          float b = -along - L * 0.45;
          float behind = step(0.0, b);
          float arm = abs(lat - (0.36 * b + B * 0.4)) / (0.7 + b * 0.025);
          float arms = exp(-arm * arm) * behind * (1.0 - smoothstep(L * 1.0, L * 6.0, b)) * smoothstep(0.35, 0.7, cell + 0.15);
          float trail = exp(-pow(lat / (B * 0.3 + b * 0.04), 2.0)) * behind * (1.0 - smoothstep(0.0, L * 3.5, b));
          trail *= smoothstep(0.4, 0.75, cell + 0.15 * (1.0 - b / (L * 3.5)));
          wake = max(wake, (collar * 0.5 + bow * 0.5 + arms * 0.45 + trail * 0.6) * min(sp, 1.0));
        }

        float foam = clamp(crest + surf * 0.8 + edge * 0.9 + lace + wake, 0.0, 1.0);
        foam *= 1.0 - smoothstep(450.0, 1000.0, dist);
        col = mix(col, uFoamTint * (0.85 + 0.15 * max(dot(N, uSunDir), 0.0)) + uSunColor * 0.06, foam);

        float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.extensions = { derivatives: true };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;
  return {
    mesh,
    uniforms,
    /** ships: [{ x, z, heading, speed, length, beam }] nearest first; only the first MAX_WAKES draw foam. */
    update(t, cam, ships = []) {
      uniforms.uTime.value = t;
      for (let i = 0; i < MAX_WAKES; i++) {
        const s = ships[i];
        if (s) {
          uniforms.uShips.value[i].set(s.x, s.z, s.heading, Math.max(0.4, s.speed));
          uniforms.uShipDim.value[i].set(s.length, s.beam);
        } else uniforms.uShips.value[i].set(1e6, 1e6, 0, 0);
      }
      // follow the camera in whole grid cells so the swell never swims
      const cell = 2600 / 360;
      mesh.position.x = Math.round(cam.position.x / cell) * cell;
      mesh.position.z = Math.round(cam.position.z / cell) * cell;
    },
  };
}
