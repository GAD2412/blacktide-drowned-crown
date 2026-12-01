// The World Atlas (M): the whole chart unrolled, inked over with what the voyage has learned:
// the three waters and who holds them, the Guild's sea lane, harbours, discovered sites and the
// ones still rumoured, contract marks, dangerous water, sails seen and the Blacktide's own track.

import { SITES, TRADE_ROUTE, PORT_POINTS, CROWN_MONUMENT } from './isles.js';
import { CONTRACTS } from './trade.js';

const INK = '#2a1d12';
const RED = '#9f342e';

/** Faction waters: [faction colour, centre x, z, radius, label]. */
const WATERS = [
  ['rgba(63,107,76,0.16)', -60, -60, 420, 'Guild waters'],
  ['rgba(196,81,42,0.15)', -200, -760, 420, 'Admiralty waters'],
  ['rgba(107,42,42,0.17)', 820, 560, 330, 'Brethren waters'],
];

const REGIONS = [
  ['The Emerald Shoals', 380, 40, 0.03],
  ['The Ember Strait', 300, -1010, 0.03],
  ['The Drowned Reach', 60, 880, 0.034],
];

function icon(g, kind, x, y, s, known) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = known ? INK : 'rgba(42,29,18,0.45)';
  g.fillStyle = known ? INK : 'rgba(42,29,18,0.45)';
  g.lineWidth = 2;
  if (!known) {
    g.font = `bold ${s * 1.4}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', 0, 0);
    g.restore();
    return;
  }
  if (kind === 'port') {
    g.beginPath(); g.arc(0, -s * 0.55, s * 0.22, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(0, -s * 0.33); g.lineTo(0, s * 0.6); g.moveTo(-s * 0.4, -s * 0.1); g.lineTo(s * 0.4, -s * 0.1); g.stroke();
    g.beginPath(); g.arc(0, s * 0.1, s * 0.55, 0.3, Math.PI - 0.3); g.stroke();
  } else if (kind === 'fort') {
    g.fillStyle = '#c4512a';
    g.fillRect(-s * 0.6, -s * 0.3, s * 1.2, s * 0.8);
    g.fillRect(-s * 0.6, -s * 0.6, s * 0.3, s * 0.35); g.fillRect(-s * 0.15, -s * 0.6, s * 0.3, s * 0.35); g.fillRect(s * 0.3, -s * 0.6, s * 0.3, s * 0.35);
  } else if (kind === 'wreck') {
    g.beginPath(); g.moveTo(-s * 0.7, 0); g.quadraticCurveTo(0, s * 0.7, s * 0.7, 0); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(s * 0.1, 0); g.lineTo(-s * 0.3, -s * 0.8); g.stroke();
  } else if (kind === 'vent') {
    for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(k * s * 0.4, s * 0.5); g.bezierCurveTo(k * s * 0.4 - s * 0.3, 0, k * s * 0.4 + s * 0.3, -s * 0.2, k * s * 0.4, -s * 0.7); g.stroke(); }
  } else if (kind === 'reef') {
    for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(-s * 0.5 + k * s * 0.33, 0, s * 0.18, Math.PI, 0); g.stroke(); }
  } else if (kind === 'light') {
    g.beginPath(); g.moveTo(-s * 0.25, s * 0.6); g.lineTo(-s * 0.15, -s * 0.4); g.lineTo(s * 0.15, -s * 0.4); g.lineTo(s * 0.25, s * 0.6); g.closePath(); g.stroke();
    for (const a of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(0, -s * 0.55); g.lineTo(Math.sin(a) * s, -s * 0.55 - Math.cos(a) * s * 0.6); g.stroke(); }
  } else if (kind === 'ruin') {
    for (const k of [-1, 0, 1]) g.fillRect(k * s * 0.4 - s * 0.08, -s * 0.5 + (k === 0 ? 0 : s * 0.25), s * 0.16, s * (k === 0 ? 1 : 0.75));
    g.fillRect(-s * 0.6, -s * 0.6, s * 0.9, s * 0.14);
  } else if (kind === 'crown') {
    g.strokeStyle = '#1f8f78';
    g.beginPath(); g.moveTo(-s * 0.6, s * 0.4); g.lineTo(-s * 0.7, -s * 0.4); g.lineTo(-s * 0.3, 0); g.lineTo(0, -s * 0.6); g.lineTo(s * 0.3, 0); g.lineTo(s * 0.7, -s * 0.4); g.lineTo(s * 0.6, s * 0.4); g.closePath(); g.stroke();
  }
  g.restore();
}

/**
 * Paint the Atlas into `out`. st: { base, track, found, ships:[{x,z,heading,kind}], player,
 * contracts (active ids), reachOpen, goal, t }.
 */
export function drawAtlas(out, st) {
  const g = out.getContext('2d');
  const W = out.width, H = out.height;
  const base = st.base;
  const s = Math.min(W, H) / base.canvas.width;
  const ox = (W - base.canvas.width * s) / 2, oy = (H - base.canvas.height * s) / 2;
  const P = (x, z) => [ox + base.X(x) * s, oy + base.Y(z) * s];
  const R = (m) => m * base.k * s;
  g.clearRect(0, 0, W, W);
  g.drawImage(base.canvas, ox, oy, base.canvas.width * s, base.canvas.height * s);

  // who holds which water
  for (const [col, x, z, r, label] of WATERS) {
    const [cx, cy] = P(x, z);
    const grad = g.createRadialGradient(cx, cy, R(r) * 0.2, cx, cy, R(r));
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(cx, cy, R(r), 0, 7); g.fill();
    g.save();
    g.setLineDash([3, 6]);
    g.strokeStyle = col.replace(/0\.1\d\)/, '0.6)');
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy, R(r) * 0.92, 0, 7); g.stroke();
    g.restore();
    g.font = `italic ${Math.round(W * 0.014)}px Georgia, serif`;
    g.fillStyle = col.replace(/0\.1\d\)/, '0.95)');
    g.textAlign = 'center';
    g.fillText(label, cx, cy - R(r) * 0.92 + W * 0.022);
  }

  // dangerous water: the reef's hatching and the fog wall of the Reach
  g.save();
  g.strokeStyle = 'rgba(159,52,46,0.55)';
  g.lineWidth = 1.2;
  {
    const [cx, cy] = P(-760, 120);
    g.beginPath(); g.arc(cx, cy, R(190), 0, 7); g.clip();
    for (let h = -200; h < 200; h += 7) { g.beginPath(); g.moveTo(cx + h, cy - 200); g.lineTo(cx + h + 200, cy + 200); g.stroke(); }
  }
  g.restore();
  {
    const [, fy] = P(0, 760);
    g.save();
    g.fillStyle = st.reachOpen ? 'rgba(31,143,120,0.10)' : 'rgba(40,50,56,0.28)';
    g.fillRect(ox, oy, base.canvas.width * s, fy - oy);
    g.setLineDash([10, 6]);
    g.strokeStyle = st.reachOpen ? 'rgba(31,143,120,0.8)' : RED;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(ox + 20, fy); g.lineTo(ox + base.canvas.width * s - 20, fy); g.stroke();
    g.font = `italic ${Math.round(W * 0.014)}px Georgia, serif`;
    g.fillStyle = st.reachOpen ? '#1f6f60' : RED;
    g.textAlign = 'right';
    g.fillText(st.reachOpen ? 'The fog has parted' : 'Fog wall: the Reach opens to a whole chart', ox + base.canvas.width * s - 30, fy - 8);
    g.restore();
  }

  // the Guild's sea lane
  g.save();
  g.setLineDash([2, 7]);
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(63,107,76,0.9)';
  g.lineWidth = 3;
  g.beginPath();
  TRADE_ROUTE.forEach((p, i) => { const [x, y] = P(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.stroke();
  const [mx, my] = P(TRADE_ROUTE[2].x, TRADE_ROUTE[2].z);
  g.font = `italic ${Math.round(W * 0.013)}px Georgia, serif`;
  g.fillStyle = 'rgba(46,80,56,1)';
  g.textAlign = 'center';
  g.fillText('Guild convoy lane', mx + W * 0.02, my + W * 0.03);
  g.restore();

  // region names
  for (const [name, x, z, size] of REGIONS) {
    const [cx, cy] = P(x, z);
    g.font = `${Math.round(W * size)}px Georgia, serif`;
    g.fillStyle = 'rgba(16,60,76,0.8)';
    g.textAlign = 'center';
    g.save();
    g.letterSpacing = '4px';
    g.fillText(name.toUpperCase(), cx, cy);
    g.restore();
  }

  // the black tide where ships went down
  for (const pool of st.tide ?? []) {
    const [x, y] = P(pool.x, pool.z);
    g.fillStyle = 'rgba(8,24,22,0.78)';
    g.strokeStyle = 'rgba(40,200,170,0.9)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, Math.max(3, R(pool.r)), 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  // the track the Blacktide has sailed
  if (st.track.length > 1) {
    g.save();
    g.strokeStyle = 'rgba(159,52,46,0.75)';
    g.lineWidth = 2;
    g.setLineDash([6, 4]);
    g.beginPath();
    st.track.forEach((p, i) => { const [x, y] = P(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
    g.restore();
  }

  // sites: inked when discovered, a question mark while only rumoured
  const isz = W * 0.022;
  for (const site of SITES) {
    const known = st.found.has(site.id);
    const [x, y] = P(site.x, site.z);
    const off = site.icon === 'port' ? [0, -R(90)] : [0, 0];
    icon(g, site.icon, x + off[0], y + off[1], isz, known);
    g.font = `${known ? 'bold ' : 'italic '}${Math.round(W * 0.0135)}px Georgia, serif`;
    g.fillStyle = known ? INK : 'rgba(42,29,18,0.5)';
    g.textAlign = 'center';
    g.fillText(known ? site.name : 'unknown', x + off[0], y + off[1] - isz * 0.85);
  }

  // contract marks
  for (const id of st.contracts) {
    const c = CONTRACTS.find((k) => k.id === id);
    let at = null;
    if (c.kind === 'visit') at = SITES.find((x) => x.id === c.site);
    if (c.kind === 'deliver') at = PORT_POINTS[c.to];
    if (c.kind === 'sink' && c.target === 'pirate') at = { x: 520, z: -640 };
    if (!at) continue;
    const [x, y] = P(at.x, at.z);
    g.save();
    g.strokeStyle = RED;
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(x, y, isz * 1.15, 0, 7); g.stroke();
    g.beginPath(); g.arc(x, y, isz * 1.4, 0, 7); g.stroke();
    g.font = `italic bold ${Math.round(W * 0.0125)}px Georgia, serif`;
    g.fillStyle = RED;
    g.textAlign = 'left';
    g.fillText(`Contract: ${c.title}`, x + isz * 1.6, y - isz * 0.4);
    g.restore();
  }

  // sails seen
  for (const sh of st.ships) {
    const [x, y] = P(sh.x, sh.z);
    g.save();
    g.translate(x, y);
    g.rotate(-sh.heading);
    g.fillStyle = sh.kind === 'ghost' ? '#1f8f78' : sh.kind === 'navy' ? '#c4512a' : sh.kind === 'pirate' ? '#6b2a2a' : sh.kind === 'struck' ? 'rgba(42,29,18,0.4)' : '#3f6b4c';
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 4); g.lineTo(-6, 7); g.closePath(); g.fill();
    g.restore();
    if (sh.label) {
      g.font = `${Math.round(W * 0.012)}px Georgia, serif`;
      g.fillStyle = INK;
      g.textAlign = 'left';
      g.fillText(sh.label, x + 10, y + 4);
    }
  }
  // the stone crown and the goal
  {
    const [x, y] = P(CROWN_MONUMENT.x, CROWN_MONUMENT.z);
    g.font = `italic ${Math.round(W * 0.013)}px Georgia, serif`;
    g.fillStyle = st.reachOpen ? '#1f6f60' : 'rgba(42,29,18,0.55)';
    g.textAlign = 'center';
    g.fillText(st.reachOpen ? 'Here the Crown waits' : 'Here be the Drowned Crown?', x, y - isz * 1.4);
  }
  if (st.goal) {
    const [x, y] = P(st.goal.x, st.goal.z);
    const r = isz * 0.7 + Math.sin(st.t * 4) * 2;
    g.strokeStyle = RED;
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke();
  }
  // the Blacktide
  {
    const [x, y] = P(st.player.x, st.player.z);
    g.save();
    g.translate(x, y);
    g.rotate(-st.player.heading);
    g.fillStyle = RED;
    g.strokeStyle = '#efe0bb';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -14); g.lineTo(9, 11); g.lineTo(0, 6); g.lineTo(-9, 11); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}
