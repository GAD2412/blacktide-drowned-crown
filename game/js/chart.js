// The navigator's instruments, drawn on 2D canvases: the brass helm compass (bow-up, with the
// wind vane and the weather-gauge bezel) and the inked chart of the isles (north-up).
// Chart frame: north is +z; with the camera astern, +x lies to port, so east is -x.

import { ISLANDS, PORT_POINTS, CROWN_MONUMENT } from './isles.js';
import { WORLD } from './config.js';

const INK = '#2a1d12';
const PARCH = '#e8d5aa';

function islandOutline(isl, steps = 48) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wob = 1 + 0.16 * Math.sin(a * 3 + isl.seed) + 0.09 * Math.sin(a * 7 + isl.seed * 2);
    pts.push([isl.x + Math.cos(a) * isl.radius * wob, isl.z + Math.sin(a) * isl.radius * wob]);
  }
  return pts;
}

/** Paint the whole chart once; the corner view crops it around the ship. */
export function paintChart(size = 1400, labels = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const k = size / WORLD.size;
  const X = (x) => size / 2 - x * k;
  const Y = (z) => size / 2 - z * k;
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.75);
  grad.addColorStop(0, '#efdfb6');
  grad.addColorStop(1, '#c9ab70');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  // rhumb lines from two compass points
  g.strokeStyle = 'rgba(42,29,18,0.16)';
  g.lineWidth = 1;
  for (const [cx, cz] of [[0, 0], [-700, 700]]) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.beginPath();
      g.moveTo(X(cx), Y(cz));
      g.lineTo(X(cx) + Math.cos(a) * size, Y(cz) + Math.sin(a) * size);
      g.stroke();
    }
  }
  // the Drowned Reach, shaded
  g.fillStyle = 'rgba(16,60,76,0.12)';
  g.fillRect(0, 0, size, Y(720));
  g.font = `italic ${Math.round(size * 0.026)}px Georgia, serif`;
  g.fillStyle = 'rgba(16,60,76,0.7)';
  g.textAlign = 'center';
  if (labels) {
    g.fillText('The Drowned Reach', size / 2, Y(1080));
    g.fillText('Emerald Shoals', X(560), Y(120));
    g.fillText('Shattered Reef', X(-760), Y(-30));
  }
  // soundings
  g.font = `${Math.round(size * 0.011)}px Georgia, serif`;
  g.fillStyle = 'rgba(42,29,18,0.4)';
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) g.fillText(String(4 + Math.floor(r() * 30)), r() * size, r() * size);
  // islands: shallows wash, coastline, hatching
  for (const isl of ISLANDS) {
    const pts = islandOutline(isl);
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
    g.closePath();
    g.save();
    g.strokeStyle = 'rgba(41,156,156,0.35)';
    g.lineWidth = isl.shelf * k * 0.9;
    g.stroke();
    g.restore();
    g.fillStyle = isl.style === 'volcanic' ? '#b99a68' : '#d9bd82';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.stroke();
    g.save();
    g.clip();
    g.strokeStyle = 'rgba(42,29,18,0.25)';
    g.lineWidth = 1;
    for (let h = -size; h < size; h += 6) {
      g.beginPath();
      g.moveTo(X(isl.x) + h, Y(isl.z) - 80);
      g.lineTo(X(isl.x) + h + 80, Y(isl.z) + 80);
      g.stroke();
    }
    g.restore();
    g.fillStyle = INK;
    g.font = `italic ${Math.round(size * 0.015)}px Georgia, serif`;
    g.fillText(isl.name, X(isl.x), Y(isl.z) + isl.radius * k + size * 0.02);
  }
  // harbour anchor and the stone crown
  g.font = `${Math.round(size * 0.022)}px Georgia, serif`;
  for (const pp of Object.values(PORT_POINTS)) g.fillText('⚓', X(pp.x), Y(pp.z) + 6);
  g.strokeStyle = 'rgba(16,60,76,0.9)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(X(CROWN_MONUMENT.x), Y(CROWN_MONUMENT.z), 8, 0, Math.PI * 2);
  g.stroke();
  // border
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.strokeRect(8, 8, size - 16, size - 16);
  g.lineWidth = 1.5;
  g.strokeRect(18, 18, size - 36, size - 36);
  return { canvas: c, X, Y, k };
}

/**
 * Draw the chart into `out`. full = whole isles; otherwise a 900 m window around the ship.
 * marks: [{x, z, kind: 'player'|'foe'|'struck'|'goal', heading}]
 */
export function drawChart(out, base, marks, cx, cz, full, t) {
  const g = out.getContext('2d');
  const W = out.width;
  g.clearRect(0, 0, W, W);
  g.save();
  // deckled paper edge
  g.beginPath();
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const rr = W * 0.5 - 4 - ((i * 37) % 7);
    const x = W / 2 + Math.cos(a) * rr * 1.2, y = W / 2 + Math.sin(a) * rr * 1.2;
    i ? g.lineTo(Math.max(3, Math.min(W - 3, x)), Math.max(3, Math.min(W - 3, y))) : g.moveTo(x, y);
  }
  g.closePath();
  g.clip();
  const span = full ? base.canvas.width : 900 * base.k;
  const sx = full ? 0 : base.X(cx) - span / 2;
  const sy = full ? 0 : base.Y(cz) - span / 2;
  g.fillStyle = PARCH;
  g.fillRect(0, 0, W, W);
  g.drawImage(base.canvas, sx, sy, span, span, 0, 0, W, W);
  const s = W / span;
  const P = (x, z) => [(base.X(x) - sx) * s, (base.Y(z) - sy) * s];
  for (const m of marks) {
    const [x, y] = P(m.x, m.z);
    if (x < -10 || y < -10 || x > W + 10 || y > W + 10) continue;
    g.save();
    g.translate(x, y);
    if (m.kind === 'goal') {
      g.strokeStyle = '#9f342e';
      g.lineWidth = 3;
      const r = 7 + Math.sin(t * 4) * 1.5;
      g.beginPath();
      g.moveTo(-r, -r); g.lineTo(r, r); g.moveTo(r, -r); g.lineTo(-r, r);
      g.stroke();
    } else {
      // chart heading: world heading h points along (sin h, cos h); on paper x flips
      g.rotate(-m.heading);
      const big = m.kind === 'player' ? 1.25 : 1;
      g.fillStyle = m.kind === 'player' ? '#9f342e' : m.kind === 'struck' ? 'rgba(42,29,18,0.4)' : INK;
      g.beginPath();
      g.moveTo(0, -9 * big);
      g.lineTo(5 * big, 7 * big);
      g.lineTo(0, 4 * big);
      g.lineTo(-5 * big, 7 * big);
      g.closePath();
      g.fill();
    }
    g.restore();
  }
  // north arrow
  g.fillStyle = INK;
  g.font = 'bold 14px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('N', W - 22, 30);
  g.beginPath();
  g.moveTo(W - 22, 34); g.lineTo(W - 27, 48); g.lineTo(W - 17, 48);
  g.fill();
  g.restore();
}

/**
 * The helm compass, bow-up. The rose turns as the ship turns; the vane shows where the wind
 * comes FROM; the bezel fills sea-green while the ship holds the weather gauge.
 */
export function drawCompass(cv, heading, windDir, gauge, rakingReady, foeGauge) {
  const g = cv.getContext('2d');
  const W = cv.width, C = W / 2;
  g.clearRect(0, 0, W, W);
  // brass bezel
  const brass = g.createRadialGradient(C - 20, C - 30, 10, C, C, C);
  brass.addColorStop(0, '#f2d79a');
  brass.addColorStop(0.6, '#bd904f');
  brass.addColorStop(1, '#6b4a22');
  g.fillStyle = brass;
  g.beginPath(); g.arc(C, C, C - 4, 0, Math.PI * 2); g.fill();
  // gauge bezel
  g.lineWidth = 9;
  g.strokeStyle = 'rgba(20,30,28,0.55)';
  g.beginPath(); g.arc(C, C, C - 12, 0, Math.PI * 2); g.stroke();
  if (gauge > 0) {
    g.strokeStyle = rakingReady ? '#5ef0d0' : '#2fb3a0';
    g.beginPath(); g.arc(C, C, C - 12, -Math.PI / 2, -Math.PI / 2 + gauge * Math.PI * 2); g.stroke();
  }
  if (foeGauge > 0.05) {
    g.lineWidth = 3;
    g.strokeStyle = '#ff5a3a';
    g.beginPath(); g.arc(C, C, C - 19, -Math.PI / 2, -Math.PI / 2 - foeGauge * Math.PI * 2, true); g.stroke();
  }
  // card
  g.fillStyle = '#efe0bb';
  g.beginPath(); g.arc(C, C, C - 22, 0, Math.PI * 2); g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1;
  g.stroke();
  g.save();
  g.translate(C, C);
  // world direction a appears at screen angle (a - heading), positive to port (left)
  const screen = (a) => -(a - heading);
  g.rotate(screen(0));
  for (let i = 0; i < 32; i++) {
    g.save();
    g.rotate((i / 32) * Math.PI * 2);
    g.fillStyle = INK;
    const long = i % 8 === 0, mid = i % 4 === 0;
    g.fillRect(-0.8, -(C - 24), 1.6, long ? 12 : mid ? 8 : 4);
    g.restore();
  }
  // the rose: north star point in red
  for (let i = 0; i < 8; i++) {
    g.save();
    g.rotate((i / 8) * Math.PI * 2);
    const len = i % 2 ? C * 0.34 : C * 0.56;
    g.fillStyle = i === 0 ? '#9f342e' : i % 2 ? '#8a6f45' : INK;
    g.beginPath(); g.moveTo(0, -len); g.lineTo(7, 0); g.lineTo(-7, 0); g.closePath(); g.fill();
    g.restore();
  }
  g.font = 'bold 15px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // chart convention: east is -x, i.e. a quarter-turn to starboard of north on this card
  [['N', 0], ['W', Math.PI / 2], ['S', Math.PI], ['E', -Math.PI / 2]].forEach(([l, a]) => {
    const x = -Math.sin(a) * (C - 44), y = -Math.cos(a) * (C - 44);
    g.fillStyle = l === 'N' ? '#9f342e' : INK;
    g.fillText(l, x, y);
  });
  g.restore();
  // wind vane: arrow from the windward rim towards the centre
  g.save();
  g.translate(C, C);
  g.rotate(screen(windDir + Math.PI));
  g.strokeStyle = '#103c4c';
  g.fillStyle = '#103c4c';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, -(C - 26)); g.lineTo(0, -C * 0.25); g.stroke();
  g.beginPath(); g.moveTo(0, -C * 0.18); g.lineTo(-9, -C * 0.34); g.lineTo(9, -C * 0.34); g.closePath(); g.fill();
  for (let k = 0; k < 3; k++) {
    g.beginPath(); g.moveTo(0, -(C - 30) + k * 8); g.lineTo(-8, -(C - 38) + k * 8); g.moveTo(0, -(C - 30) + k * 8); g.lineTo(8, -(C - 38) + k * 8); g.stroke();
  }
  g.restore();
  // lubber line: the ship, bow up
  g.fillStyle = '#9f342e';
  g.beginPath(); g.moveTo(C, 20); g.lineTo(C - 8, 4); g.lineTo(C + 8, 4); g.closePath(); g.fill();
  g.fillStyle = 'rgba(42,29,18,0.85)';
  g.beginPath();
  g.ellipse(C, C, 6, 15, 0, 0, Math.PI * 2);
  g.fill();
}
