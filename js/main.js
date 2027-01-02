// ─────────────────────────────────────────────────────────────
//  UI controller: glues the game logic, the voxel map and the DOM.
// ─────────────────────────────────────────────────────────────
import { Game, fmt, money, rankFor, goodById, locById, regionById, goalById, canBuyAt } from './game.js';
import { CONFIG, GOODS, LOCATIONS, REGIONS, GOALS, BUILDINGS } from './data.js';
import { WorldMap } from './map3d.js';
import { goodIcon } from './icons.js';

const $ = s => document.querySelector(s);
const SAVE = 'lol.save.v2', HOF = 'lol.hof.v2';
const regionName = id => regionById[id]?.name || '';

let game = null;
let map = null;
let tab = 'market';
let busy = false;
const log = [];

// Money as HTML: 12g 34s 56b with coloured units.
function coin(v, exact = false) {
  const txt = money(v, exact);
  return `<span class="coin">${txt.replace(/(\d[\d,]*)([gsb])/g, '$1<i class="c$2">$2</i>')}</span>`;
}

// ── persistence ──────────────────────────────────────────────
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const save = () => { if (game && !game.s.over) store.set(SAVE, { s: game.s, log }); };
const loadSave = () => { const d = store.get(SAVE); return d?.s?.v === 2 ? d : null; };
const hof = () => store.get(HOF) || [];

// ── boot ─────────────────────────────────────────────────────
function boot() {
  try {
    map = new WorldMap($('#map'), $('#labels'), { onSelect: askTravel, onLocked: lockedSite, dof: $('#dof') });
  } catch (e) {
    console.error(e);
    $('#loading').innerHTML = '<p>Your browser could not start WebGL. Try another browser or device.</p>';
    return;
  }
  map.view.dist = 200; map.view.target.set(5, 0, 0);
  map.overview();
  setTimeout(() => $('#loading').remove(), 300);

  $('#btn-continue').hidden = !loadSave();
  $('#btn-new').onclick = newGame;
  $('#btn-continue').onclick = continueGame;
  $('#btn-how').onclick = showHelp;
  $('#btn-hof').onclick = showHof;
  $('#h-day-btn').onclick = openLedger;
  $('#ledger-close').onclick = closeLedger;
  addEventListener('keydown', e => { if (e.key === 'Escape') closeLedger(); });
  $('#panel-toggle').onclick = () => { $('#panel').classList.toggle('collapsed'); layout(); };
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { setTab(b.dataset.tab); });
  new ResizeObserver(layout).observe($('#panel'));
  addEventListener('resize', layout);
}

function layout() {
  if (!map) return;
  const panel = $('#panel'), hud = $('#hud');
  if (panel.hidden) return map.setInsets(0, 0, 0);
  const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)').matches;
  const top = hud.hidden ? 0 : hud.offsetHeight;
  if (wide) map.setInsets(top * 0.5, 0, panel.offsetWidth + 16);
  else map.setInsets(top, panel.classList.contains('collapsed') ? 64 : panel.offsetHeight, 0);
}

function syncMap(animate = false) {
  map.setUnlocked(game.s.unlocked, animate);
  map.setCurrent(game.s.location);
  const routes = LOCATIONS.map(l => ({ id: l.id, rt: game.route(l.id) })).filter(x => x.rt.ok);
  map.setAccess(routes.map(x => x.id), routes.filter(x => x.rt.days <= 2).map(x => x.id));
}

function startUI() {
  $('#title').hidden = true;
  document.body.classList.remove('menu');
  $('#hud').hidden = false;
  $('#panel').hidden = false;
  $('#panel').classList.remove('collapsed');
  syncMap();
  layout();
  map.focus(game.s.location, 40);
  map.riseAll();
  setTab('market');
  render();
}

function newGame() {
  if (loadSave() && !$('#btn-continue').hidden) {
    return dialog({ title: 'Abandon your journey?', body: '<p>Starting anew will forfeit your current game.</p>',
      actions: [{ label: 'Start anew', cls: 'brass', value: true }, { label: 'Cancel', cls: 'ghost', value: false }] })
      .then(ok => { if (ok) { store.del(SAVE); $('#btn-continue').hidden = true; newGame(); } });
  }
  game = new Game();
  log.length = 0;
  addLog(`Day 1. You arrive in King's Landing owing the Iron Bank ${money(CONFIG.startDebt)}.`);
  save();
  startUI();
  setTimeout(() => dialog({
    title: 'A Lannister Always Pays His Debts',
    body: `<p>You stand on the docks of King's Landing with ${coin(CONFIG.startCash)}, a creaking wagon,
      and a debt of <b class="red">${money(CONFIG.startDebt)}</b> to the Iron Bank of Braavos. It grows ${CONFIG.debtInterest * 100}% every day.</p>
      <p>Winter comes after <b>${CONFIG.days} days</b>. Trade, grow rich, and complete the <b>ten goals</b> to open the rest of the realm.
      Tap the <b>Day</b> box at the top for your ledger and goals.</p>
      <p class="hint">100 bronze = 1 silver · 100 silver = 1 gold dragon.</p>`,
    actions: [{ label: 'To the market', cls: 'brass' }],
  }), 1800);
}

function continueGame() {
  const data = loadSave();
  if (!data) return;
  game = new Game(data.s);
  log.length = 0; log.push(...(data.log || []));
  startUI();
  if (game.s.fight) runEvents([game.fightEvent('They are still on your trail!')]);
}

// ── rendering ────────────────────────────────────────────────
function render() {
  const s = game.s;
  setStat('#h-day', `${s.day}/${CONFIG.days}`, s.day >= CONFIG.winterComing);
  setStat('#h-cash', coin(s.cash));
  setStat('#h-debt', s.debt ? coin(s.debt) : '—');
  setStat('#h-cargo', `${game.cargo}/${s.capacity}`);
  $('#h-health').style.width = Math.max(0, s.health / 100 * 100) + '%';
  const loc = game.loc;
  $('#p-name').textContent = loc.name;
  $('#p-region').textContent = regionName(loc.region) + (s.day >= CONFIG.winterComing ? ' · winter is coming' : '');
  const here = game.goalsHere().length;
  document.querySelectorAll('.tabs button').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === tab);
    if (b.dataset.tab === 'town') b.classList.toggle('dot', here > 0);
  });
  ({ market: renderMarket, travel: renderTravel, town: renderTown })[tab]();
  if (!$('#ledger').hidden) renderLedger();
}

function setStat(sel, html, warn) {
  const el = $(sel);
  if (el.innerHTML !== html) {
    el.innerHTML = html;
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
  if (warn !== undefined) el.classList.toggle('winter', warn);
}

function setTab(t) {
  tab = t;
  $('#panel').classList.remove('collapsed');
  $('#tab-body').scrollTop = 0;
  render();
  layout();
}

function rangeText(gd, loc) {
  if (canBuyAt(gd, loc)) return `${money(gd.min)}–${money(gd.max)}`;
  return `sells ${money(gd.min * gd.away[0])}–${money(gd.max * gd.away[1])}`;
}

function renderMarket() {
  const s = game.s, loc = game.loc;
  if (!game.marketOpen()) {
    $('#tab-body').innerHTML = `<div class="card"><h3>Market closed</h3><p>The people of ${loc.name} will not trade with you yet.</p>
      <p class="hint">${game.lockReason(loc)}. See the Town tab.</p></div><p class="hint">${loc.blurb}</p>`;
    return;
  }
  const rows = [], soldOnly = [], stuck = [];
  for (const gd of GOODS) {
    const p = s.prices[gd.id], held = game.held(gd.id), buyable = canBuyAt(gd, loc);
    const sellable = !!p;
    if (!buyable && !sellable && !held) continue;
    if (!p && held) { stuck.push(gd); continue; }
    if (!p && !buyable) continue;
    const q = p ? game.quote(gd.id) : 0, avg = game.avgCost(gd.id);
    const trend = held && q ? (q > avg ? 'up' : q < avg ? 'down' : '') : '';
    const tag = buyable ? '' : '<span class="tag">sell only</span>';
    const sub = held ? `Own ${held} · paid ${money(avg)}` : (p ? rangeText(gd, loc) : 'Not on sale today');
    const row = `<div class="row ${p ? '' : 'na'}" data-good="${gd.id}">
      ${goodIcon(gd)}
      <div><div class="name">${gd.name}${tag}</div><div class="sub">${sub}</div></div>
      <div><div class="price ${trend}">${p ? coin(q) : '—'}</div>
        <div class="btns">
          ${buyable ? `<button class="chip buy" data-act="buy" ${p && game.maxBuy(gd.id) ? '' : 'disabled'}>Buy</button>` : ''}
          <button class="chip" data-act="sell" ${p && held ? '' : 'disabled'}>Sell</button>
        </div></div>
    </div>`;
    (buyable ? rows : soldOnly).push(row);
  }
  let html = rows.join('');
  if (soldOnly.length) html += `<h4 class="sect">Also buys here</h4>` + soldOnly.join('');
  if (stuck.length) html += `<p class="hint">No buyers here today for: ${stuck.map(gd => gd.name).join(', ')}.</p>`;
  const tax = game.saleTax();
  if (tax) html += `<p class="hint">${tax === 0.1 ? 'House Lannister' : 'Littlefinger'} takes ${tax * 100}% of every sale in ${regionName(loc.region)}.</p>`;
  html += `<p class="hint">${loc.blurb}</p>`;
  $('#tab-body').innerHTML = html;
  $('#tab-body').querySelectorAll('.row').forEach(row => {
    row.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); trade(row.dataset.good, b.dataset.act); });
  });
}

const MODE = { land: '🐎', sea: '⛵', ferry: '⛴' };
function renderTravel() {
  const here = game.loc;
  const open = [], locked = [];
  for (const l of LOCATIONS) {
    if (l.id === here.id) continue;
    const rt = game.route(l.id);
    (rt.ok ? open : locked).push({ l, rt });
  }
  open.sort((a, b) => a.rt.days - b.rt.days || a.l.name.localeCompare(b.l.name));
  let html = '';
  if (game.daysLeft <= 7) html += `<p class="hint warn">${game.daysLeft} days until winter. A journey that ends after day ${CONFIG.days} ends the game.</p>`;
  html += open.map(({ l, rt }) => `
    <button class="dest" data-loc="${l.id}">
      <div><div class="dn">${l.name} <small>${regionName(l.region)}</small></div>
        <div class="dd">${MODE[rt.mode]} ${rt.days} day${rt.days > 1 ? 's' : ''}${rt.toll ? ` · toll ${money(rt.toll)}` : ''} · <span class="risk ${rt.risk}">${rt.risk} risk</span>${rt.winter ? ' · <b class="red">past winter</b>' : ''}${!game.marketOpen(l) ? ' · market shut' : ''}</div></div>
      <span class="go">→</span>
    </button>`).join('');
  const byRegion = {};
  for (const { l, rt } of locked) (byRegion[l.region] ||= { names: [], reason: rt.reason }).names.push(l.name);
  if (Object.keys(byRegion).length) {
    html += `<h4 class="sect">Beyond your reach</h4>`;
    html += Object.entries(byRegion).map(([r, v]) => `<div class="dest locked"><div><div class="dn">🔒 ${regionName(r)}</div>
      <div class="dd">${v.names.join(', ')}</div><div class="dd"><i>${v.reason}</i></div></div></div>`).join('');
  }
  $('#tab-body').innerHTML = html;
  $('#tab-body').querySelectorAll('.dest[data-loc]').forEach(b => {
    b.onclick = () => askTravel(b.dataset.loc, true);
    b.onpointerenter = () => map.focus(b.dataset.loc);
  });
}

// ── town: goals and buildings ────────────────────────────────
function renderTown() {
  const loc = game.loc, s = game.s;
  let html = '';
  for (const gl of game.goalsHere()) html += goalCard(gl, true);
  const visibleElsewhere = GOALS.filter(gl => !game.done(gl.id) && gl.at === loc.id && !game.goalVisible(gl));
  for (const gl of visibleElsewhere) html += `<div class="card goal locked"><h3>Goal ${gl.n}: ${gl.title}</h3><p class="hint">Needs ${gl.req.goals.map(id => `goal ${goalById[id].n}`).join(' and ')} first.</p></div>`;
  const blds = game.buildingsHere();
  for (const bd of blds) html += buildingCard(bd);
  const hidden = BUILDINGS.filter(b => b.town === loc.id && !blds.includes(b));
  for (const bd of hidden) html += `<div class="card bld locked"><h3>${bd.name}</h3><p class="hint">${bd.needs ? `Opens after goal ${goalById[bd.needs].n}: ${goalById[bd.needs].title}.` : 'Opens when this region opens.'}</p></div>`;
  if (!html) html = `<p class="hint">Nothing here but the market. ${nextGoalHint()}</p>`;
  $('#tab-body').innerHTML = html;
  bindTown();
}

function nextGoalHint() {
  const gl = GOALS.find(g => !game.done(g.id) && game.goalVisible(g));
  return gl ? `Your next goal, <b>${gl.title}</b>, waits in ${locById[gl.at].name}.` : '';
}

function goalCard(gl, here) {
  const reqs = game.requirements(gl);
  const list = reqs.map(r => `<li class="${r.ok ? 'ok' : ''}">${r.ok ? '✓' : '○'} ${r.label}${r.now && !r.ok ? ` <small>(${r.now})</small>` : ''}
    ${here && r.deliver && !r.ok && game.held(r.deliver) ? `<button class="chip buy" data-deliver="${r.deliver}" data-goal="${gl.id}">Deliver ${Math.min(r.need, game.held(r.deliver))}</button>` : ''}</li>`).join('');
  let action = '';
  if (here && gl.tourney) {
    const c0 = Math.round(game.tourneyChance(false) * 100), c1 = Math.round(game.tourneyChance(true) * 100);
    const wait = game.s.day < game.s.tourneyWait;
    action = wait ? `<p class="hint">The lists reopen on day ${game.s.tourneyWait}.</p>` : `<div class="btns">
      <button class="brass" data-tourney="0" ${game.s.cash >= gl.entry ? '' : 'disabled'}>Ride yourself · ${c0}% · ${money(gl.entry)}</button>
      <button class="ghost" data-tourney="1" ${game.s.cash >= gl.entry + gl.champion ? '' : 'disabled'}>Hire a champion · ${c1}% · ${money(gl.entry + gl.champion)}</button></div>
      <p class="hint">Sellswords and armour improve your chances.</p>`;
  } else if (here) {
    action = `<div class="btns"><button class="brass" data-complete="${gl.id}" ${game.canComplete(gl) ? '' : 'disabled'}>${gl.pay ? `Pay ${money(gl.pay)} and seal the deal` : 'Complete'}</button></div>`;
  }
  return `<div class="card goal"><small class="giver">Goal ${gl.n} · ${gl.giver}</small><h3>${gl.title}</h3>
    <p>${gl.text}</p><ul class="reqs">${list}</ul>
    <p class="hint"><b>Reward:</b> ${gl.reward}<br><b>Catch:</b> ${gl.catch}</p>${action}</div>`;
}

function buildingCard(bd) {
  const s = game.s;
  let body = '';
  const btn = (attrs, label, ok, cls = 'ghost') => `<button class="${cls}" ${attrs} ${ok ? '' : 'disabled'}>${label}</button>`;
  switch (bd.service) {
    case 'bank':
      body = `<div class="kv"><span>Debt</span><b class="red">${s.debt ? coin(s.debt) : '—'}</b></div>
        <div class="kv"><span>Interest</span><b>${(game.interest * 100).toFixed(0)}% a day · limit ${money(game.maxDebt)}</b></div>
        <div class="kv"><span>Vault</span><b>${coin(s.vault)} <small>(+${CONFIG.vaultInterest * 100}%/day)</small></b></div>
        <div class="btns">${btn('data-bank="repay"', 'Repay', s.debt && s.cash, 'brass')}${btn('data-bank="borrow"', 'Borrow', game.maxBorrow())}
        ${btn('data-bank="deposit"', 'Deposit', s.cash)}${btn('data-bank="withdraw"', 'Withdraw', s.vault)}</div>`;
      break;
    case 'armor': {
      const lv = bd.levels[s.armor];
      body = `<p>You wear: <b>${s.armor ? bd.levels[s.armor - 1].name : 'nothing but a cloak'}</b>.</p>` +
        (lv ? `<div class="btns">${btn(`data-svc="armor" data-b="${bd.id}"`, `${lv.name} · ${money(lv.price)}`, s.cash >= lv.price, 'brass')}</div><p class="hint">Takes ${Math.round((1 - lv.guard) * 100)}% off damage in fights and the lists.</p>` : '<p class="hint">You have the finest armour in the realm.</p>');
      break;
    }
    case 'wagon': {
      const p = game.wagonPrice(bd);
      body = `<p>Your wagon holds <b>${s.capacity}</b>.</p>` + (p ? `<div class="btns">${btn(`data-svc="wagon" data-b="${bd.id}"`, `+25 cargo · ${money(p)}`, s.cash >= p, 'brass')}</div>` : '<p class="hint">Your wagon cannot grow any more.</p>');
      break;
    }
    case 'ship':
      body = s.ship ? '<p>You already own a cog.</p>' : `<div class="btns">${btn(`data-svc="ship" data-b="${bd.id}"`, `Buy a cog · ${money(bd.price)}`, s.cash >= bd.price, 'brass')}</div>
        <p class="hint">+${bd.extra} cargo, sea routes and islands. Crew wages ${money(bd.upkeep)} a day. Storms and reavers at sea.</p>`;
      break;
    case 'horses':
      body = s.horses ? '<p>Your horses are fed and ready.</p>' : `<div class="btns">${btn(`data-svc="horses" data-b="${bd.id}"`, `Buy horses · ${money(bd.price)}`, s.cash >= bd.price, 'brass')}</div>
        <p class="hint">Journeys between regions a third shorter. Feed ${money(bd.upkeep)} a day.</p>`;
      break;
    case 'heal': case 'citadel': {
      const p = game.healPrice(bd.perHp);
      body = `<div class="btns">${btn(`data-svc="heal" data-b="${bd.id}"`, p ? `Heal fully · ${money(p)}` : 'You are unhurt', p && s.cash >= p, 'brass')}` +
        (bd.service === 'citadel' ? btn(`data-svc="raven" data-b="${bd.id}"`, `Send ravens · ${money(bd.raven)}`, s.cash >= bd.raven) : '') + '</div>' +
        (bd.service === 'citadel' ? '<p class="hint">Ravens bring today\'s prices from every market you can trade in.</p>' : '');
      break;
    }
    case 'hire': {
      const p = game.hirePrice(bd);
      body = `<p>You lead <b>${s.sellswords}</b> sellsword${s.sellswords === 1 ? '' : 's'}.</p><div class="btns">${btn(`data-svc="hire" data-b="${bd.id}"`, `Hire one · ${money(p)}`, s.cash >= p && s.sellswords < CONFIG.maxSellswords, 'brass')}</div>
        <p class="hint">Wages ${money(bd.upkeep)} a day each. They fight for you and scare off thieves.</p>`;
      break;
    }
    case 'inn':
      body = `<div class="btns">${btn(`data-svc="rest" data-b="${bd.id}"`, `Rest a night · ${money(bd.rest)}`, s.cash >= bd.rest, 'brass')}${btn(`data-svc="rumour" data-b="${bd.id}"`, `Buy a rumour · ${money(bd.rumour)}`, s.cash >= bd.rumour)}</div>
        <p class="hint">Resting heals ${bd.restHp} but costs a day. A rumour tells you where a good sells best today.</p>`;
      break;
    case 'item':
      body = s.items[bd.item] ? '<p>They are with you.</p>' : `<div class="btns">${btn(`data-svc="item" data-b="${bd.id}"`, `Hire · ${money(bd.price)}`, s.cash >= bd.price, 'brass')}</div>`;
      break;
    case 'outfitter':
      body = `<div class="btns">${bd.items.map(it => s.items[it.item] ? `<button class="ghost" disabled>${it.name} ✓</button>` : btn(`data-svc="item" data-b="${bd.id}" data-item="${it.item}"`, `${it.name} · ${money(it.price)}`, s.cash >= it.price, 'brass')).join('')}</div>`;
      break;
    case 'fixedbuy': {
      const n = game.held(bd.good);
      body = `<p>Pays ${coin(bd.price)} for each ${goodById[bd.good].name}.</p><div class="btns">${btn(`data-svc="fixed" data-b="${bd.id}"`, n ? `Sell ${n} · ${money(n * bd.price)}` : `You have no ${goodById[bd.good].name}`, n, 'brass')}</div>`;
      break;
    }
    case 'fence': {
      const held = Object.keys(s.inventory);
      body = held.length ? held.map(id => `<div class="kv"><span>${game.held(id)} ${goodById[id].name}</span>${btn(`data-svc="fence" data-b="${bd.id}" data-good="${id}"`, `Sell · ${money(game.fencePrice(bd, id) * game.held(id))}`, true, 'chip')}</div>`).join('') : '<p class="hint">You have nothing to sell.</p>';
      break;
    }
    case 'warehouse': {
      const st = game.stored(bd.town), rows = [];
      for (const id of new Set([...Object.keys(s.inventory), ...Object.keys(st)])) {
        rows.push(`<div class="kv"><span>${goodById[id].name}: <b>${game.held(id)}</b> carried · <b>${st[id] || 0}</b> stored</span><span>
          ${btn(`data-svc="store" data-b="${bd.id}" data-good="${id}"`, 'Store', game.held(id), 'chip')}${btn(`data-svc="take" data-b="${bd.id}" data-good="${id}"`, 'Take', st[id], 'chip')}</span></div>`);
      }
      body = (rows.join('') || '<p class="hint">Nothing to store.</p>') + `<p class="hint">Rent ${money(bd.rent)} per unit per day.</p>`;
      break;
    }
  }
  return `<div class="card bld"><h3>${bd.name}</h3><p class="hint">${bd.blurb}</p>${body}</div>`;
}

function bindTown() {
  const body = $('#tab-body');
  body.querySelectorAll('[data-deliver]').forEach(b => b.onclick = () => act(game.deliver(b.dataset.goal, b.dataset.deliver)));
  body.querySelectorAll('[data-complete]').forEach(b => b.onclick = () => runEvents(game.complete(b.dataset.complete)));
  body.querySelectorAll('[data-tourney]').forEach(b => b.onclick = () => runEvents(game.enterTourney(b.dataset.tourney === '1')));
  body.querySelectorAll('[data-bank]').forEach(b => b.onclick = () => bank(b.dataset.bank));
  body.querySelectorAll('[data-svc]').forEach(b => b.onclick = async () => {
    const id = b.dataset.b, svc = b.dataset.svc, good = b.dataset.good;
    switch (svc) {
      case 'armor': return act(game.buyArmor(id));
      case 'wagon': return act(game.buyWagon(id));
      case 'ship': act(game.buyShip(id)); return syncMap();
      case 'horses': return act(game.buyHorses(id));
      case 'heal': return act(game.heal(id));
      case 'hire': return act(game.hire(id));
      case 'item': return act(game.buyItem(id, b.dataset.item));
      case 'fixed': return act(game.fixedSell(id, 1e9));
      case 'fence': return act(game.fence(id, good, 1e9));
      case 'store': return act(game.store(id, good, 1e9));
      case 'take': return act(game.take(id, good, 1e9));
      case 'rest': return runEvents(game.rest(id));
      case 'rumour': {
        const goods = GOODS.filter(gd => LOCATIONS.some(l => game.marketOpen(l) && game.marketFor(l.id, game.s.day).prices[gd.id]));
        const pick = await dialog({ title: 'Which good?', body: '<p>The innkeeper leans closer. "What are you selling?"</p>',
          actions: [...goods.map(gd => ({ label: gd.short, value: gd.id })), { label: 'Never mind', cls: 'brass', value: null }] });
        if (pick) { const r = game.rumour(id, pick); if (r.ok) { addLog(r.msg); await dialog({ title: 'A Rumour', body: `<p>${r.msg}</p>`, actions: [{ label: 'Thanks', cls: 'brass' }] }); } }
        save(); return render();
      }
      case 'raven': {
        const res = game.raven(id);
        if (!res) return;
        save(); render();
        return dialog({ title: 'Ravens Return', body: res.map(({ loc, prices }) => `<div class="raven"><b>${loc.name}</b> ${Object.entries(prices).map(([g, p]) => `<span>${goodById[g].short} ${money(p)}</span>`).join('')}</div>`).join(''),
          actions: [{ label: 'Close', cls: 'brass' }] });
      }
    }
  });
}

function act(r) {
  if (r?.msg) { addLog(r.msg); toast(r.msg); }
  save(); render();
}

// ── ledger ───────────────────────────────────────────────────
function openLedger() {
  if (!game) return;
  renderLedger();
  $('#ledger').hidden = false;
  $('#ledger-body').scrollTop = 0;
}
function closeLedger() { $('#ledger').hidden = true; }

function goalStatus(gl) {
  if (game.done(gl.id)) return `<span class="st done">✓ day ${game.s.goals[gl.id].day}</span>`;
  if (!game.goalVisible(gl)) return `<span class="st">needs ${gl.req.goals.map(id => goalById[id].n).join(' & ')}</span>`;
  return `<span class="st open">${locById[gl.at].name}</span>`;
}

function renderLedger() {
  const s = game.s, worth = game.worth;
  const inv = Object.entries(s.inventory).map(([id, i]) => `<div class="kv"><span>${goodById[id].name}</span><b>${i.qty}</b></div>`).join('') || '<p class="hint">Your wagon is empty.</p>';
  const stored = Object.entries(s.warehouse).flatMap(([t, gds]) => Object.entries(gds).map(([id, q]) => `<div class="kv"><span>${goodById[id].name} <small>in ${locById[t].name}</small></span><b>${q}</b></div>`)).join('');
  const best = s.stats.best;
  const done = game.goalsDone();
  const owned = [s.ship && 'a cog', s.horses && 'horses', s.armor && buildingById('steel').levels[s.armor - 1].name, s.items.stonecrows && 'Stone Crow guides', s.items.dornishguide && 'a Dornish guide', s.items.waterskins && 'water skins'].filter(Boolean);
  const active = GOALS.filter(gl => !game.done(gl.id) && game.goalVisible(gl));
  $('#ledger-body').innerHTML = `
    <div class="card"><h3>Standing</h3>
      <div class="kv"><span>Net worth</span><b class="${worth < 0 ? 'red' : 'gold'}">${coin(worth)}</b></div>
      <div class="kv"><span>Title</span><b>${rankFor(worth)}</b></div>
      <div class="kv"><span>Days until winter</span><b>${Math.max(0, game.daysLeft)}</b></div>
      <div class="kv"><span>Goals</span><b>${done} / 10${s.victory ? ' · the realm is ready' : ''}</b></div>
      <div class="kv"><span>Renown</span><b>+${Math.round(CONFIG.renown * done * 100)}% trade volume</b></div>
      <div class="kv"><span>Health</span><b>${s.health} / ${s.maxHealth}</b></div>
      <div class="kv"><span>Sellswords</span><b>${s.sellswords} / ${CONFIG.maxSellswords}</b></div>
      <div class="kv"><span>Cargo space</span><b>${s.capacity}</b></div>
      <div class="kv"><span>Owned</span><b>${owned.join(', ') || '—'}</b></div>
      <div class="kv"><span>Best trade</span><b>${best ? `${money(best.profit)} on ${goodById[best.good].short}` : '—'}</b></div>
    </div>
    <div class="card"><h3>Goals</h3>
      ${GOALS.map(gl => `<div class="kv goalrow"><span>${gl.n}. ${gl.title}</span>${goalStatus(gl)}</div>`).join('')}
      <p class="hint">Each goal adds renown: merchants trade more with you before prices move.</p>
    </div>
    ${active.map(gl => goalCard(gl, false)).join('')}
    <div class="card"><h3>Cargo</h3>${inv}${stored ? `<h4 class="sect">In storage</h4>${stored}` : ''}</div>
    <div class="card"><h3>Costs so far</h3>
      <div class="kv"><span>Tolls</span><b>${coin(s.stats.tolls)}</b></div>
      <div class="kv"><span>Taxes</span><b>${coin(s.stats.taxes)}</b></div>
      <div class="kv"><span>Wages, feed & rent</span><b>${coin(s.stats.upkeep)}</b></div>
      <div class="kv"><span>Interest</span><b>${coin(s.stats.interest)}</b></div>
    </div>
    <div class="card"><h3>Chronicle</h3><div class="log">${log.slice(-25).reverse().map(l => `<p>${l}</p>`).join('')}</div></div>
    <div class="card"><h3>Journey</h3>
      <div class="btns">
        <button class="ghost" id="btn-retire">Retire now</button>
        <button class="ghost" id="btn-menu">Main menu</button>
      </div>
    </div>`;
  $('#btn-retire').onclick = async () => {
    const ok = await dialog({ title: 'Retire early?', body: `<p>Your journey ends now with a net worth of <b>${money(game.worth)}</b>. Unsold cargo is worthless.</p>`,
      actions: [{ label: 'Retire', cls: 'brass', value: true }, { label: 'Keep trading', cls: 'ghost', value: false }] });
    if (ok) { closeLedger(); runEvents(game.retire()); }
  };
  $('#btn-menu').onclick = () => { save(); closeLedger(); toMenu(); };
}
const buildingById = id => BUILDINGS.find(b => b.id === id);

function toMenu() {
  $('#hud').hidden = $('#panel').hidden = true;
  $('#title').hidden = false;
  document.body.classList.add('menu');
  $('#btn-continue').hidden = !loadSave();
  layout();
  map.overview();
}

function addLog(text) { log.push(text); if (log.length > 60) log.shift(); }

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('show'), 2400);
}

// ── dialogs ──────────────────────────────────────────────────
let dialogQueue = Promise.resolve();
function dialog(opts) {
  const p = dialogQueue.then(() => openDialog(opts));
  dialogQueue = p.catch(() => {});
  return p;
}
function openDialog({ title, body, actions, tone, onOpen }) {
  return new Promise(resolve => {
    const m = $('#modal');
    m.querySelector('.dialog').className = 'dialog' + (tone ? ' ' + tone : '');
    $('#m-title').textContent = title;
    $('#m-body').innerHTML = body;
    $('#m-actions').innerHTML = '';
    for (const a of actions) {
      const b = document.createElement('button');
      b.className = a.cls || 'ghost';
      b.textContent = a.label;
      b.disabled = !!a.disabled;
      b.onclick = () => { m.hidden = true; resolve(typeof a.value === 'function' ? a.value() : a.value); };
      $('#m-actions').appendChild(b);
    }
    m.hidden = false;
    onOpen?.(m);
  });
}

// quantity picker used by trade and bank
function qtyPicker(max, initial, fmtTotal) {
  return {
    html: `<div class="qty">
        <button class="step" data-d="-1">−</button>
        <input type="range" min="0" max="${max}" value="${initial}" step="1">
        <button class="step" data-d="1">+</button>
      </div>
      <div class="qty" style="margin:0"><span class="n" id="q-n">${fmt(initial)}</span>
        <div class="total" style="flex:1"><span id="q-total">${fmtTotal(initial)}</span>
        <button class="chip" id="q-max">Max</button></div></div>`,
    bind(m) {
      const r = m.querySelector('input[type=range]');
      const upd = () => { m.querySelector('#q-n').textContent = fmt(+r.value); m.querySelector('#q-total').innerHTML = fmtTotal(+r.value); };
      r.oninput = upd;
      m.querySelectorAll('.step').forEach(b => b.onclick = () => { r.value = Math.max(0, Math.min(max, +r.value + +b.dataset.d * Math.max(1, Math.round(max / 100)))); upd(); });
      m.querySelector('#q-max').onclick = () => { r.value = max; upd(); };
      this.get = () => +r.value;
    },
  };
}

async function trade(id, mode) {
  if (busy) return;
  const gd = goodById[id];
  const max = mode === 'buy' ? game.maxBuy(id) : game.held(id);
  if (!game.s.prices[id] || !max) return;
  const tax = game.saleTax();
  const total = n => {
    if (!n) return `${mode === 'buy' ? 'Cost' : 'Earn'} ${coin(0)}`;
    const t = mode === 'buy' ? game.buyCost(id, n) : Math.round(game.sellValue(id, n) * (1 - tax));
    const profit = mode === 'sell' && game.avgCost(id) ? t - game.avgCost(id) * n : null;
    return `${mode === 'buy' ? 'Cost' : 'Earn'} ${coin(t)} <small>(${money(t / n)} each)</small>${profit != null ? ` <span class="${profit >= 0 ? 'up' : 'down'}">${profit >= 0 ? '+' : ''}${money(profit)}</span>` : ''}`;
  };
  const picker = qtyPicker(max, max, total);
  const qty = await dialog({
    title: `${mode === 'buy' ? 'Buy' : 'Sell'} ${gd.name}`,
    body: `<p>${coin(game.quote(id))} each now · you own ${game.held(id)} · space ${game.space}${gd.size > 1 ? ` · each takes ${gd.size} space` : ''}</p>
      <p class="hint">${mode === 'buy' ? 'The price rises' : 'The price falls'} as you trade big quantities in one day.${tax && mode === 'sell' ? ` ${tax * 100}% tax is taken.` : ''}</p>${picker.html}`,
    actions: [{ label: mode === 'buy' ? 'Buy' : 'Sell', cls: 'brass', value: () => picker.get() }, { label: 'Cancel', cls: 'ghost', value: 0 }],
    onOpen: m => picker.bind(m),
  });
  if (!qty) return;
  act(mode === 'buy' ? game.buy(id, qty) : game.sell(id, qty));
}

async function bank(action) {
  const s = game.s;
  const conf = {
    repay: { max: Math.min(s.cash, s.debt), title: 'Repay the Iron Bank', fn: a => game.repay(a) },
    borrow: { max: game.maxBorrow(), title: 'Borrow from the Iron Bank', fn: a => game.borrow(a) },
    deposit: { max: s.cash, title: 'Deposit in your vault', fn: a => game.deposit(a) },
    withdraw: { max: s.vault, title: 'Withdraw from your vault', fn: a => game.withdraw(a) },
  }[action];
  // choose in silver steps so the slider stays usable
  const unit = conf.max > 100000 ? 100 : 1;
  const picker = qtyPicker(Math.floor(conf.max / unit), Math.floor(conf.max / unit), n => coin(n * unit));
  const amt = await dialog({
    title: conf.title, body: picker.html,
    actions: [{ label: 'Confirm', cls: 'brass', value: () => picker.get() * unit }, { label: 'Cancel', cls: 'ghost', value: 0 }],
    onOpen: m => picker.bind(m),
  });
  if (!amt) return;
  act(conf.fn(amt === Math.floor(conf.max / unit) * unit ? conf.max : amt));
}

// ── travel ───────────────────────────────────────────────────
async function askTravel(id, fromList) {
  if (busy || !game || $('#panel').hidden) return;
  if (id === game.s.location) { map.focus(id); setTab('market'); return; }
  const loc = locById[id], rt = game.route(id);
  map.focus(id);
  if (!rt.ok) { toast(`${loc.name}: ${rt.reason}`); return; }
  const ok = await dialog({
    title: loc.name,
    body: `<p>${loc.blurb}</p>
      <p>${MODE[rt.mode]} <b>${rt.days} day${rt.days > 1 ? 's' : ''}</b> by ${rt.mode === 'land' ? 'road' : rt.mode === 'sea' ? 'sea' : 'ferry'}${rt.toll ? ` · toll ${coin(rt.toll)}` : ''} · <span class="risk ${rt.risk}">${rt.risk} risk</span></p>
      ${rt.winter ? `<p class="red">You would arrive after day ${CONFIG.days}. Winter will end your journey on the road.</p>` : ''}
      ${!game.marketOpen(loc) ? `<p class="hint">Its market is shut to you: ${game.lockReason(loc)}.</p>` : ''}
      ${rt.toll > game.s.cash ? `<p class="hint warn">You are short of the toll. The Iron Bank will add ${money(rt.toll - game.s.cash)} to your debt.</p>` : ''}`,
    actions: [{ label: 'Travel', cls: 'brass', value: true }, { label: 'Stay', cls: 'ghost', value: false }],
  });
  if (ok) go(id); else if (!fromList) map.focus(game.s.location);
}

async function go(id) {
  if (busy) return;
  busy = true;
  $('#panel').classList.add('busy');
  const from = game.s.location, rt = game.route(id);
  const events = game.travel(id);
  save();
  const moved = game.s.location === id;
  if (moved) {
    $('#panel').classList.add('collapsed'); layout();
    await map.travel(from, id, rt.mode);
    addLog(`Day ${game.s.day}. Arrived at ${game.loc.name}.`);
    syncMap();
  }
  render();
  await runEvents(events);
  busy = false;
  $('#panel').classList.remove('busy', 'collapsed');
  if (game) setTab(game.goalsHere().length ? 'town' : 'market');
}

// Show events one after another; fights and offers ask for a choice.
async function runEvents(queue) {
  queue = [...queue];
  while (queue.length) {
    const ev = queue.shift();
    if (ev.kind === 'over') { await gameOver(ev); return; }
    if (ev.kind === 'fight') {
      render();
      const choice = await dialog({
        title: ev.title, tone: 'bad',
        body: `<p>${ev.text}</p><p class="hint">Health ${game.s.health} · Sellswords ${game.s.sellswords} · Cargo ${game.cargo}</p>`,
        actions: ev.choices.map(c => ({ label: c.label, cls: c.id === 'run' || c.id === 'trial' ? 'brass' : 'ghost', disabled: c.disabled, value: c.id })),
      });
      queue.unshift(...game.resolveFight(choice));
    } else if (ev.kind === 'offer') {
      const choice = await dialog({
        title: ev.title, body: `<p>${ev.text}</p>`,
        actions: ev.choices.map(c => ({ label: c.label, cls: c.id === 'accept' ? 'brass' : 'ghost', disabled: c.disabled, value: c.id })),
      });
      queue.unshift(...game.resolveOffer(ev, choice));
      if (choice === 'accept') addLog(`${ev.title}: accepted for ${money(ev.price)}.`);
    } else if (ev.kind === 'goal') {
      addLog(`<b>Goal complete: ${ev.title}.</b>`);
      syncMap(true);
      await dialog({ title: `Goal Complete: ${ev.title}`, tone: 'good', body: `<p>${ev.text}</p>${ev.unlock.length ? `<p><b>${ev.unlock.map(regionName).join(', ')}</b> ${ev.unlock.length > 1 ? 'are' : 'is'} now open to you.</p>` : ''}`,
        actions: [{ label: 'Onward', cls: 'brass' }] });
      if (ev.unlock.length) { map.overview(); setTimeout(() => game && map.focus(game.s.location, 60), 2600); }
    } else {
      addLog(`<b>${/[.!?]$/.test(ev.title) ? ev.title : ev.title + '.'}</b> ${ev.text}`);
      await dialog({ title: ev.title, tone: ev.tone, body: `<p>${ev.text}</p>`, actions: [{ label: 'Onward', cls: 'brass' }] });
    }
    if (!game) return;
    save(); render();
  }
}

async function gameOver(ev) {
  store.del(SAVE);
  const dead = ev.reason === 'dead';
  const scores = hof();
  const qualifies = !dead && (scores.length < 10 || ev.worth > scores[scores.length - 1].worth);
  const intro = dead ? `<p>${ev.detail || 'You have died.'} Valar morghulis: all men must die, and so did you, on day ${ev.day}.</p>`
    : ev.reason === 'winter' ? `<p>Winter has come. ${ev.victory ? 'Thanks to you, the Night\'s Watch holds the Wall. Your fortune counts one and a half times.' : 'The Iron Bank tallies your accounts.'}</p>`
    : '<p>You retire from the road. The Iron Bank tallies your accounts.</p>';
  const name = await dialog({
    title: dead ? 'Valar Morghulis' : ev.victory ? 'The Realm Endures' : 'Winter Has Come',
    tone: dead ? 'bad' : 'good',
    body: `${intro}
      <div class="over-worth ${ev.worth < 0 ? 'red' : 'gold'}">${coin(ev.worth)}</div>
      <div class="over-rank">${ev.rank}</div>
      <p class="hint" style="text-align:center">Goals completed: ${ev.goals} of 10</p>
      ${qualifies ? '<p>Your name will be recorded in the Hall of Fame:</p><input class="namefield" id="hof-name" maxlength="24" placeholder="Your name" autocomplete="off">' : ''}`,
    actions: [{ label: 'Play again', cls: 'brass', value: () => $('#hof-name')?.value }],
    onOpen: () => $('#hof-name')?.focus(),
  });
  if (qualifies) {
    scores.push({ name: (name || 'A nameless trader').trim().slice(0, 24), worth: ev.worth, rank: ev.rank, goals: ev.goals, date: new Date().toISOString().slice(0, 10) });
    scores.sort((a, b) => b.worth - a.worth);
    store.set(HOF, scores.slice(0, 10));
  }
  game = null;
  toMenu();
  if (qualifies) showHof();
}

function lockedSite(site) {
  if (site.id && game) { askTravel(site.id); return; }
  toast(`${site.name} lies beyond the Wall, in the mist.`);
}

function showHelp() {
  dialog({
    title: 'How to Play',
    body: `<p>You are a trader with <b>${CONFIG.days} days</b> before winter comes. Only the Crownlands are open at first.</p>
      <p><b>Trade.</b> Prices change every day in every town. Some goods are sold everywhere. Others can only be bought in one place, such as dragonglass on Dragonstone, but fetch far more in the big towns. Big trades move the price against you.</p>
      <p><b>Money.</b> 100 bronze = 1 silver stag, 100 silver = 1 gold dragon.</p>
      <p><b>Goals.</b> Ten deals with the great lords of the realm open new regions, buildings and goods, and each one brings a catch. Tap the <b>Day</b> box for your goals. The Town tab shows what a town offers.</p>
      <p><b>Travel.</b> A day within a region, several days between regions, with tolls. A ship opens the sea and the islands. Wages, feed and interest are paid every day.</p>
      <p><b>Debt.</b> The Iron Bank's loan grows ${CONFIG.debtInterest * 100}% a day until you clear it once.</p>
      <p><b>Danger.</b> Guards and thieves on every road, more in wild regions. Sellswords and armour help.</p>
      <p><b>Winter.</b> After day ${CONFIG.winterComing} furs grow dear and the North grows cold. Supply the Night's Watch before day ${CONFIG.days} and your fortune counts one and a half times.</p>`,
    actions: [{ label: 'Got it', cls: 'brass' }],
  });
}

function showHof() {
  const s = hof();
  dialog({
    title: 'Hall of Fame',
    body: s.length ? `<table class="hof">${s.map((e, i) => `<tr><td>${i + 1}. ${escapeHtml(e.name)}<small>${escapeHtml(e.rank)} · ${e.goals ?? 0} goals · ${escapeHtml(e.date)}</small></td><td>${money(e.worth)}</td></tr>`).join('')}</table>`
      : '<p class="hint">No fortunes have been made yet.</p>',
    actions: [{ label: 'Close', cls: 'brass' }],
  });
}

function escapeHtml(t) { return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

boot();
