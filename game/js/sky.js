// Sky dome, sun, haze and the two moods of the archipelago: the bright Emerald Shoals and the
// green-grey fog of the Drowned Reach. setMood(k) blends them, k = 0 shoals .. 1 reach.

import * as THREE from 'three';

const MOODS = [
  {
    zenith: new THREE.Color(0x2f7fa8), horizon: new THREE.Color(0xcfe3d6), fog: new THREE.Color(0xbcd6cf), fogDensity: 0.00052,
    sun: new THREE.Color(1.0, 0.86, 0.64), sunIntensity: 3.0, hemiSky: new THREE.Color(0xbfe3ff), hemiGround: new THREE.Color(0x2c4a46), hemi: 1.15,
    deep: new THREE.Color(0x0a3140), mid: new THREE.Color(0x12606c), shallow: new THREE.Color(0x3ec7b6), seaSky: new THREE.Color(0xa6d3d9), exposure: 1.0,
  },
  {
    zenith: new THREE.Color(0x24363a), horizon: new THREE.Color(0x5f7a73), fog: new THREE.Color(0x5b746e), fogDensity: 0.0022,
    sun: new THREE.Color(0.75, 0.9, 0.85), sunIntensity: 1.2, hemiSky: new THREE.Color(0x8fb8ad), hemiGround: new THREE.Color(0x15201e), hemi: 0.9,
    deep: new THREE.Color(0x0a1d1f), mid: new THREE.Color(0x183a38), shallow: new THREE.Color(0x2f6f63), seaSky: new THREE.Color(0x5d7a73), exposure: 0.95,
  },
];

export function createSky(scene, renderer) {
  const sunDir = new THREE.Vector3(0.62, 0.42, -0.66).normalize();
  const uniforms = {
    uZenith: { value: MOODS[0].zenith.clone() },
    uHorizon: { value: MOODS[0].horizon.clone() },
    uSunDir: { value: sunDir },
    uSunColor: { value: MOODS[0].sun.clone() },
    uTime: { value: 0 },
    uCloud: { value: 1 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 32, 16),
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
        uniform vec3 uZenith, uHorizon, uSunDir, uSunColor;
        uniform float uTime, uCloud;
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
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(sd, 900.0) * 18.0 + pow(sd, 18.0) * 0.35 + pow(sd, 3.0) * 0.12);
          // painted cumulus banks low over the horizon
          vec2 uv = d.xz / (d.y + 0.18) * 1.6 + vec2(uTime * 0.004, 0.0);
          float c = fbm(uv);
          float band = smoothstep(0.02, 0.12, d.y) * (1.0 - smoothstep(0.25, 0.6, d.y));
          float cloud = smoothstep(0.5, 0.78, c) * band * uCloud;
          vec3 cloudCol = mix(uHorizon * 1.08, vec3(1.0, 0.97, 0.92), 0.55) + uSunColor * pow(sd, 6.0) * 0.4;
          col = mix(col, cloudCol, cloud * 0.85);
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
  sc.far = 400;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(MOODS[0].hemiSky, MOODS[0].hemiGround, MOODS[0].hemi);
  scene.add(hemi);
  scene.fog = new THREE.FogExp2(MOODS[0].fog.clone(), MOODS[0].fogDensity);

  const mood = { k: 0 };
  return {
    dome,
    sun,
    sunDir,
    uniforms,
    mood,
    /** Blend the moods and push the result into sky, lights, fog and sea. */
    setMood(k, ocean) {
      mood.k = k;
      const [a, b] = MOODS;
      const lerpC = (out, x, y) => out.copy(x).lerp(y, k);
      lerpC(uniforms.uZenith.value, a.zenith, b.zenith);
      lerpC(uniforms.uHorizon.value, a.horizon, b.horizon);
      lerpC(uniforms.uSunColor.value, a.sun, b.sun);
      uniforms.uCloud.value = 1 - k;
      lerpC(scene.fog.color, a.fog, b.fog);
      scene.fog.density = a.fogDensity + (b.fogDensity - a.fogDensity) * k;
      lerpC(sun.color, a.sun, b.sun);
      sun.intensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * k;
      lerpC(hemi.color, a.hemiSky, b.hemiSky);
      lerpC(hemi.groundColor, a.hemiGround, b.hemiGround);
      hemi.intensity = a.hemi + (b.hemi - a.hemi) * k;
      renderer.toneMappingExposure = a.exposure + (b.exposure - a.exposure) * k;
      if (ocean) {
        const u = ocean.uniforms;
        lerpC(u.uDeep.value, a.deep, b.deep);
        lerpC(u.uMid.value, a.mid, b.mid);
        lerpC(u.uShallow.value, a.shallow, b.shallow);
        lerpC(u.uSky.value, a.seaSky, b.seaSky);
        u.uFogColor.value.copy(scene.fog.color);
        u.uFogDensity.value = scene.fog.density;
        u.uSunColor.value.copy(uniforms.uSunColor.value);
        u.uSunDir.value.copy(sunDir);
      }
    },
    /** Keep the shadow frustum on the player's ship. */
    follow(x, z, t) {
      uniforms.uTime.value = t;
      dome.position.set(x, 0, z);
      sun.position.set(x + sunDir.x * 200, sunDir.y * 200, z + sunDir.z * 200);
      sun.target.position.set(x, 0, z);
    },
  };
}
