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
  player: { band: '#231c19', trim: '#bd904f', stripe: '#9f342e', wood: '#4a3626', below: '#3b1d17', sail: '#5b524b', sailInk: '#b23a2f', flag: '#141110', flagInk: '#e8d5aa' },
  navy: { band: '#1d3a52', trim: '#d9b24c', stripe: '#e8d5aa', wood: '#5a3e26', below: '#6b4a2a', sail: '#efe6d0', sailInk: '#c4512a', flag: '#c4512a', flagInk: '#f3d27a' },
  merchant: { band: '#46552f', trim: '#c9a25a', stripe: '#d8c79b', wood: '#7a5634', below: '#5d3a22', sail: '#d8c39a', sailInk: '#6f7f3e', flag: '#3f6b4c', flagInk: '#efe3c0' },
  ghost: { band: '#2b3a3a', trim: '#6fb7a8', stripe: '#9fd8c8', wood: '#3b4240', below: '#202a2a', sail: '#9fb3ad', sailInk: '#4fe0c0', flag: '#1a2424', flagInk: '#7ff0d6' },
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

/** Sailcloth: vertical cloths, a reef band, the house emblem, wear and (for the ghost) holes. */
export function sailTexture(livery, emblem, tattered = false, seed = 3) {
  const [c, g] = canvas(256, 256);
  const r = rng(seed);
  g.fillStyle = livery.sail;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`;
    g.fillRect(i * 25.6, 0, 1.4, 256);
    g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.03})`;
    g.fillRect(i * 25.6 + 2, 0, 8, 256);
  }
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(0, 60, 256, 2);
  g.fillRect(0, 110, 256, 2);
  // bolt rope edge
  g.strokeStyle = 'rgba(40,28,18,0.6)';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 252, 252);
  if (emblem) drawEmblem(g, emblem, livery.sailInk, 128, 140, 62);
  // grime towards the foot
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(40,30,20,0.25)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  if (tattered) {
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) {
      g.beginPath();
      const x = r() * 256;
      const y = 40 + r() * 216;
      g.ellipse(x, y, 4 + r() * 18, 3 + r() * 12, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // ragged foot
    for (let x = 0; x < 256; x += 8) {
      g.fillRect(x, 230 + r() * 26, 8, 40);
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
