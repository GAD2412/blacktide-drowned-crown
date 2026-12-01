// Painted textures, drawn at load time on canvases: planking, deck boards, sailcloth,
// house flags and the stern gallery. Every mark is our own; nothing is loaded from disk.

import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function tex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export const LIVERIES = {
  player: { band: '#2e2521', trim: '#c99a52', stripe: '#a8392f', wood: '#6a4a30', below: '#3b1d17', sail: '#2b2826', sailInk: '#c8402f', flag: '#141110', flagInk: '#e8d5aa' },
  navy: { band: '#1d3a52', trim: '#d9b24c', stripe: '#e8d5aa', wood: '#5a3e26', below: '#6b4a2a', sail: '#efe6d0', sailInk: '#c4512a', flag: '#c4512a', flagInk: '#f3d27a' },
  merchant: { band: '#46552f', trim: '#c9a25a', stripe: '#d8c79b', wood: '#7a5634', below: '#5d3a22', sail: '#efe2c2', sailInk: '#6f7f3e', flag: '#3f6b4c', flagInk: '#efe3c0' },
  pirate: { band: '#3a1714', trim: '#d9b24c', stripe: '#e8d5aa', wood: '#5a3426', below: '#2a1210', sail: '#8f2a22', sailInk: '#141110', flag: '#8f2a22', flagInk: '#141110' },
  ghost: { band: '#1d2a2a', trim: '#6fb7a8', stripe: '#9fd8c8', wood: '#2e3634', below: '#141c1c', sail: '#5f8f86', sailInk: '#4fe0c0', flag: '#1a2424', flagInk: '#7ff0d6' },
};

/** Hull planking: v runs keel (0) to gunwale (1). Paint bands, wales and plank seams. */
export function hullTexture(livery, seed = 1) {
  const [c, g] = canvas(1024, 512);
  const r = rng(seed);
  g.fillStyle = livery.wood;
  g.fillRect(0, 0, 1024, 512);
  // planks: strakes of slightly varied tone with staggered butt joints
  const strakes = 22;
  for (let i = 0; i < strakes; i++) {
    const y0 = (i / strakes) * 512;
    const h = 512 / strakes;
    let x = -r() * 200;
    while (x < 1024) {
      const w = 140 + r() * 160;
      const l = 0.85 + r() * 0.3;
      g.fillStyle = shade(livery.wood, l);
      g.fillRect(x, y0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x, y0, 1.5, h);
      x += w;
    }
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(0, y0, 1024, 1.6);
    g.fillStyle = 'rgba(255,240,200,0.06)';
    g.fillRect(0, y0 + 2, 1024, 1);
  }
  // grain streaks
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`;
    g.fillRect(r() * 1024, r() * 512, 20 + r() * 60, 1);
  }
  // painted upper works (texture y=0 is the gunwale because canvas y grows downwards and v flips)
  const band = (y, h, color, alpha = 0.92) => {
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fillRect(0, y, 1024, h);
    g.globalAlpha = 1;
  };
  band(0, 44, livery.band);
  band(44, 10, livery.trim);
  band(54, 70, livery.band, 0.85);
  band(124, 12, livery.stripe);
  band(136, 14, '#120d0a', 0.9); // main wale
  // repaint seams over the paint so planking reads through
  for (let i = 0; i < 7; i++) {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, (i * 512) / strakes, 1024, 1.2);
  }
  // weathering: salt streaks running down from the gunwale
  for (let i = 0; i < 140; i++) {
    const x = r() * 1024;
    const grad = g.createLinearGradient(0, 0, 0, 220);
    grad.addColorStop(0, 'rgba(240,235,220,0.10)');
    grad.addColorStop(1, 'rgba(240,235,220,0)');
    g.fillStyle = grad;
    g.fillRect(x, 0, 2 + r() * 3, 120 + r() * 120);
  }
  return tex(c, true);
}

export function deckTexture(seed = 2) {
  const [c, g] = canvas(512, 512);
  const r = rng(seed);
  g.fillStyle = '#8a6a48';
  g.fillRect(0, 0, 512, 512);
  const boards = 16;
  for (let i = 0; i < boards; i++) {
    const x0 = (i / boards) * 512;
    let y = -r() * 120;
    while (y < 512) {
      const h = 90 + r() * 140;
      g.fillStyle = shade('#8a6a48', 0.82 + r() * 0.3);
      g.fillRect(x0, y, 512 / boards, h);
      g.fillStyle = 'rgba(30,18,8,0.5)';
      g.fillRect(x0, y, 512 / boards, 1.4);
      y += h;
    }
    g.fillStyle = 'rgba(20,12,6,0.75)';
    g.fillRect(x0, 0, 1.6, 512);
  }
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(40,25,10,${r() * 0.12})`;
    g.fillRect(r() * 512, r() * 512, 1, 10 + r() * 30);
  }
  return tex(c, true);
}

/** Sailcloth: cloths with stitched seams, a reef band and its points, corner patches, mends,
 * weathering streaks, the bolt rope, the house emblem and (for the ghost) rot and holes. Dark
 * canvas gets pale seams so the black sails keep their detail in shadow. */
export function sailTexture(livery, emblem, tattered = false, seed = 3) {
  const S = 512;
  const [c, g] = canvas(S, S);
  const r = rng(seed);
  const dark = parseInt(livery.sail.slice(1, 3), 16) < 0x80;
  g.fillStyle = livery.sail;
  g.fillRect(0, 0, S, S);
  const seamHi = dark ? 'rgba(200,185,160,0.22)' : 'rgba(255,255,255,0.25)';
  const seamLo = dark ? 'rgba(0,0,0,0.45)' : 'rgba(60,45,30,0.16)';
  const cloths = 12;
  for (let i = 0; i < cloths; i++) {
    const x = (i / cloths) * S;
    g.fillStyle = `rgba(${dark ? '255,240,220' : '120,100,70'},${0.015 + r() * 0.04})`;
    g.fillRect(x, 0, S / cloths, S);
    g.fillStyle = seamLo;
    g.fillRect(x, 0, 2, S);
    g.fillStyle = seamHi;
    g.fillRect(x + 3, 0, 1, S);
    g.fillRect(x - 3, 0, 1, S);
  }
  // fibre noise
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 4 + r() * 14);
  }
  // reef bands with their points
  for (const y of [S * 0.24, S * 0.44]) {
    g.fillStyle = seamLo;
    g.fillRect(0, y, S, 5);
    g.fillStyle = seamHi;
    g.fillRect(0, y + 6, S, 1);
    g.fillStyle = dark ? 'rgba(215,200,170,0.55)' : 'rgba(80,60,40,0.5)';
    for (let x = 14; x < S; x += 26) g.fillRect(x, y - 3, 2, 12);
  }
  // reinforcing patches at the clews and earrings
  g.fillStyle = dark ? 'rgba(255,240,220,0.06)' : 'rgba(110,90,60,0.12)';
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [S, 0, -1, 1], [0, S, 1, -1], [S, S, -1, -1]]) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + sx * 70, y);
    g.lineTo(x, y + sy * 70);
    g.fill();
  }
  // mends: cloth patches stitched in by the sailmaker
  for (let i = 0; i < 5; i++) {
    const x = r() * (S - 60), y = 60 + r() * (S - 140), w = 24 + r() * 40, h = 20 + r() * 34;
    g.fillStyle = dark ? `rgba(255,235,210,${0.05 + r() * 0.05})` : `rgba(140,110,70,${0.08 + r() * 0.08})`;
    g.fillRect(x, y, w, h);
    g.strokeStyle = seamHi;
    g.lineWidth = 1;
    g.setLineDash([3, 3]);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    g.setLineDash([]);
  }
  // weather streaks running down from the yard
  for (let i = 0; i < 14; i++) {
    const x = r() * S;
    const grad = g.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.4 + r() * 0.3, `rgba(${dark ? '160,150,130' : '70,55,35'},${0.05 + r() * 0.06})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x, 0, 4 + r() * 10, S);
  }
  // bolt rope edge
  g.strokeStyle = dark ? 'rgba(120,100,80,0.8)' : 'rgba(40,28,18,0.6)';
  g.lineWidth = 7;
  g.strokeRect(3, 3, S - 6, S - 6);
  if (emblem) drawEmblem(g, emblem, livery.sailInk, S / 2, S * 0.56, S * 0.34);
  // grime towards the foot
  const grad = g.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, 'rgba(0,0,0,0.12)');
  grad.addColorStop(0.15, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(40,30,20,0.28)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  if (tattered) {
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 30; i++) {
      g.beginPath();
      const x = r() * S;
      const y = 80 + r() * (S - 80);
      g.ellipse(x, y, 8 + r() * 36, 6 + r() * 24, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // ragged foot and torn vertical rents
    for (let x = 0; x < S; x += 14) g.fillRect(x, S * 0.88 + r() * S * 0.12, 14, 80);
    for (let i = 0; i < 4; i++) {
      const x = r() * S;
      g.beginPath();
      g.moveTo(x, S);
      g.lineTo(x + 10, S * (0.4 + r() * 0.3));
      g.lineTo(x + 22, S);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }
  return tex(c);
}

export function flagTexture(livery, emblem) {
  const [c, g] = canvas(256, 160);
  g.fillStyle = livery.flag;
  g.fillRect(0, 0, 256, 160);
  if (emblem === 'stripes') {
    g.fillStyle = livery.flagInk;
    for (let i = 0; i < 5; i += 2) g.fillRect(0, i * 32, 256, 32);
  } else drawEmblem(g, emblem, livery.flagInk, 128, 82, 52);
  return tex(c);
}

/** House marks, all original: the Blacktide's crown sinking into a wave, the navy's ember sun, the ghost's broken crown. */
function drawEmblem(g, kind, color, cx, cy, s) {
  g.save();
  g.translate(cx, cy);
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineWidth = s * 0.09;
  g.lineCap = 'round';
  if (kind === 'blacktide' || kind === 'ghost') {
    // crown
    g.beginPath();
    g.moveTo(-s * 0.55, -s * 0.05);
    g.lineTo(-s * 0.6, -s * 0.62);
    g.lineTo(-s * 0.3, -s * 0.3);
    g.lineTo(0, -s * 0.78);
    g.lineTo(s * 0.3, -s * 0.3);
    g.lineTo(s * 0.6, -s * 0.62);
    g.lineTo(s * 0.55, -s * 0.05);
    g.closePath();
    if (kind === 'ghost') g.stroke();
    else g.fill();
    // waves swallowing it
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      const y = s * (0.08 + k * 0.24);
      g.moveTo(-s * 0.9, y);
      for (let x = -0.9; x <= 0.9; x += 0.3) g.quadraticCurveTo(s * (x + 0.075), y - s * 0.2, s * (x + 0.15), y);
      g.stroke();
    }
  } else if (kind === 'ember') {
    g.beginPath();
    g.arc(0, 0, s * 0.32, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42);
      g.lineTo(Math.cos(a) * s * (i % 2 ? 0.62 : 0.78), Math.sin(a) * s * (i % 2 ? 0.62 : 0.78));
      g.stroke();
    }
  } else if (kind === 'blades') {
    // two cutlasses crossed under a star
    for (const sgn of [-1, 1]) {
      g.save();
      g.rotate(sgn * 0.75);
      g.beginPath();
      g.moveTo(0, -s * 0.8);
      g.quadraticCurveTo(s * 0.14 * sgn, 0, 0, s * 0.55);
      g.stroke();
      g.fillRect(-s * 0.22, s * 0.5, s * 0.44, s * 0.08);
      g.restore();
    }
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? s * 0.08 : s * 0.2;
      g.lineTo(Math.cos(a) * r, -s * 0.78 + Math.sin(a) * r);
    }
    g.fill();
  } else if (kind === 'kraken') {
    // a round head and six curling arms
    g.beginPath();
    g.ellipse(0, -s * 0.35, s * 0.3, s * 0.36, 0, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 6; i++) {
      const x0 = -s * 0.28 + i * s * 0.112;
      const dir = i < 3 ? -1 : 1;
      g.beginPath();
      g.moveTo(x0, -s * 0.1);
      g.bezierCurveTo(x0 + dir * s * 0.1, s * 0.3, x0 + dir * s * 0.55, s * 0.35, x0 + dir * s * 0.45, s * 0.1);
      g.stroke();
    }
  } else if (kind === 'hourglass') {
    g.beginPath();
    g.moveTo(-s * 0.4, -s * 0.7); g.lineTo(s * 0.4, -s * 0.7); g.lineTo(0, 0); g.lineTo(s * 0.4, s * 0.7); g.lineTo(-s * 0.4, s * 0.7); g.lineTo(0, 0);
    g.closePath();
    g.stroke();
    g.beginPath(); g.moveTo(-s * 0.2, s * 0.68); g.lineTo(0, s * 0.3); g.lineTo(s * 0.2, s * 0.68); g.fill();
    g.fillRect(-s * 0.5, -s * 0.78, s, s * 0.08);
    g.fillRect(-s * 0.5, s * 0.7, s, s * 0.08);
  } else if (kind === 'wren') {
    g.beginPath();
    g.ellipse(0, 0, s * 0.5, s * 0.28, -0.3, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(s * 0.35, -s * 0.2);
    g.lineTo(s * 0.8, -s * 0.5);
    g.lineTo(s * 0.5, 0);
    g.fill();
  }
  g.restore();
}

/** The stern gallery: a row of lit windows under carved trim. */
export function sternTexture(livery, glow = '#ffcf7a') {
  const [c, g] = canvas(256, 128);
  g.fillStyle = livery.band;
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = livery.trim;
  g.fillRect(0, 0, 256, 8);
  g.fillRect(0, 84, 256, 6);
  g.fillRect(0, 120, 256, 8);
  for (let i = 0; i < 5; i++) {
    const x = 22 + i * 44;
    g.fillStyle = '#100a06';
    g.fillRect(x - 2, 22, 32, 54);
    g.fillStyle = glow;
    g.fillRect(x, 24, 28, 50);
    g.fillStyle = '#100a06';
    g.fillRect(x + 13, 24, 2, 50);
    g.fillRect(x, 48, 28, 2);
  }
  g.fillStyle = livery.trim;
  g.font = 'bold 16px Georgia, serif';
  g.textAlign = 'center';
  return tex(c);
}

export function sternEmissive(glow = '#ffcf7a') {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 5; i++) {
    g.fillStyle = glow;
    g.fillRect(22 + i * 44, 24, 28, 50);
  }
  return tex(c);
}

export function shade(hex, l) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * l)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Soft round sprite for smoke, spray and foam particles. */
export function puffTexture() {
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}
