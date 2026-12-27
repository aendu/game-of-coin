// ─────────────────────────────────────────────────────────────
//  UI controller: glues the game logic, the voxel map and the DOM.
// ─────────────────────────────────────────────────────────────
import { Game, fmt, rankFor } from './game.js';
import { CONFIG, GOODS, LOCATIONS, REGIONS } from './data.js';
import { WorldMap } from './map3d.js';
import { goodIcon } from './icons.js';

const $ = s => document.querySelector(s);
const SAVE = 'goc.save.v1', HOF = 'goc.hof.v1';
const locById = Object.fromEntries(LOCATIONS.map(l => [l.id, l]));
const goodById = Object.fromEntries(GOODS.map(g => [g.id, g]));
const regionName = id => REGIONS.find(r => r.id === id)?.name || '';

let game = null;
let map = null;
let tab = 'market';
let busy = false;
const log = [];

// ── persistence ──────────────────────────────────────────────
// Storage can be unavailable (private mode, sandboxed frames): never let it break the game.
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const save = () => { if (game && !game.s.over) store.set(SAVE, { s: game.s, log }); };
const loadSave = () => store.get(SAVE);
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
  else {
    const covered = panel.classList.contains('collapsed') ? 64 : panel.offsetHeight;
    map.setInsets(top, covered, 0);
  }
}

function startUI() {
  $('#title').hidden = true;
  document.body.classList.remove('menu');
  $('#hud').hidden = false;
  $('#panel').hidden = false;
  $('#panel').classList.remove('collapsed');
  map.setCurrent(game.s.location);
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
  addLog(`Day 1. You arrive in King's Landing owing the Iron Bank ${fmt(CONFIG.startDebt)} gold.`);
  save();
  startUI();
  setTimeout(() => dialog({
    title: 'The Iron Bank Will Have Its Due',
    body: `<p>You stand on the docks of King's Landing with <b class="gold">${fmt(CONFIG.startCash)}</b> gold dragons,
      a creaking wagon, and a debt of <b class="red">${fmt(CONFIG.startDebt)}</b> to the Iron Bank of Braavos.
      It grows by ${CONFIG.debtInterest * 100}% every day.</p>
      <p>You have <b>${CONFIG.days} days</b> to make your fortune. Buy low, sell high, and stay out of trouble.</p>`,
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
  setStat('#h-day', `${s.day}/${CONFIG.days}`);
  setStat('#h-cash', fmt(s.cash));
  setStat('#h-debt', fmt(s.debt));
  setStat('#h-cargo', `${game.cargo}/${s.capacity}`);
  $('#h-health').style.width = Math.max(0, s.health) + '%';
  const loc = game.loc;
  $('#p-name').textContent = loc.name;
  $('#p-region').textContent = regionName(loc.region) + (game.isLastDay ? ' · final day' : '');
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  ({ market: renderMarket, travel: renderTravel, bank: renderBank })[tab]();
  if (!$('#ledger').hidden) renderLedger();
}

function setStat(sel, text) {
  const el = $(sel);
  if (el.textContent !== text) {
    el.textContent = text;
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
}

function setTab(t) {
  tab = t;
  $('#panel').classList.remove('collapsed');
  $('#tab-body').scrollTop = 0;
  render();
  layout();
}

const swatch = goodIcon;

function renderMarket() {
  const s = game.s;
  const rows = GOODS.map(g => {
    const p = s.prices[g.id], held = game.held(g.id), avg = game.avgCost(g.id);
    const trend = held && p ? (p > avg ? 'up' : p < avg ? 'down' : '') : '';
    const sub = held ? `Own ${held} · paid ${fmt(avg)}` : (p ? `${fmt(g.min)}–${fmt(g.max)}` : 'Not traded here today');
    return `<div class="row ${p ? '' : 'na'}" data-good="${g.id}">
      ${swatch(g)}
      <div><div class="name">${g.name}</div><div class="sub">${sub}</div></div>
      <div><div class="price ${trend}">${p ? fmt(p) : '—'}</div>
        <div class="btns">
          <button class="chip buy" data-act="buy" ${p && game.maxBuy(g.id) ? '' : 'disabled'}>Buy</button>
          <button class="chip" data-act="sell" ${p && held ? '' : 'disabled'}>Sell</button>
        </div></div>
    </div>`;
  }).join('');
  $('#tab-body').innerHTML = rows + `<p class="hint">${game.loc.blurb}</p>`;
  $('#tab-body').querySelectorAll('.row').forEach(row => {
    row.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); trade(row.dataset.good, b.dataset.act); });
  });
}

function renderTravel() {
  const here = game.s.location;
  const last = game.isLastDay;
  let html = last ? `<p class="hint">This is your final day. Setting out again ends your journey — sell everything first!</p>` : '';
  html += game.locations().filter(l => l.id !== here).map(l => `
    <button class="dest" data-loc="${l.id}">
      <div><div class="dn">${l.name}</div><div class="dd">${l.blurb}</div></div>
      <span class="go">${last ? 'End →' : '1 day →'}</span>
    </button>`).join('');
  const locked = REGIONS.filter(r => !game.s.unlocked.includes(r.id));
  html += `<p class="hint">Beyond the Crownlands the realm is shrouded in mist. ${locked.length} regions await future expansions.</p>`;
  html += locked.map(r => `<div class="dest locked"><div><div class="dn">🔒 ${r.name}</div><div class="dd">Uncharted</div></div></div>`).join('');
  $('#tab-body').innerHTML = html;
  $('#tab-body').querySelectorAll('.dest[data-loc]').forEach(b => {
    b.onclick = () => go(b.dataset.loc);
    b.onpointerenter = () => map.focus(b.dataset.loc);
  });
}

function renderBank() {
  const s = game.s;
  if (!game.canBank()) {
    $('#tab-body').innerHTML = `
      <div class="card"><h3>Iron Bank of Braavos</h3>
        <p>The Iron Bank keeps its counting house in <b>King's Landing</b>. Your debt grows by
        ${CONFIG.debtInterest * 100}% a day wherever you are.</p>
        <div class="kv"><span>Debt</span><b class="red">${fmt(s.debt)}</b></div>
        <div class="kv"><span>Vault</span><b class="gold">${fmt(s.vault)}</b></div>
      </div>`;
    return;
  }
  $('#tab-body').innerHTML = `
    <div class="card"><h3>Your Debt</h3>
      <div class="big red">${fmt(s.debt)}</div>
      <p class="hint" style="margin:4px 0">Grows ${CONFIG.debtInterest * 100}% per day. Max loan ${fmt(CONFIG.maxDebt)}.</p>
      <div class="btns">
        <button class="brass" data-bank="repay" ${s.debt && s.cash ? '' : 'disabled'}>Repay</button>
        <button class="ghost" data-bank="borrow" ${game.maxBorrow() ? '' : 'disabled'}>Borrow</button>
      </div>
    </div>
    <div class="card"><h3>Your Vault</h3>
      <div class="big gold">${fmt(s.vault)}</div>
      <p class="hint" style="margin:4px 0">Earns ${CONFIG.vaultInterest * 100}% per day. Safe from thieves.</p>
      <div class="btns">
        <button class="brass" data-bank="deposit" ${s.cash ? '' : 'disabled'}>Deposit</button>
        <button class="ghost" data-bank="withdraw" ${s.vault ? '' : 'disabled'}>Withdraw</button>
      </div>
    </div>`;
  $('#tab-body').querySelectorAll('[data-bank]').forEach(b => b.onclick = () => bank(b.dataset.bank));
}

// Full-screen ledger, opened from the Day box in the top bar.
function openLedger() {
  if (!game) return;
  renderLedger();
  $('#ledger').hidden = false;
  $('#ledger-body').scrollTop = 0;
}
function closeLedger() { $('#ledger').hidden = true; }

function renderLedger() {
  const s = game.s, worth = game.worth;
  const inv = Object.entries(s.inventory).map(([id, i]) => `<div class="kv"><span>${goodById[id].name}</span><b>${i.qty}</b></div>`).join('')
    || '<p class="hint">Your wagon is empty.</p>';
  const best = s.stats.best;
  $('#ledger-body').innerHTML = `
    <div class="card"><h3>Standing</h3>
      <div class="kv"><span>Net worth</span><b class="${worth < 0 ? 'red' : 'gold'}">${fmt(worth)}</b></div>
      <div class="kv"><span>Title</span><b>${rankFor(worth)}</b></div>
      <div class="kv"><span>Days left</span><b>${game.daysLeft}</b></div>
      <div class="kv"><span>Health</span><b>${s.health}</b></div>
      <div class="kv"><span>Sellswords</span><b>${s.sellswords} / ${CONFIG.maxSellswords}</b></div>
      <div class="kv"><span>Wagon space</span><b>${s.capacity}</b></div>
      <div class="kv"><span>Best trade</span><b>${best ? `${fmt(best.profit)} on ${goodById[best.good].short}` : '—'}</b></div>
    </div>
    <div class="card"><h3>Cargo</h3>${inv}</div>
    <div class="card"><h3>Chronicle</h3><div class="log">${log.slice(-25).reverse().map(l => `<p>${l}</p>`).join('')}</div></div>
    <div class="card"><h3>Journey</h3>
      <div class="btns">
        <button class="ghost" id="btn-retire">Retire now</button>
        <button class="ghost" id="btn-menu">Main menu</button>
      </div>
    </div>`;
  $('#btn-retire').onclick = async () => {
    const ok = await dialog({ title: 'Retire early?', body: `<p>Your journey ends now with a net worth of <b>${fmt(game.worth)}</b>. Unsold cargo is worthless.</p>`,
      actions: [{ label: 'Retire', cls: 'brass', value: true }, { label: 'Keep trading', cls: 'ghost', value: false }] });
    if (ok) { closeLedger(); runEvents(game.retire()); }
  };
  $('#btn-menu').onclick = () => { save(); closeLedger(); toMenu(); };
}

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
  toast.h = setTimeout(() => t.classList.remove('show'), 2200);
}

// ── dialogs ──────────────────────────────────────────────────
// Dialogs are queued so two never fight over the modal.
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
      b.onclick = () => { if (a.validate && !a.validate()) return; m.hidden = true; resolve(typeof a.value === 'function' ? a.value() : a.value); };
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
      <div class="qty" style="margin:0"><span class="n" id="q-n">${initial}</span>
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
  const g = goodById[id], p = game.s.prices[id];
  const max = mode === 'buy' ? game.maxBuy(id) : game.held(id);
  if (!p || !max) return;
  const picker = qtyPicker(max, max, n => `${mode === 'buy' ? 'Cost' : 'Earn'} <b>${fmt(n * p)}</b>${mode === 'sell' && game.avgCost(id) ? profitTag(n, p, game.avgCost(id)) : ''}`);
  const qty = await dialog({
    title: `${mode === 'buy' ? 'Buy' : 'Sell'} ${g.name}`,
    body: `<p>${fmt(p)} gold each · you own ${game.held(id)} · space ${game.space}</p>${picker.html}`,
    actions: [{ label: mode === 'buy' ? 'Buy' : 'Sell', cls: 'brass', value: () => picker.get() }, { label: 'Cancel', cls: 'ghost', value: 0 }],
    onOpen: m => picker.bind(m),
  });
  if (!qty) return;
  const res = mode === 'buy' ? game.buy(id, qty) : game.sell(id, qty);
  if (res.ok) { addLog(res.msg); toast(res.msg); }
  save(); render();
}

function profitTag(n, p, avg) {
  const d = Math.round((p - avg) * n);
  return ` <span class="${d >= 0 ? 'up' : 'down'}">(${d >= 0 ? '+' : ''}${fmt(d)})</span>`;
}

async function bank(action) {
  const s = game.s;
  const conf = {
    repay: { max: Math.min(s.cash, s.debt), title: 'Repay the Iron Bank', fn: a => game.repay(a) },
    borrow: { max: game.maxBorrow(), title: 'Borrow from the Iron Bank', fn: a => game.borrow(a) },
    deposit: { max: s.cash, title: 'Deposit in your vault', fn: a => game.deposit(a) },
    withdraw: { max: s.vault, title: 'Withdraw from your vault', fn: a => game.withdraw(a) },
  }[action];
  const picker = qtyPicker(conf.max, conf.max, n => `<b>${fmt(n)}</b> gold`);
  const amt = await dialog({
    title: conf.title, body: picker.html,
    actions: [{ label: 'Confirm', cls: 'brass', value: () => picker.get() }, { label: 'Cancel', cls: 'ghost', value: 0 }],
    onOpen: m => picker.bind(m),
  });
  if (!amt) return;
  const r = conf.fn(amt);
  if (r.ok) { addLog(r.msg); toast(r.msg); }
  save(); render();
}

// ── travel ───────────────────────────────────────────────────
async function askTravel(id) {
  if (busy || !game || $('#panel').hidden) return;
  if (id === game.s.location) { map.focus(id); setTab('market'); return; }
  const loc = locById[id];
  map.focus(id);
  const ok = await dialog({
    title: loc.name,
    body: `<p>${loc.blurb}</p><p class="hint">${game.isLastDay ? 'Travelling now ends your journey.' : 'The journey takes one day.'}</p>`,
    actions: [{ label: game.isLastDay ? 'End journey' : 'Travel', cls: 'brass', value: true }, { label: 'Stay', cls: 'ghost', value: false }],
  });
  if (ok) go(id); else map.focus(game.s.location);
}

async function go(id) {
  if (busy) return;
  if (game.isLastDay) return runEvents(game.travel(id));
  busy = true;
  $('#panel').classList.add('busy');
  const from = game.s.location;
  const events = game.travel(id);
  save();
  $('#panel').classList.add('collapsed'); layout();
  await map.travel(from, id);
  addLog(`Day ${game.s.day}. Arrived at ${game.loc.name}.`);
  render();
  await runEvents(events);
  busy = false;
  $('#panel').classList.remove('busy', 'collapsed');
  setTab('market');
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
        actions: ev.choices.map(c => ({ label: c.label, cls: c.id === 'run' ? 'brass' : 'ghost', disabled: c.disabled, value: c.id })),
      });
      queue.unshift(...game.resolveFight(choice));
    } else if (ev.kind === 'offer') {
      const choice = await dialog({
        title: ev.title, body: `<p>${ev.text}</p>`,
        actions: ev.choices.map(c => ({ label: c.label, cls: c.id === 'accept' ? 'brass' : 'ghost', disabled: c.disabled, value: c.id })),
      });
      queue.unshift(...game.resolveOffer(ev, choice));
      if (choice === 'accept') addLog(`${ev.title}: accepted for ${fmt(ev.price)}.`);
    } else {
      addLog(`<b>${/[.!?]$/.test(ev.title) ? ev.title : ev.title + '.'}</b> ${ev.text}`);
      await dialog({ title: ev.title, tone: ev.tone, body: `<p>${ev.text}</p>`, actions: [{ label: 'Onward', cls: 'brass' }] });
    }
    save(); render();
  }
}

async function gameOver(ev) {
  store.del(SAVE);
  const dead = ev.reason === 'dead';
  const scores = hof();
  const qualifies = !dead && (scores.length < 10 || ev.worth > scores[scores.length - 1].worth);
  const name = await dialog({
    title: dead ? 'Valar Morghulis' : 'Your Journey Ends',
    tone: dead ? 'bad' : 'good',
    body: `${dead ? `<p>${ev.detail || 'You have died.'} All men must die — and so did you, on day ${ev.day}.</p>` :
      `<p>After ${CONFIG.days} days on the road, the Iron Bank tallies your accounts.</p>`}
      <div class="over-worth ${ev.worth < 0 ? 'red' : 'gold'}">${fmt(ev.worth)}</div>
      <div class="over-rank">${ev.rank}</div>
      ${qualifies ? '<p>Your name will be recorded in the Hall of Fame:</p><input class="namefield" id="hof-name" maxlength="24" placeholder="Your name" autocomplete="off">' : ''}`,
    actions: [{ label: 'Play again', cls: 'brass', value: () => $('#hof-name')?.value }],
    onOpen: () => $('#hof-name')?.focus(),
  });
  if (qualifies) {
    scores.push({ name: (name || 'A nameless trader').trim().slice(0, 24), worth: ev.worth, rank: ev.rank, date: new Date().toISOString().slice(0, 10) });
    scores.sort((a, b) => b.worth - a.worth);
    store.set(HOF, scores.slice(0, 10));
  }
  game = null;
  toMenu();
  if (qualifies) showHof();
}

function lockedSite(site) {
  toast(`${site.name} lies beyond the mist — coming in a future expansion.`);
}

function showHelp() {
  dialog({
    title: 'How to Play',
    body: `<p>You are a trader with ${CONFIG.days} days to grow rich in the Crownlands.</p>
      <p><b>Trade.</b> Prices change every day in every town. Buy goods cheap, haul them in your wagon, sell them dear. Watch the market news for crashes and booms.</p>
      <p><b>Travel.</b> Tap a castle on the map, or use the Travel tab. Each journey takes one day.</p>
      <p><b>Debt.</b> You owe the Iron Bank ${fmt(CONFIG.startDebt)}, growing ${CONFIG.debtInterest * 100}% daily. Repay it in King's Landing, where you can also keep gold safe in a vault.</p>
      <p><b>Danger.</b> Guards may stop you — run, bribe, surrender your cargo or fight (if you've hired sellswords). Thieves lurk on every road.</p>
      <p><b>Map.</b> Drag to pan, pinch or scroll to zoom. The rest of the realm will open in future expansions.</p>
      <p>Your score is your gold plus vault minus debt when the ${CONFIG.days} days are up.</p>`,
    actions: [{ label: 'Got it', cls: 'brass' }],
  });
}

function showHof() {
  const s = hof();
  dialog({
    title: 'Hall of Fame',
    body: s.length ? `<table class="hof">${s.map((e, i) => `<tr><td>${i + 1}. ${escapeHtml(e.name)}<small>${e.rank} · ${e.date}</small></td><td>${fmt(e.worth)}</td></tr>`).join('')}</table>`
      : '<p class="hint">No fortunes have been made yet.</p>',
    actions: [{ label: 'Close', cls: 'brass' }],
  });
}

function escapeHtml(t) { return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

boot();
