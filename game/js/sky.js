// Sky dome, sun or moon, haze and the three waters of the archipelago:
//  - the Emerald Shoals: high warm sun, cumulus, turquoise shallows;
//  - the Ember Strait round Fort Cinder: a low red sun, burning cloud, wine-dark sea;
//  - the Drowned Reach: night, a cold moon path on black water, stars over sea mist.
// setMood([shoals, ember, reach]) blends them by weight; main.js weights them by position.

import * as THREE from 'three';

const C = (h) => new THREE.Color(h);
const MOODS = [
  {
    zenith: C(0x2a78a6), horizon: C(0xd2e6da), fog: C(0xbcd8d0), fogDensity: 0.0005, sunDir: new THREE.Vector3(0.62, 0.5, -0.6),
    sun: C(0xffe0b0), sunIntensity: 3.1, hemiSky: C(0xc4e6ff), hemiGround: C(0x2c5a50), hemi: 1.1, cloudLit: C(0xfff8ee), cloudShade: C(0xb9cfd6), clouds: 1,
    deep: C(0x063247), mid: C(0x0e6576), shallow: C(0x37d0bf), seaSky: C(0xbfe0e2), foam: C(0xf2fbf8), exposure: 1.0, moon: 0, glow: 0.25, glint: 1,
  },
  {
    zenith: C(0x2b3d6e), horizon: C(0xf08a4a), fog: C(0xc98266), fogDensity: 0.00075, sunDir: new THREE.Vector3(-0.95, 0.08, -0.25),
    sun: C(0xff8a3c), sunIntensity: 2.7, hemiSky: C(0xb7a0c8), hemiGround: C(0x5a3424), hemi: 1.25, cloudLit: C(0xffb37a), cloudShade: C(0x6b4a6e), clouds: 1.2,
    deep: C(0x14243c), mid: C(0x3a3550), shallow: C(0x4f8f86), seaSky: C(0xe89a6a), foam: C(0xffe6cf), exposure: 1.05, moon: 0, glow: 1.6, glint: 1.4,
  },
  {
    zenith: C(0x02060d), horizon: C(0x16282e), fog: C(0x1a2b30), fogDensity: 0.0016, sunDir: new THREE.Vector3(0.22, 0.19, 0.96),
    sun: C(0xa8c8e8), sunIntensity: 1.25, hemiSky: C(0x4f7486), hemiGround: C(0x0a1614), hemi: 1.05, cloudLit: C(0x4c6470), cloudShade: C(0x0a1216), clouds: 0.55,
    deep: C(0x01080c), mid: C(0x0a1d22), shallow: C(0x1f5a52), seaSky: C(0x2c464c), foam: C(0xa9d6cf), exposure: 1.25, moon: 1, glow: 0.5, glint: 0.9,
  },
];
for (const m of MOODS) m.sunDir.normalize();

export function createSky(scene, renderer) {
  const sunDir = MOODS[0].sunDir.clone();
  const uniforms = {
    uZenith: { value: MOODS[0].zenith.clone() },
    uHorizon: { value: MOODS[0].horizon.clone() },
    uSunDir: { value: sunDir },
    uSunColor: { value: MOODS[0].sun.clone() },
    uCloudLit: { value: MOODS[0].cloudLit.clone() },
    uCloudShade: { value: MOODS[0].cloudShade.clone() },
    uTime: { value: 0 },
    uCloud: { value: 1 },
    uMoon: { value: 0 },
    uGlow: { value: 0.25 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith, uHorizon, uSunDir, uSunColor, uCloudLit, uCloudShade;
        uniform float uTime, uCloud, uMoon, uGlow;
        varying vec3 vDir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
        }
        float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.5));
          float sd = max(dot(d, uSunDir), 0.0);
          // the band of light along the horizon under a low sun
          vec2 az = normalize(d.xz + 1e-4), saz = normalize(uSunDir.xz + 1e-4);
          float horizonGlow = pow(max(dot(az, saz), 0.0), 3.0) * exp(-h * 9.0);
          col += uSunColor * horizonGlow * uGlow * 0.6;
          // sun: hot disc and halo. moon: a smaller, cooler disc with a broad soft halo
          float disc = smoothstep(0.9993 + uMoon * 0.0004, 0.9997 + uMoon * 0.0002, sd);
          col += uSunColor * (disc * (18.0 - uMoon * 15.0) + pow(sd, 18.0) * (0.35 + uGlow * 0.3) + pow(sd, 3.0) * 0.12 * (1.0 - uMoon * 0.6));
          col += uSunColor * pow(sd, 60.0) * 0.25 * uMoon;
          // stars above the sea mist on moonlit nights
          vec2 sp = d.xz / (d.y + 0.25) * 140.0;
          float star = step(0.985, hash(floor(sp))) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5)) * smoothstep(0.08, 0.4, d.y);
          col += vec3(0.85, 0.9, 1.0) * star * uMoon * (0.5 + 0.5 * sin(uTime * 2.0 + hash(floor(sp)) * 40.0));
          // painted cloud banks: lit from the sun's side, shaded beneath
          vec2 uv = d.xz / (d.y + 0.16) * 1.4 + vec2(uTime * 0.004, 0.0);
          float c = fbm(uv);
          float c2 = fbm(uv + uSunDir.xz * 0.08);
          float band = smoothstep(0.015, 0.1, d.y) * (1.0 - smoothstep(0.3, 0.7, d.y));
          float cloud = smoothstep(0.48, 0.76, c) * band * min(uCloud, 1.0);
          float lit = clamp((c - c2) * 4.0 + 0.5, 0.0, 1.0);
          vec3 cloudCol = mix(uCloudShade, uCloudLit, lit) + uSunColor * pow(sd, 5.0) * (0.3 + uGlow * 0.5);
          col = mix(col, cloudCol, cloud * 0.9);
          // high streaks of cirrus, catching a low sun
          float cirrus = smoothstep(0.55, 0.85, fbm(vec2(d.x / (d.y + 0.3) * 0.6, d.z / (d.y + 0.3) * 4.0) + uTime * 0.002)) * smoothstep(0.15, 0.4, d.y) * (1.0 - smoothstep(0.6, 0.95, d.y));
          col = mix(col, uCloudLit, cirrus * 0.35 * max(uCloud - 0.6, 0.0));
          if (d.y < 0.0) col = uHorizon;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  dome.frustumCulled = false;
  scene.add(dome);

  const sun = new THREE.DirectionalLight(MOODS[0].sun, MOODS[0].sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -70;
  sc.right = sc.top = 70;
  sc.near = 1;
  sc.far = 500;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(MOODS[0].hemiSky, MOODS[0].hemiGround, MOODS[0].hemi);
  scene.add(hemi);
  scene.fog = new THREE.FogExp2(MOODS[0].fog.clone(), MOODS[0].fogDensity);

  const mood = { w: [1, 0, 0] };
  const tmp = new THREE.Color();
  const mixC = (out, key, w) => {
    out.setRGB(0, 0, 0);
    for (let i = 0; i < 3; i++) if (w[i]) out.add(tmp.copy(MOODS[i][key]).multiplyScalar(w[i]));
    return out;
  };
  const mixN = (key, w) => MOODS.reduce((s, m, i) => s + m[key] * w[i], 0);
  return {
    dome,
    sun,
    sunDir,
    uniforms,
    mood,
    /** w = [shoals, ember, reach], summing to 1. Pushes the blend into sky, lights, fog and sea. */
    setMood(w, ocean) {
      mood.w = w;
      sunDir.set(0, 0, 0);
      for (let i = 0; i < 3; i++) sunDir.addScaledVector(MOODS[i].sunDir, w[i]);
      sunDir.normalize();
      mixC(uniforms.uZenith.value, 'zenith', w);
      mixC(uniforms.uHorizon.value, 'horizon', w);
      mixC(uniforms.uSunColor.value, 'sun', w);
      mixC(uniforms.uCloudLit.value, 'cloudLit', w);
      mixC(uniforms.uCloudShade.value, 'cloudShade', w);
      uniforms.uCloud.value = mixN('clouds', w);
      uniforms.uMoon.value = mixN('moon', w);
      uniforms.uGlow.value = mixN('glow', w);
      mixC(scene.fog.color, 'fog', w);
      scene.fog.density = mixN('fogDensity', w);
      mixC(sun.color, 'sun', w);
      sun.intensity = mixN('sunIntensity', w);
      mixC(hemi.color, 'hemiSky', w);
      mixC(hemi.groundColor, 'hemiGround', w);
      hemi.intensity = mixN('hemi', w);
      renderer.toneMappingExposure = mixN('exposure', w);
      if (ocean) {
        const u = ocean.uniforms;
        mixC(u.uDeep.value, 'deep', w);
        mixC(u.uMid.value, 'mid', w);
        mixC(u.uShallow.value, 'shallow', w);
        mixC(u.uSky.value, 'seaSky', w);
        mixC(u.uFoamTint.value, 'foam', w);
        u.uZenith.value.copy(uniforms.uZenith.value);
        u.uFogColor.value.copy(scene.fog.color);
        u.uFogDensity.value = scene.fog.density;
        u.uSunColor.value.copy(uniforms.uSunColor.value);
        u.uSunDir.value.copy(sunDir);
        u.uGlint.value = mixN('glint', w);
      }
    },
    /** Keep the shadow frustum on the player's ship. */
    follow(x, z, t) {
      uniforms.uTime.value = t;
      dome.position.set(x, 0, z);
      sun.position.set(x + sunDir.x * 250, Math.max(sunDir.y, 0.25) * 250, z + sunDir.z * 250);
      sun.target.position.set(x, 0, z);
    },
  };
}
