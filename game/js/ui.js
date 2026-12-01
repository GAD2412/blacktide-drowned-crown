// HUD and the captain's sheets: ship state, the gun deck, the objective line, prompts and
// toasts, the ship's book (crew roles and the hold), the Saltmere ledger and the plunder choice.
// The sheets act through the same crew.js rules the simulation runs on.

import { ROLES, crewCount, reassign, reloadTime, gunsManned, gunnersNeeded, cargoWeight, cargoSpeedFactor, riggerFactor, serveRum, jettison, PORT, buy, buyRepair, buyUpgrade, lootOffers, applyLoot } from './crew.js';
import { CREW } from './config.js';
import { drawCompass, drawChart, paintChart } from './chart.js';

const $ = (id) => document.getElementById(id);
const SAIL_WORDS = ['Sails furled', 'Battle sail: topsails only', 'Plain sail: courses and topsails', 'All plain sail and the gallants'];
const ROLE_TEXT = {
  gunners: ['Gun crews', 'two hands serve each gun; short crews reload slowly'],
  riggers: ['Topmen', 'trim the canvas; more topmen, more speed and a quicker turn'],
  carpenters: ['Carpenters', 'plug shot holes from the stores, under way'],
};

// Small original line icons for the ship's book, drawn in the ink colour.
const svg = (body) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
  gunners: svg('<path d="M3 13l12-5 3 4-12 5z"/><circle cx="7" cy="18" r="2.6"/><path d="M18 12l3-1"/>'),
  riggers: svg('<path d="M12 3v18"/><path d="M6 6h12M7 13h10"/><path d="M6.5 6.5q5.5 3 0 6M17.5 6.5q-5.5 3 0 6"/>'),
  carpenters: svg('<path d="M4 20l9-9"/><rect x="11" y="4" width="9" height="5" rx="1" transform="rotate(45 15.5 6.5)"/>'),
  gold: svg('<circle cx="12" cy="12" r="7"/><path d="M12 8v8M9.5 10h4a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3h4"/>'),
  supplies: svg('<rect x="4" y="6" width="16" height="13"/><path d="M4 6l16 13M20 6L4 19"/>'),
  powder: svg('<path d="M7 5h10l1 7-1 7H7l-1-7z"/><path d="M6.5 9h11M6.5 15h11"/>'),
  rum: svg('<path d="M10 3h4v4l2 3v10H8V10l2-3z"/><path d="M8 14h8"/>'),
};

export function createUI(audio) {
  const chartBase = paintChart();
  let toastsLive = 0;
  let lastText = 0;
  const pipsPort = $('battery-port').querySelector('.pips');
  const pipsStar = $('battery-starboard').querySelector('.pips');

  function pips(el, n) {
    if (el.children.length === n) return;
    el.innerHTML = '';
    for (let i = 0; i < n; i++) el.appendChild(Object.assign(document.createElement('span'), { className: 'pip' }));
  }

  const ui = {
    showHUD(on) {
      $('hud').classList.toggle('hidden', !on);
    },
    toast(text, kind = '') {
      const li = document.createElement('li');
      li.textContent = text;
      li.className = kind;
      $('toasts').appendChild(li);
      toastsLive++;
      setTimeout(() => {
        li.remove();
        toastsLive--;
      }, 3600);
    },
    prompt(text) {
      if ($('prompt').textContent !== text) $('prompt').textContent = text;
    },
    toggleChart(on) {
      $('chart-corner').classList.toggle('unrolled', on);
    },
    /** Called every frame; text updates are throttled, instruments are redrawn each frame. */
    update(g, t) {
      const p = g.player;
      drawCompass($('compass'), p.heading, g.wind.dir, p.gauge, p.gauge >= 1, g.focusFoe?.ship.gauge ?? 0);
      const marks = [{ x: p.x, z: p.z, kind: 'player', heading: p.heading }];
      for (const e of g.enemies) if (e.ship.alive && (e.seen || g.chartFull)) marks.push({ x: e.ship.x, z: e.ship.z, kind: e.ship.struck ? 'struck' : 'foe', heading: e.ship.heading });
      if (g.goal) marks.push({ x: g.goal.x, z: g.goal.z, kind: 'goal' });
      drawChart($('chart'), chartBase, marks, p.x, p.z, g.chartFull, t);

      const rp = 1 - p.reload.port / reloadTime(p);
      const rs = 1 - p.reload.starboard / reloadTime(p);
      const n = gunsManned(p);
      pips(pipsPort, p.guns);
      pips(pipsStar, p.guns);
      [...pipsPort.children].forEach((el, i) => el.style.setProperty('--p', i < n ? `${Math.round(rp * 100)}%` : '0%'));
      [...pipsStar.children].forEach((el, i) => el.style.setProperty('--p', i < n ? `${Math.round(rs * 100)}%` : '0%'));
      $('battery-port').classList.toggle('raking', p.gauge >= 1);
      $('battery-starboard').classList.toggle('raking', p.gauge >= 1);

      if (t - lastText < 0.1) return;
      lastText = t;
      $('objective').textContent = g.objective;
      $('fragments').textContent = `Chart fragments ${g.campaign.fragments} of 3 · ${p.cargo.gold} gold`;
      const pct = (v) => `${Math.round(v * 100)}%`;
      $('hull-bar').style.width = pct(p.hull / p.hullMax);
      $('hull-num').textContent = Math.ceil(p.hull);
      $('sail-bar').style.width = pct(p.sailHealth);
      $('sail-num').textContent = pct(p.sailHealth);
      const hands = crewCount(p);
      $('crew-bar').style.width = pct(Math.min(1, hands / 30));
      $('crew-num').textContent = hands;
      $('morale-bar').style.width = pct(p.morale);
      $('morale-num').textContent = pct(p.morale);
      $('sail-set').textContent = `${SAIL_WORDS[p.sail]} · ${(p.speed * 1.944).toFixed(1)} knots`;
      $('point-of-sail').textContent = g.pointOfSail;
      for (const b of document.querySelectorAll('#ammo-rack button')) b.classList.toggle('on', b.dataset.ammo === p.ammo);
      $('powder-line').textContent = `${Math.floor(p.cargo.powder)} kegs of powder`;
      const foe = g.focusFoe;
      $('foe-card').classList.toggle('hidden', !foe);
      if (foe) {
        $('foe-name').textContent = foe.ship.name;
        $('foe-hull').style.width = pct(foe.ship.hull / foe.ship.hullMax);
        $('foe-note').textContent = foe.note;
      }
    },

    // The ship's book: crew roles and the hold.
    openCrew(p, onChange) {
      let before = null;
      let changed = '';
      const stats = () => ({ reload: reloadTime(p), manned: gunsManned(p), rig: riggerFactor(p), mend: p.crew.carpenters * CREW.repairPerCarpenter, load: cargoWeight(p) });
      const delta = (now, was, unit, better) => {
        if (was == null || Math.abs(now - was) < 0.005) return '';
        const good = better === 'down' ? now < was : now > was;
        return ` <span class="delta ${good ? 'up' : 'down'}">(was ${was.toFixed(unit === '%' ? 0 : 1)}${unit})</span>`;
      };
      const render = () => {
        const need = gunnersNeeded(p);
        const st = stats();
        const hands = (n, cls) => `<span class="hands ${cls}">${'<i></i>'.repeat(Math.max(0, n))}</span>`;
        $('crew-table').innerHTML = ROLES.map((r) => `
          <tr class="role ${changed.includes(r) ? 'changed' : ''}"><td><span class="role-name">${ICON[r]}${ROLE_TEXT[r][0]}</span></td><td class="num">${p.crew[r]}</td>
          <td class="act">${ROLES.filter((o) => o !== r).map((o) => `<button data-move="${o}:${r}" ${p.crew[o] <= 0 ? 'disabled' : ''} title="Move a hand from ${ROLE_TEXT[o][0].toLowerCase()}">+1 from ${ROLE_TEXT[o][0].split(' ').pop().toLowerCase()}</button>`).join('')}</td></tr>
          <tr class="role-note"><td colspan="3">${hands(p.crew[r], r)}${r === 'gunners' ? `<span class="guns">${Array.from({ length: p.guns }, (_, i) => `<b class="${i < st.manned ? 'on' : ''}"></b>`).join('')}</span>` : ''}<small>${ROLE_TEXT[r][1]}</small></td></tr>`).join('');
        const b = before;
        const rigPct = st.rig * 100;
        $('crew-effects').innerHTML = `Broadside reload <b>${st.reload.toFixed(1)} s</b>${delta(st.reload, b?.reload, ' s', 'down')} with ${st.manned} of ${p.guns} guns manned (${need} hands for all). Rigging at <b>${Math.round(rigPct)}%</b>${delta(rigPct, b && b.rig * 100, '%', 'up')} of best speed. Carpenters mend <b>${st.mend.toFixed(1)}</b>${delta(st.mend, b?.mend, '', 'up')} hull a second while stores last.`;
        const rows = [
          ['gold', 'Gold', 'spent in Saltmere on repairs and refits'],
          ['supplies', 'Stores', 'timber, oakum and biscuit; carpenters use them'],
          ['powder', 'Powder', 'one keg per gun per broadside'],
          ['rum', 'Rum', 'a cask all round lifts morale (R)'],
        ];
        $('cargo-table').innerHTML = rows.map(([k, label, note]) => `
          <tr class="${changed.includes(k) ? 'changed' : ''}"><td><span class="role-name">${ICON[k]}${label}</span><small>${note}</small></td><td class="num">${Math.floor(p.cargo[k])}</td>
          <td class="act">${k === 'rum' ? `<button data-rum ${p.cargo.rum <= 0 ? 'disabled' : ''}>Serve</button>` : ''}${k !== 'gold' ? `<button data-dump="${k}" ${p.cargo[k] < 1 ? 'disabled' : ''}>Jettison 10</button>` : ''}</td></tr>`).join('');
        const w = st.load;
        const slow = cargoSpeedFactor(p) < 1;
        $('cargo-effects').innerHTML = `<span class="load ${slow ? 'deep' : ''}"><span style="width:${Math.min(100, (w / (CREW.capacity * 1.4)) * 100)}%"></span><i style="left:${(1 / 1.4) * 100}%"></i></span>The hold carries <b>${Math.round(w)}</b> of ${CREW.capacity} tons${delta(w, b?.load, ' t', 'down')}. ${slow ? `She sits deep: ${Math.round((1 - cargoSpeedFactor(p)) * 100)}% slower. Jettison stores to outrun a frigate.` : 'She sails light and answers well.'}`;
      };
      render();
      $('crew-panel').classList.remove('hidden');
      document.body.classList.add('sheet-open');
      $('crew-panel').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        audio.click();
        before = stats();
        if (b.dataset.move) {
          const [from, to] = b.dataset.move.split(':');
          reassign(p, from, to);
          changed = `${from} ${to}`;
        } else if (b.dataset.dump) {
          jettison(p, b.dataset.dump, 10);
          changed = b.dataset.dump;
        } else if (b.hasAttribute('data-rum')) {
          serveRum(p);
          changed = 'rum';
        } else if (b.id === 'crew-close') return ui.closeSheets();
        render();
        onChange?.();
      };
    },

    openPort(p) {
      const render = () => {
        $('port-purse').textContent = `${Math.floor(p.cargo.gold)} gold in the strongbox. Hull ${Math.ceil(p.hull)} of ${p.hullMax}.`;
        const missing = Math.ceil(p.hullMax - p.hull);
        $('port-trade').innerHTML = `
          <tr><td>Shipwright<small>repair the hull and new canvas</small></td><td class="num">${Math.ceil(missing * PORT.repairPerHull)}g</td><td class="act"><button data-buy="repair" ${missing <= 0 ? 'disabled' : ''}>Repair</button></td></tr>
          <tr><td>Stores, 10<small>for the carpenters</small></td><td class="num">${PORT.supplies * 10}g</td><td class="act"><button data-buy="supplies">Buy</button></td></tr>
          <tr><td>Powder, 10 kegs</td><td class="num">${PORT.powder * 10}g</td><td class="act"><button data-buy="powder">Buy</button></td></tr>
          <tr><td>Rum, 2 casks</td><td class="num">${PORT.rum * 2}g</td><td class="act"><button data-buy="rum">Buy</button></td></tr>
          <tr><td>Sign on 2 hands<small>from the waterfront taverns</small></td><td class="num">${PORT.hire * 2}g</td><td class="act"><button data-buy="hire">Hire</button></td></tr>`;
        $('port-refits').innerHTML = Object.entries(PORT.upgrades).map(([id, u]) => `
          <tr><td>${u.label}</td><td class="num">${u.cost}g</td><td class="act"><button data-up="${id}" ${p.upgrades[id] || p.cargo.gold < u.cost ? 'disabled' : ''}>${p.upgrades[id] ? 'Fitted' : 'Fit'}</button></td></tr>`).join('');
      };
      render();
      $('port-panel').classList.remove('hidden');
      document.body.classList.add('sheet-open');
      $('port-panel').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        audio.click();
        const what = b.dataset.buy;
        if (what === 'repair') buyRepair(p);
        else if (what === 'supplies' || what === 'powder') buy(p, what, 10);
        else if (what === 'rum' || what === 'hire') buy(p, what, 2);
        else if (b.dataset.up) buyUpgrade(p, b.dataset.up);
        else if (b.id === 'port-close') return ui.closeSheets();
        render();
      };
    },

    openLoot(p, enemy, onDone) {
      $('loot-title').textContent = `The ${enemy.name} strikes her colours`;
      $('loot-choices').innerHTML = lootOffers(enemy).map((o) => `<button data-loot="${o.id}">${o.label}</button>`).join('');
      $('loot-panel').classList.remove('hidden');
      $('loot-panel').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        audio.click();
        applyLoot(p, enemy, b.dataset.loot);
        $('loot-panel').classList.add('hidden');
        onDone(b.dataset.loot);
      };
    },

    closeSheets() {
      for (const id of ['crew-panel', 'port-panel', 'loot-panel']) $(id).classList.add('hidden');
      document.body.classList.remove('sheet-open');
      ui.onClose?.();
    },
    sheetOpen() {
      return ['crew-panel', 'port-panel', 'loot-panel'].some((id) => !$(id).classList.contains('hidden'));
    },
    lootOpen() {
      return !$('loot-panel').classList.contains('hidden');
    },
    showEnd(title, text) {
      $('end-title').textContent = title;
      $('end-text').textContent = text;
      $('end-screen').classList.remove('hidden');
    },
    hideEnd() {
      $('end-screen').classList.add('hidden');
    },
  };
  $('crew-close').onclick = () => ui.closeSheets();
  $('port-close').onclick = () => ui.closeSheets();
  return ui;
}
