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
      const render = () => {
        const need = gunnersNeeded(p);
        $('crew-table').innerHTML = ROLES.map((r) => `
          <tr class="role"><td>${ROLE_TEXT[r][0]}</td><td class="num">${p.crew[r]}</td>
          <td class="act">${ROLES.filter((o) => o !== r).map((o) => `<button data-move="${o}:${r}" ${p.crew[o] <= 0 ? 'disabled' : ''} title="Move a hand from ${ROLE_TEXT[o][0].toLowerCase()}">+1 from ${ROLE_TEXT[o][0].split(' ').pop().toLowerCase()}</button>`).join('')}</td></tr>
          <tr class="role-note"><td colspan="3"><small>${ROLE_TEXT[r][1]}</small></td></tr>`).join('');
        $('crew-effects').textContent = `Broadside reload ${reloadTime(p).toFixed(1)} s with ${gunsManned(p)} of ${p.guns} guns manned (${need} hands for all). Rigging at ${Math.round(riggerFactor(p) * 100)}% of best speed. Carpenters mend ${(p.crew.carpenters * CREW.repairPerCarpenter).toFixed(1)} hull a second while stores last.`;
        const rows = [
          ['gold', 'Gold', 'spent in Saltmere on repairs and refits'],
          ['supplies', 'Stores', 'timber, oakum and biscuit; carpenters use them'],
          ['powder', 'Powder', 'one keg per gun per broadside'],
          ['rum', 'Rum', 'a cask all round lifts morale (R)'],
        ];
        $('cargo-table').innerHTML = rows.map(([k, label, note]) => `
          <tr><td>${label}<small>${note}</small></td><td class="num">${Math.floor(p.cargo[k])}</td>
          <td class="act">${k === 'rum' ? `<button data-rum ${p.cargo.rum <= 0 ? 'disabled' : ''}>Serve</button>` : ''}${k !== 'gold' ? `<button data-dump="${k}" ${p.cargo[k] < 1 ? 'disabled' : ''}>Jettison 10</button>` : ''}</td></tr>`).join('');
        const w = cargoWeight(p);
        $('cargo-effects').textContent = `The hold carries ${Math.round(w)} of ${CREW.capacity} tons. ${cargoSpeedFactor(p) < 1 ? `She sits deep: ${Math.round((1 - cargoSpeedFactor(p)) * 100)}% slower. Jettison stores to outrun a frigate.` : 'She sails light and answers well.'}`;
      };
      render();
      $('crew-panel').classList.remove('hidden');
      document.body.classList.add('sheet-open');
      $('crew-panel').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        audio.click();
        if (b.dataset.move) {
          const [from, to] = b.dataset.move.split(':');
          reassign(p, from, to);
        } else if (b.dataset.dump) jettison(p, b.dataset.dump, 10);
        else if (b.hasAttribute('data-rum')) serveRum(p);
        else if (b.id === 'crew-close') return ui.closeSheets();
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
