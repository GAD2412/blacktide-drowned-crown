// HUD and the captain's sheets: ship state, the gun deck, the objective line, prompts and
// toasts, the ship's book (crew roles and the hold), the Saltmere ledger and the plunder choice.
// The sheets act through the same crew.js rules the simulation runs on.

import { ROLES, crewCount, reassign, reloadTime, gunsManned, gunnersNeeded, cargoWeight, cargoSpeedFactor, capacityOf, riggerFactor, serveRum, jettison, PORT, buyRepair, buyUpgrade, lootOffers, applyLoot } from './crew.js';
import { CREW } from './config.js';
import { drawCompass, drawChart, paintChart } from './chart.js';
import { drawAtlas } from './atlas.js';
import { GOODS, PORTS, CONTRACTS, priceOf, buyGood, sellGood, offeredAt, acceptContract, describeProgress } from './trade.js';
import { FACTIONS, RANKS, FEATS, standingWord, priceFactor, pardonCost, leagueTable } from './legend.js';
import { SITES } from './isles.js';
import { CROWN_PHASES } from './boss.js';
import { crownBonus } from './blacktide.js';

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
  sugar: svg('<path d="M5 9h14l-2 11H7z"/><path d="M8 9c0-3 8-3 8 0"/><path d="M9 14h6"/>'),
  spice: svg('<path d="M12 4c4 4 5 9 0 16c-5-7-4-12 0-16z"/><path d="M12 8v9"/>'),
  silk: svg('<path d="M4 7c4-3 12-3 16 0v10c-4-3-12-3-16 0z"/><path d="M8 6v10M16 6v10"/>'),
};

export function createUI(audio) {
  const chartBase = paintChart();
  const atlasBase = paintChart(1400, false);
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
      // two lines at most: the newest news pushes the oldest off
      while ($('toasts').children.length > 2) $('toasts').firstElementChild.remove();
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
      const L = g.legend;
      $('rank-title').textContent = RANKS[L.rank].title;
      const tl = g.tide?.level ?? 0;
      // the voyage's one rule, always in sight: what each sinking and each prize has done to the sea
      $('tide-line').classList.remove('hidden');
      $('tide-line').classList.toggle('inside', !!p.inTide);
      $('tide-line').style.setProperty('--tide', `${Math.round(tl * 100)}%`);
      $('tide-text').textContent = `Black Tide ${Math.round(tl * 100)}% · the Crown +${Math.round(crownBonus(g.tide) * 100)}% hull${p.inTide ? ' · you drag and leak' : ''}`;
      $('tide-rule').textContent = `${g.tide.sunk ?? 0} sunk → the sea runs black · ${L.counts.prizes} taken → it stays clean`;
      $('infamy-num').textContent = `${L.infamy} infamy`;
      $('bounty-num').textContent = L.bounty ? `· ${L.bounty}g on your head` : '';
      // the ledger: the watch bill and the hold at a glance
      const words = { supplies: 'stores', powder: 'powder', rum: 'rum', sugar: 'sugar', spice: 'spice', silk: 'silk' };
      const hold = ['supplies', 'powder', 'rum', 'sugar', 'spice', 'silk'].filter((k) => (p.cargo[k] ?? 0) >= 1).map((k) => `<span>${ICON[k]}${Math.floor(p.cargo[k])} ${words[k]}</span>`).join('');
      $('ledger').innerHTML = `<h4>Crew &amp; cargo <em>${Math.round(cargoWeight(p))}/${capacityOf(p)} t · ${p.cargo.gold} gold</em></h4><p class="watch"><span title="gun crews">${ICON.gunners}${p.crew.gunners} guns</span><span title="topmen">${ICON.riggers}${p.crew.riggers} sails</span><span title="carpenters">${ICON.carpenters}${p.crew.carpenters} repair</span><em>${gunsManned(p)}/${p.guns} manned</em></p><p class="hold">${hold}</p>`;
      const boss = g.boss;
      $('boss-bar').classList.toggle('hidden', !boss);
      if (boss) {
        $('boss-hull').style.width = pct(boss.ship.hull / boss.ship.hullMax);
        $('boss-phase').textContent = CROWN_PHASES[boss.phase].name;
        $('boss-hint').textContent = CROWN_PHASES[boss.phase].hint;
      }
      const foe = g.focusFoe;
      $('foe-card').classList.toggle('hidden', !foe);
      if (foe) {
        $('foe-name').textContent = foe.label ?? foe.ship.name;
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
          ['gold', 'Gold', 'spent in port on repairs and refits'],
          ['supplies', 'Stores', 'timber, oakum and biscuit; carpenters use them'],
          ['powder', 'Powder', 'one keg per gun per broadside'],
          ['rum', 'Rum', 'a cask all round lifts morale (R)'],
          ...['sugar', 'spice', 'silk'].filter((k) => p.cargo[k] >= 1).map((k) => [k, GOODS[k].label, `trade goods, ${GOODS[k].weight} t each; sell in port`]),
        ];
        $('cargo-table').innerHTML = rows.map(([k, label, note]) => `
          <tr class="${changed.includes(k) ? 'changed' : ''}"><td><span class="role-name">${ICON[k]}${label}</span><small>${note}</small></td><td class="num">${Math.floor(p.cargo[k])}</td>
          <td class="act">${k === 'rum' ? `<button data-rum ${p.cargo.rum <= 0 ? 'disabled' : ''}>Serve</button>` : ''}${k !== 'gold' ? `<button data-dump="${k}" ${p.cargo[k] < 1 ? 'disabled' : ''}>Jettison 10</button>` : ''}</td></tr>`).join('');
        const w = st.load;
        const slow = cargoSpeedFactor(p) < 1;
        $('cargo-effects').innerHTML = `<span class="load ${slow ? 'deep' : ''}"><span style="width:${Math.min(100, (w / (capacityOf(p) * 1.4)) * 100)}%"></span><i style="left:${(1 / 1.4) * 100}%"></i></span>The hold carries <b>${Math.round(w)}</b> of ${capacityOf(p)} tons${delta(w, b?.load, ' t', 'down')}. ${slow ? `She sits deep: ${Math.round((1 - cargoSpeedFactor(p)) * 100)}% slower. Jettison stores to outrun a frigate.` : 'She sails light and answers well.'}`;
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

    /**
     * A harbour, four tabs. ctx: { portId, legend, markets, contracts, t, deed(kind, extra),
     * contractDone(c), pardon() }.
     */
    openPort(p, ctx) {
      const P = PORTS[ctx.portId];
      let tab = 'market';
      let note = '';
      const L = ctx.legend;
      const money = (n) => `${n}g`;
      const render = () => {
        $('port-name').textContent = `${P.name}`;
        $('port-purse').innerHTML = `${P.blurb} <b>${Math.floor(p.cargo.gold)} gold</b> in the strongbox. ${FACTIONS[P.faction].name}: <b>${standingWord(L.standing[P.faction])}</b>, prices ×${priceFactor(L, P.faction).toFixed(2)}.`;
        for (const b of $('port-tabs').children) b.classList.toggle('on', b.dataset.tab === tab);
        const t = ctx.t();
        let html = '';
        if (tab === 'market') {
          html = `<table class="market"><tr><th>Goods</th><th>Hold</th><th>Buy</th><th>Sell</th><th></th></tr>${Object.entries(GOODS).map(([k, gd]) => {
            const buyP = priceOf(ctx.markets, ctx.portId, k, L, t, 'buy');
            const sellP = priceOf(ctx.markets, ctx.portId, k, L, t, 'sell');
            const paid = p.paid?.[k] && p.cargo[k] ? Math.round(p.paid[k] / p.cargo[k]) : null;
            return `<tr><td><span class="role-name">${ICON[k] ?? ICON.supplies}${gd.label}</span><small>${gd.note} · ${gd.weight} t each${paid ? ` · paid ${paid}g` : ''}</small></td><td class="num">${Math.floor(p.cargo[k] ?? 0)}</td><td class="num">${money(buyP)}</td><td class="num ${paid && sellP > paid ? 'gain' : ''}">${money(sellP)}</td>
            <td class="act"><button data-buyg="${k}" ${p.cargo.gold < buyP * 5 ? 'disabled' : ''}>Buy 5</button><button data-sellg="${k}" ${(p.cargo[k] ?? 0) < 1 ? 'disabled' : ''}>Sell 5</button></td></tr>`;
          }).join('')}</table><p class="note">Hold <b>${Math.round(cargoWeight(p))}</b> of ${capacityOf(p)} tons${cargoSpeedFactor(p) < 1 ? `: she sits deep, ${Math.round((1 - cargoSpeedFactor(p)) * 100)}% slower` : ''}. Prices drift day by day; selling a lot at once gluts a market.</p>`;
        } else if (tab === 'yard') {
          const missing = Math.ceil(p.hullMax - p.hull);
          html = `<table><tr><td>Shipwright<small>hull ${Math.ceil(p.hull)} of ${p.hullMax}, canvas ${Math.round(p.sailHealth * 100)}%</small></td><td class="num">${money(Math.ceil(missing * PORT.repairPerHull * priceFactor(L, P.faction)))}</td><td class="act"><button data-buy="repair" ${missing <= 0 && p.sailHealth >= 1 ? 'disabled' : ''}>Repair</button></td></tr>
          ${Object.entries(PORT.upgrades).filter(([, u]) => !u.port || u.port === ctx.portId).map(([id, u]) => `<tr class="${p.upgrades[id] ? 'fitted' : ''}"><td>${u.label}${u.port ? '<small>only the Nest fits this</small>' : ''}</td><td class="num">${money(u.cost)}</td><td class="act"><button data-up="${id}" ${p.upgrades[id] || p.cargo.gold < u.cost ? 'disabled' : ''}>${p.upgrades[id] ? 'Fitted' : 'Fit'}</button></td></tr>`).join('')}</table>`;
        } else if (tab === 'tavern') {
          const offers = offeredAt(ctx.contracts, ctx.portId);
          const active = ctx.contracts.active.map((id) => CONTRACTS.find((c) => c.id === id));
          const gossip = leagueTable(L).filter((r) => !r.you && !r.sunk)[Math.floor(t / 20) % 4];
          html = `<div class="sheet-cols"><div><h3>Contracts on the board</h3>${offers.length ? offers.map((c) => `<article class="contract"><b>${c.title}</b><p>${c.text}</p><small>Pays ${c.reward.gold} gold${Object.keys(FACTIONS).filter((f) => c.reward[f]).map((f) => `, ${FACTIONS[f].short} +${c.reward[f]}`).join('')}</small><button data-take="${c.id}" ${ctx.contracts.active.length >= 3 ? 'disabled' : ''}>Take it</button></article>`).join('') : '<p class="note">Nothing more on the board here.</p>'}</div>
          <div><h3>Your articles</h3>${active.length ? active.map((c) => `<article class="contract mine"><b>${c.title}</b><small>${describeProgress(ctx.contracts, c, p)}</small></article>`).join('') : '<p class="note">No contracts taken. Three at most.</p>'}
          <h3>Sign on hands</h3><table><tr><td>Two able seamen<small>${crewCount(p)} hands aboard</small></td><td class="num">${money(Math.round(PORT.hire * 2 * priceFactor(L, P.faction)))}</td><td class="act"><button data-buy="hire">Hire</button></td></tr></table>
          ${gossip ? `<p class="gossip">“${gossip.name} of the ${gossip.ship} is good for ${gossip.infamy} infamy, they say.”</p>` : ''}</div></div>`;
        } else {
          html = `<table class="standing">${Object.entries(FACTIONS).map(([f, F]) => `<tr><td><i class="swatch" style="background:${F.color}"></i>${F.name}</td><td class="num">${L.standing[f] > 0 ? '+' : ''}${L.standing[f]}</td><td>${standingWord(L.standing[f])}</td></tr>`).join('')}</table>
          <p class="note">The Admiralty's price on your head: <b>${L.bounty} gold</b>. ${L.bounty >= 220 ? 'Hunters are out for it.' : 'Past 220 gold they send a hunter.'}</p>
          ${P.faction === 'guild' ? `<table><tr><td>Buy a pardon<small>clears the bounty, peace with the Admiralty</small></td><td class="num">${money(pardonCost(L))}</td><td class="act"><button data-pardon ${L.bounty <= 0 || p.cargo.gold < pardonCost(L) ? 'disabled' : ''}>Pay</button></td></tr></table>` : '<p class="note">The Brethren sell no pardons.</p>'}
          <p class="note">${RANKS[L.rank].title}: ${RANKS[L.rank].perk}${RANKS[L.rank + 1] ? ` Next, ${RANKS[L.rank + 1].title} at ${RANKS[L.rank + 1].at} infamy.` : ''}</p>`;
        }
        $('port-body').innerHTML = html + (note ? `<p class="port-note">${note}</p>` : '');
      };
      render();
      $('port-panel').classList.remove('hidden');
      document.body.classList.add('sheet-open');
      $('port-panel').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        audio.click();
        note = '';
        const t = ctx.t();
        if (b.dataset.tab) tab = b.dataset.tab;
        else if (b.dataset.buy === 'repair') {
          const k = priceFactor(L, P.faction);
          const before = p.cargo.gold;
          p.cargo.gold = Math.floor(p.cargo.gold / k);
          const mended = buyRepair(p);
          p.cargo.gold = Math.floor(before - (before / k - p.cargo.gold) * k);
          note = mended ? `The shipwrights plug ${mended} holes and bend new canvas.` : '';
          audio.creak();
        } else if (b.dataset.buy === 'hire') {
          const cost = Math.round(PORT.hire * 2 * priceFactor(L, P.faction));
          if (p.cargo.gold >= cost) {
            p.cargo.gold -= cost;
            p.crew.riggers += 2;
            note = 'Two hands make their mark in the book. Set them to work with C.';
          }
        } else if (b.dataset.up) {
          if (buyUpgrade(p, b.dataset.up)) {
            note = `${PORT.upgrades[b.dataset.up].label}: fitted.`;
            audio.bell(1);
            ui.flash('Refit complete');
          }
        } else if (b.dataset.buyg) {
          const r = buyGood(p, ctx.markets, ctx.portId, b.dataset.buyg, 5, L, t);
          if (r) note = `Bought 5 ${b.dataset.buyg} at ${r.price}g.`;
        } else if (b.dataset.sellg) {
          const r = sellGood(p, ctx.markets, ctx.portId, b.dataset.sellg, 5, L, t);
          if (r) {
            note = `Sold at ${r.price}g: ${r.gold} gold${r.profit ? `, ${r.profit > 0 ? 'profit' : 'loss'} ${Math.abs(r.profit)}g` : ''}.`;
            ctx.traded(r);
          }
        } else if (b.dataset.take) {
          acceptContract(ctx.contracts, b.dataset.take);
          note = 'You make your mark on the articles. The Atlas shows where.';
        } else if (b.hasAttribute('data-pardon')) {
          if (ctx.pardon()) note = 'The harbour master stamps the pardon. The bounty is lifted.';
        } else if (b.id === 'port-close') return ui.closeSheets();
        render();
      };
    },

    /** The World Atlas: a full-screen chart with the voyage log and the captains' league. */
    openAtlas(st) {
      $('atlas-panel').classList.remove('hidden');
      document.body.classList.add('sheet-open');
      ui.drawAtlas(st);
    },
    drawAtlas(st) {
      drawAtlas($('atlas'), { ...st, base: atlasBase });
      const L = st.legend;
      $('atlas-log').innerHTML = [
        ['Rank', RANKS[L.rank].title],
        ['Infamy', `${L.infamy}${RANKS[L.rank + 1] ? ` / ${RANKS[L.rank + 1].at}` : ''}`],
        ['Bounty', `${L.bounty} gold`],
        ['Chart fragments', `${st.fragments} of 3`],
        ['Sites found', `${st.found.size} of ${SITES.length}`],
        ['Prizes taken', `${L.counts.prizes}`],
        ['Contracts', `${L.counts.contracts} done, ${st.contracts.length} open`],
        ['Days at sea', `${1 + Math.floor(st.t / 120)}`],
      ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
      $('atlas-league').innerHTML = leagueTable(L).map((r) => `<li class="${r.you ? 'you' : ''} ${r.sunk ? 'sunk' : ''}"><span>${r.name}</span><small>${r.ship}</small><b>${r.sunk ? 'beaten' : r.infamy}</b></li>`).join('');
    },

    /** Pause: settings, feats, the league and the orders card. */
    openPause(settings, legend, saved, onSettings, brief = '') {
      $('rank-banner').classList.add('hidden');
      let tab = 'settings';
      const render = () => {
        for (const b of $('pause-tabs').children) b.classList.toggle('on', b.dataset.tab === tab);
        let html = '';
        if (tab === 'settings') {
          html = `<div class="settings">
            <label>Sound <input type="range" min="0" max="100" value="${Math.round(settings.volume * 100)}" data-set="volume" /></label>
            <label><input type="checkbox" data-set="music" ${settings.music ? 'checked' : ''} /> Battle drums when guns are near</label>
            <label><input type="checkbox" data-set="shake" ${settings.shake ? 'checked' : ''} /> Camera shake on recoil and hits</label>
            <label><input type="checkbox" data-set="shadows" ${settings.shadows ? 'checked' : ''} /> Shadows (turn off on slow machines)</label>
          </div>`;
        } else if (tab === 'feats') {
          const all = new Set([...(saved.feats ?? []), ...legend.feats]);
          html = `<ul class="feats">${FEATS.map((f) => `<li class="${all.has(f.id) ? 'got' : ''}"><b>${f.title}</b><small>${f.text}</small></li>`).join('')}</ul><p class="note">${all.size} of ${FEATS.length} feats. Best infamy in this browser: ${Math.max(saved.bestInfamy ?? 0, legend.infamy)}.</p>`;
        } else if (tab === 'captains') {
          html = `<ol class="league">${leagueTable(legend).map((r) => `<li class="${r.you ? 'you' : ''} ${r.sunk ? 'sunk' : ''}"><span>${r.name}</span><small>${r.ship}</small><b>${r.sunk ? 'beaten' : r.infamy}</b></li>`).join('')}</ol><p class="note">These captains are computer-run rivals of the isles, not other players. Their fame grows while you sail; beat one at sea and a share of it is yours.</p>`;
        } else {
          html = `${brief ? `<p class="note"><b>Your orders.</b> ${brief}</p>` : ''}<dl class="keys">${[['A D', 'helm'], ['W S', 'make or shorten sail'], ['Q E', 'port and starboard broadsides'], ['1 2 3', 'round: hull · chain: canvas · grape: crew'], ['C', "ship's book: crew and hold"], ['M', 'world atlas'], ['Z', 'spyglass, hold'], ['F', 'dock, board a struck ship, salvage'], ['R', 'serve rum'], ['Drag / wheel', 'look around, zoom']].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
        }
        $('pause-body').innerHTML = html;
      };
      render();
      $('pause-panel').classList.remove('hidden');
      document.body.classList.add('sheet-open');
      $('pause-panel').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        audio.click();
        if (b.dataset.tab) tab = b.dataset.tab;
        else if (b.id === 'pause-close') return ui.closeSheets();
        render();
      };
      $('pause-panel').oninput = (e) => {
        const k = e.target.dataset.set;
        if (!k) return;
        settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value / 100;
        onSettings(settings);
      };
    },

    /** A new rank: the banner unrolls for a few seconds. */
    rankBanner(rank) {
      ui.banner(RANKS[rank].title, RANKS[rank].perk, '');
    },
    /** A moment worth a headline: a broadside's tally, the tide rising. kind '' is the rank scroll. */
    banner(title, sub, kind = 'event') {
      // the black tide's news outranks a broadside's tally for a few seconds
      const now = performance.now();
      if (!$('pause-panel').classList.contains('hidden')) return; // no headlines over the pause sheet
      if (!kind.includes('tide') && now - (ui._tideAt ?? -1e9) < 3200) return;
      if (kind.includes('tide')) ui._tideAt = now;
      // a new rank waits for the event it came from to be read, then unrolls
      if (kind === '' && now - (ui._eventAt ?? -1e9) < 3200) return void setTimeout(() => ui.banner(title, sub, kind), 3300 - (now - ui._eventAt));
      if (kind) ui._eventAt = now;
      $('rank-banner-title').textContent = title;
      $('rank-banner-perk').textContent = sub;
      const el = $('rank-banner');
      el.className = kind;
      el.classList.remove('hidden', 'show');
      void el.offsetWidth;
      el.classList.add('show');
      clearTimeout(ui._bannerT);
      ui._bannerT = setTimeout(() => el.classList.add('hidden'), 4800);
    },
    /** Name tags over the sails in sight: [{ x, y, name, note, kind }] in CSS pixels. */
    labels(list) {
      const box = $('labels');
      while (box.children.length < list.length) box.appendChild(document.createElement('div'));
      [...box.children].forEach((el, i) => {
        const l = list[i];
        el.hidden = !l;
        if (!l) return;
        el.style.left = `${l.x}px`;
        el.style.top = `${l.y}px`;
        el.className = l.kind ?? '';
        const html = `<b>${l.name}</b><i>${l.note}</i>`;
        if (el._html !== html) el.innerHTML = el._html = html;
      });
    },
    flash(text) {
      ui.toast(text, 'gold');
    },
    spyglass(info) {
      $('spyglass').classList.toggle('hidden', !info);
      document.body.classList.toggle('spying', !!info);
      if (info) $('spy-card').innerHTML = info.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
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
      for (const id of ['crew-panel', 'port-panel', 'loot-panel', 'atlas-panel', 'pause-panel']) $(id).classList.add('hidden');
      document.body.classList.remove('sheet-open');
      ui.onClose?.();
    },
    sheetOpen() {
      return ['crew-panel', 'port-panel', 'loot-panel', 'atlas-panel', 'pause-panel'].some((id) => !$(id).classList.contains('hidden'));
    },
    lootOpen() {
      return !$('loot-panel').classList.contains('hidden');
    },
    showEnd(title, text, legend) {
      $('end-title').textContent = title;
      $('end-text').textContent = text;
      $('end-legend').innerHTML = legend ? [['Captain', legend.name], ['Rank', RANKS[legend.rank].title], ['Infamy', legend.infamy], ['Feats', `${legend.feats.size} of ${FEATS.length}`], ['Standing in the league', `${leagueTable(legend).findIndex((r) => r.you) + 1} of ${legend.rivals.length + 1}`]].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('') : '';
      $('end-screen').classList.remove('hidden');
    },
    hideEnd() {
      $('end-screen').classList.add('hidden');
    },
  };
  $('crew-close').onclick = () => ui.closeSheets();
  $('port-close').onclick = () => ui.closeSheets();
  $('pause-close').onclick = () => ui.closeSheets();
  return ui;
}
