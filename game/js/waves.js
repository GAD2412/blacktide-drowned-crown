// The swell: four Gerstner waves. One definition drives both the ocean vertex shader
// (GERSTNER_GLSL) and the JavaScript height sampler the ships float on, so a hull
// rides exactly the crest the player sees.

const G = 9.8;

// [dirX, dirZ, wavelength, amplitude]
export const WAVES = [
  [0.86, 0.5, 74, 1.05],
  [0.3, 0.95, 41, 0.55],
  [-0.55, 0.83, 23, 0.26],
  [0.97, -0.24, 13, 0.11],
].map(([dx, dz, length, amp]) => {
  const n = Math.hypot(dx, dz);
  const k = (2 * Math.PI) / length;
  return { dx: dx / n, dz: dz / n, k, amp, w: Math.sqrt(G * k), steep: 0.55 };
});

export let swellScale = 1;
export function setSwellScale(s) {
  swellScale = s;
}

/** Height of the sea surface at (x, z) and time t (seconds). */
export function waveHeight(x, z, t) {
  let y = 0;
  for (const wv of WAVES) y += wv.amp * swellScale * Math.sin(wv.k * (wv.dx * x + wv.dz * z) - wv.w * t);
  return y;
}

/** Surface slope (dy/dx, dy/dz) for pitching and rolling a hull. */
export function waveSlope(x, z, t) {
  let sx = 0;
  let sz = 0;
  for (const wv of WAVES) {
    const c = wv.amp * swellScale * wv.k * Math.cos(wv.k * (wv.dx * x + wv.dz * z) - wv.w * t);
    sx += c * wv.dx;
    sz += c * wv.dz;
  }
  return [sx, sz];
}

/** GLSL: uniforms uWaves[4] (dx, dz, k, amp) + uWaveW[4] + uSwell; gerstner(pos, t, out normal). */
export const GERSTNER_GLSL = /* glsl */ `
uniform vec4 uWaves[4];
uniform float uWaveW[4];
uniform float uSwell;
vec3 gerstner(vec3 p, float t, out vec3 nrm) {
  vec3 o = p;
  vec3 tx = vec3(1.0, 0.0, 0.0);
  vec3 tz = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < 4; i++) {
    vec2 d = uWaves[i].xy;
    float k = uWaves[i].z;
    float a = uWaves[i].w * uSwell;
    float q = 0.55 / (k * a * 4.0 + 0.0001);
    q = min(q, 0.9);
    float f = k * dot(d, p.xz) - uWaveW[i] * t;
    float s = sin(f);
    float c = cos(f);
    o.x += q * a * d.x * c;
    o.z += q * a * d.y * c;
    o.y += a * s;
    tx += vec3(-q * d.x * d.x * k * a * s, d.x * k * a * c, -q * d.x * d.y * k * a * s);
    tz += vec3(-q * d.x * d.y * k * a * s, d.y * k * a * c, -q * d.y * d.y * k * a * s);
  }
  nrm = normalize(cross(tz, tx));
  return o;
}
`;

export function waveUniformValues() {
  return {
    waves: WAVES.map((w) => [w.dx, w.dz, w.k, w.amp]),
    w: WAVES.map((w) => w.w),
  };
}
