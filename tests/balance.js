// Balance check: bots play full 120-day campaigns through the same API the UI
// uses. They only know what a player sees: today's quotes in the town they are
// in, the price ranges, and which towns trade which goods.
// Run: node tests/balance.js [games-per-strategy] [strategy]
//
//  goals  – chases the goals one at a time, in order, trading in between
//  trader – never leaves the Crownlands and ignores goals
//  naive  – buys anything below average, sells at any profit, no upgrades
import { Game, goodById, locById, canBuyAt, canSellAt, money } from '../js/game.js';
import { GOODS, GOALS, LOCATIONS, BUILDINGS, CONFIG, G, S } from '../js/data.js';

export function seeded(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const size = id => goodById[id].size || 1;
const homeMid = gd => (gd.min + gd.max) / 2;
const awayMid = gd => gd.away ? (gd.min * gd.away[0] + gd.max * gd.away[1]) / 2 : homeMid(gd);
const ORDER = (process.env.ORDER || 'debts,writ,frey,tourney,roar,vale,iron,onions,dorne,night').split(',');

export class Bot {
  constructor(strategy, seed) {
    this.strategy = strategy;
    this.rand = seeded(seed * 7919 + 13);
    this.game = new Game(null, seeded(seed));
    this.visited = new Set(['kings-landing']);
    this.log = [];
  }
  get s() { return this.game.s; }

  // The one goal the bot is working on now.
  goal() {
    if (this.strategy !== 'goals') return null;
    const g = this.game, s = this.s;
    // a goal is worth pursuing only once the next step is affordable
    const actionable = gl => {
      if (gl.tourney) return s.cash > 450 * G;
      if (gl.req.ship && !s.ship) return s.cash > 650 * G;
      if (gl.id === 'night') return s.day >= 60 || s.cash > 6000 * G;
      if (gl.id === 'dorne') return s.cash > 2200 * G;
      if (gl.id === 'vale') return s.cash > 600 * G;
      return true;
    };
    this.skip ||= {};
    if (this.current && !g.done(this.current.id) && s.day - this.since > 25 && !this.started(this.current)) { this.skip[this.current.id] = s.day + 20; this.current = null; }
    if (this.current && !g.done(this.current.id) && (actionable(this.current) || this.started(this.current))) return this.current;
    this.current = null;
    const pickUp = gl => { this.since = s.day; return (this.current = gl); };
    if (g.done('frey') && g.done('tourney') && !g.done('night') && s.day >= 60 && actionable(GOALS.find(x => x.id === 'night'))) return pickUp(GOALS.find(x => x.id === 'night'));
    for (const id of ORDER) {
      const gl = GOALS.find(x => x.id === id);
      if (!g.done(id) && g.goalVisible(gl) && actionable(gl) && !(this.skip[id] > s.day)) return pickUp(gl);
    }
    return null;
  }
  started(gl) { return Object.values(this.game.goal(gl.id).delivered).some(q => q > 0); }
  needs() {
    const gl = this.goal(), out = {};
    if (!gl?.deliver) return out;
    const st = this.game.goal(gl.id);
    for (const [id, q] of Object.entries(gl.deliver)) out[id] = q - (st.delivered[id] || 0);
    return out;
  }
  // a town the bot should head to for its goal, if any
  goalTarget() {
    const g = this.game, s = this.s, gl = this.goal();
    if (!gl) return null;
    const reqs = g.requirements(gl);
    const blocking = reqs.filter(r => !r.ok && !r.deliver && !r.pay);
    if (gl.req.ship && !s.ship) {
      const yard = BUILDINGS.find(b => b.service === 'ship' && g.isOpen(locById[b.town].region));
      if (s.cash > yard.price * 1.25) return yard.town;
      return null;
    }
    if (gl.req.item && !s.items[gl.req.item]) {
      const bd = BUILDINGS.find(b => b.item === gl.req.item || b.items?.some(i => i.item === gl.req.item));
      const price = bd.price || bd.items.find(i => i.item === gl.req.item).price;
      if (s.cash > price * 1.3 && g.reachable(locById[bd.town])) return bd.town;
      return null;
    }
    if (gl.req.wins && s.stats.wins < gl.req.wins && s.sellswords < 3 && s.cash > 200 * G && s.location !== 'harrenhal') return 'harrenhal';
    if (gl.tourney) {
      const champ = s.cash > (gl.entry + gl.champion) * 2;
      if (s.day >= s.tourneyWait && g.tourneyChance(champ) >= 0.45 && s.cash > (gl.entry + (champ ? gl.champion : 0)) * 1.5) return gl.at;
      return null;
    }
    if (blocking.length) return null;
    if (gl.deliver && s.wagon < 3 && s.cash > 250 * G && s.location !== 'stokeworth') return 'stokeworth';
    if (gl.deliver && !s.ship && s.cash > 1100 * G) { const yard = BUILDINGS.find(b => b.service === 'ship'); if (s.location !== yard.town) return yard.town; }
    const need = this.needs();
    const undelivered = Object.entries(need).filter(([, q]) => q > 0);
    const carrying = undelivered.reduce((a, [id, q]) => a + Math.min(q, this.game.held(id)), 0);
    const remaining = undelivered.reduce((a, [, q]) => a + q, 0);
    const payOk = !gl.pay || s.cash >= gl.pay;
    // go when we carry everything, or a full load towards it
    if (payOk && (remaining === 0 || carrying >= Math.min(remaining, this.s.capacity * 0.6))) return gl.at;
    // otherwise fetch what is missing from the nearest town that sells it
    if (s.cash < 30 * G) return null;
    let best = null;
    for (const [id, q] of undelivered) {
      if (this.game.held(id) >= q) continue;
      for (const l of LOCATIONS) {
        if (!canBuyAt(goodById[id], l) || !this.game.marketOpen(l)) continue;
        const rt = this.game.route(l.id);
        if (l.id === s.location) return null;        // already here: buy, then move on
        if (rt.ok && (!best || rt.days < best.days)) best = { id: l.id, days: rt.days };
      }
    }
    return best?.id || null;
  }

  resolve(queue) {
    const g = this.game;
    while (queue.length && !this.s.over) {
      const ev = queue.shift();
      if (ev.kind === 'fight') {
        let c;
        if (ev.choices[0].id === 'trial') c = g.trialChance() > 0.6 ? 'trial' : 'confess';
        else {
          const open = ev.choices.filter(x => !x.disabled).map(x => x.id);
          const cargoValue = Object.values(this.s.inventory).reduce((a, i) => a + i.cost, 0);
          if (open.includes('fight') && this.s.sellswords >= 2 && this.s.health > 40) c = 'fight';
          else if (open.includes('bribe') && g.bribeCost() < cargoValue * 0.5) c = 'bribe';
          else if (this.s.health < 25 && cargoValue < g.bribeCost() * 3) c = 'surrender';
          else c = 'run';
        }
        queue.unshift(...g.resolveFight(c));
      } else if (ev.kind === 'offer') {
        let ok = false;
        if (ev.offer === 'sellsword') ok = this.strategy !== 'naive' && this.s.sellswords < 3 && this.s.cash > ev.price * 8;
        if (ev.offer === 'wagon') ok = this.strategy !== 'naive' && this.s.cash > ev.price * 4;
        if (ev.offer === 'maester') ok = this.s.health < 60 && this.s.cash > ev.price * 2;
        queue.unshift(...g.resolveOffer(ev, ok ? 'accept' : 'decline'));
      }
    }
  }

  atTown() {
    const g = this.game, s = this.s, here = g.loc;
    const gl = this.goal();

    // goal work
    if (gl && gl.at === here.id && g.atGoal(gl)) {
      for (const id of Object.keys(gl.deliver || {})) g.deliver(gl.id, id);
      if (gl.tourney) {
        const champ = s.cash > (gl.entry + gl.champion) * 2;
        if (g.tourneyChance(champ) >= 0.45 && s.health > 50) this.resolve(g.enterTourney(champ));
      } else if (g.canComplete(gl)) this.resolve(g.complete(gl.id));
    }
    if (s.over) return;
    const needs = this.needs();

    // buildings
    for (const bd of g.buildingsHere()) {
      if ((bd.service === 'heal' || bd.service === 'citadel') && s.health < 70 && g.healPrice(bd.perHp) < s.cash * 0.3) g.heal(bd.id);
      if (this.strategy === 'naive') continue;
      if (bd.service === 'wagon') { let p; while ((p = g.wagonPrice(bd)) && s.cash > p * (this.strategy === 'goals' ? 2 : 4)) g.buyWagon(bd.id); }
      if (bd.service === 'armor') { const lv = bd.levels[s.armor]; if (lv && s.cash > lv.price * 5) g.buyArmor(bd.id); }
      while (bd.service === 'hire' && s.sellswords < 3 && s.cash > g.hirePrice(bd) * (this.goal()?.req.wins ? 2 : 6)) g.hire(bd.id);
      if (this.strategy !== 'goals') continue;
      if (bd.service === 'ship' && !s.ship && (gl?.req.ship || (gl?.deliver && s.cash > bd.price * 2.5)) && s.cash > bd.price * 1.2) g.buyShip(bd.id);
      if (bd.service === 'horses' && !s.horses && s.unlocked.length >= 2 && s.cash > bd.price * 4) g.buyHorses(bd.id);
      if (bd.service === 'item' && !s.items[bd.item] && gl?.req.item === bd.item && s.cash > bd.price * 1.1) g.buyItem(bd.id);
      if (bd.service === 'outfitter') for (const it of bd.items) if (!s.items[it.item] && (it.item === gl?.req.item || g.done('tourney')) && s.cash > it.price * 2) g.buyItem(bd.id, it.item);
      if (bd.service === 'fixedbuy' && g.held(bd.good) && !needs[bd.good] && bd.price > g.quote(bd.good)) g.fixedSell(bd.id, g.held(bd.good));
    }

    // sell
    for (const id of Object.keys(s.inventory)) {
      if (!s.prices[id]) continue;
      const keep = Math.min(g.held(id), Math.max(0, needs[id] || 0));
      const avg = g.avgCost(id), gd = goodById[id];
      const fair = canBuyAt(gd, here) ? gd.min + (gd.max - gd.min) * 0.65 : awayMid(gd) * 0.9;
      const endgame = CONFIG.days - s.day <= 6;
      const bar = endgame ? 1 : this.strategy === 'naive' ? (avg || 0) * 1.05 : Math.min(avg ? avg * 1.25 : Infinity, fair);
      const batch = Math.max(1, Math.round(g.volume(id) / 4));
      while (g.held(id) > keep && g.quote(id) >= bar) g.sell(id, Math.min(batch, g.held(id) - keep));
    }

    // bank: clear the debt once it is comfortably affordable
    if (g.canBank() && s.debt > 0 && (s.cash > s.debt * 1.6 + 20 * G || (gl?.id === 'debts' && s.cash > s.debt + 15 * G))) g.repay(s.debt);

    // buy: goal goods first, then bargains
    const heading = this.goalTarget();
    const reserve = Math.max(50 * S, Math.min(5 * G, s.cash * 0.05)) + (heading && gl?.pay ? gl.pay : 0);
    const buyWhile = (id, cap, ok) => {
      const batch = Math.max(1, Math.round(g.volume(id) / 4));
      let bought = 0;
      while (bought < cap && ok(g.quote(id))) {
        const q = Math.min(batch, cap - bought, g.maxBuy(id));
        if (q <= 0 || s.cash - g.buyCost(id, q) < reserve) break;
        g.buy(id, q); bought += q;
      }
    };
    // near winter: sell up, buy nothing (unsold cargo is worthless at the end)
    const left = CONFIG.days - s.day;
    if (left <= 6 || (gl?.id === 'night' && left <= 15 && !this.started(gl))) return;
    const goalBudget = s.cash * 0.5;
    const startCash = s.cash;
    for (const [id, q] of Object.entries(needs)) {
      if (q <= 0 || !s.prices[id] || !g.canBuyHere(id)) continue;
      buyWhile(id, q - g.held(id), p => p <= homeMid(goodById[id]) * 1.15 && startCash - s.cash < goalBudget);
    }
    const cands = GOODS.filter(gd => g.canBuyHere(gd.id)).map(gd => {
      const p = g.quote(gd.id);
      const exp = gd.buy[0] === '*' ? homeMid(gd) : awayMid(gd);
      const sellable = LOCATIONS.some(l => l.id !== here.id && g.marketOpen(l) && canSellAt(gd, l) && (this.strategy !== 'trader' || l.region === 'crownlands'));
      return { gd, exp, margin: sellable ? (exp - p) / size(gd.id) : -1 };
    }).filter(c => c.margin > 0).sort((a, b) => b.margin - a.margin);
    const limit = this.strategy === 'naive' ? 1 : 0.82;
    for (const c of cands) buyWhile(c.gd.id, 1e9, p => p < c.exp * limit);
  }

  chooseDest() {
    const g = this.game, s = this.s, needs = this.needs();
    const target = this.goalTarget();
    if (target && target !== s.location) {
      const rt = g.route(target);
      const cold = (locById[target].region === 'north' || g.loc.region === 'north') && s.day + rt.days >= CONFIG.coldFrom && g.held('furs') < 10;
      if (rt.ok && rt.toll <= s.cash && !rt.winter && !cold) return target;
    }
    let best = null;
    const daily = s.debt * g.interest + s.sellswords * 30 * S + (s.horses ? 50 * S : 0) + (s.ship ? G : 0);
    for (const l of LOCATIONS) {
      if (l.id === s.location) continue;
      if (this.strategy === 'trader' && l.region !== 'crownlands') continue;
      const rt = g.route(l.id);
      if (!rt.ok || (rt.toll > s.cash * 0.3 && rt.crossing) || (rt.winter && s.day + rt.days > CONFIG.days)) continue;
      if (rt.days > (this.strategy === 'goals' ? 3 : 2)) continue;
      const north = l.region === 'north' || g.loc.region === 'north';
      if (north && s.day + rt.days >= CONFIG.coldFrom && g.held('furs') < 10) continue;
      let score = 0;
      if (g.marketOpen(l)) {
        for (const [id, i] of Object.entries(s.inventory)) {
          const gd = goodById[id];
          const free = i.qty - Math.min(i.qty, Math.max(0, needs[id] || 0));
          if (!free || !canSellAt(gd, l)) continue;
          score += Math.max(0, (canBuyAt(gd, l) ? homeMid(gd) : awayMid(gd)) - g.avgCost(id)) * free;
        }
        // towns selling goods you can only get there: what a load would earn
        for (const gd of GOODS) {
          if (!canBuyAt(gd, l) || gd.buy[0] === '*') continue;
          const units = Math.min(s.capacity / size(gd.id), s.cash / homeMid(gd), g.volume(gd.id, l) * 0.8);
          score += Math.max(0, awayMid(gd) - homeMid(gd)) * units * 0.4 * (needs[gd.id] > 0 ? 2 : 1);
        }
      }
      score -= rt.days * (daily + 3 * G) + rt.toll;
      score *= 0.75 + this.rand() * 0.5;
      if (!best || score > best.score) best = { id: l.id, score };
    }
    return best?.id;
  }

  play() {
    const g = this.game;
    let guard = 0;
    while (!this.s.over && guard++ < 400) {
      this.atTown();
      if (this.s.over) break;
      const dest = this.chooseDest();
      if (!dest) { this.resolve(g.retire()); break; }
      this.visited.add(dest);
      const before = this.s.day;
      this.log.push(`d${this.s.day} ${g.loc.name} → ${locById[dest].name} cash ${money(this.s.cash)} debt ${money(this.s.debt)}`);
      this.resolve(g.travel(dest));
      for (const d of [30, 60, 90]) if (before < d && this.s.day >= d) (this.snap ||= {})[d] = g.worth;
    }
    if (!this.s.over) this.resolve(g.retire());
    return this.s;
  }
}

const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
const fmtg = n => Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '–';

export function report(strategy, N) {
  const res = [], snaps = { 30: [], 60: [], 90: [] };
  for (let i = 0; i < N; i++) {
    const bot = new Bot(strategy, i + 1);
    res.push(bot.play());
    for (const d of [30, 60, 90]) if (bot.snap?.[d] != null) snaps[d].push(bot.snap[d]);
  }
  const worth = res.map(s => s.over.worth);
  const dead = res.filter(s => s.over.reason === 'dead');
  const lines = [`\n=== ${strategy} (${N} games) ===`,
    `final worth (gold): p10 ${fmtg(pct(worth, 0.1))} · median ${fmtg(pct(worth, 0.5))} · p90 ${fmtg(pct(worth, 0.9))} · max ${fmtg(Math.max(...worth))}`,
    `worth by day (median gold): d30 ${fmtg(pct(snaps[30], 0.5))} · d60 ${fmtg(pct(snaps[60], 0.5))} · d90 ${fmtg(pct(snaps[90], 0.5))}`,
    `deaths ${Math.round(dead.length / N * 100)}% · victories ${Math.round(res.filter(s => s.victory).length / N * 100)}% · goals done: median ${pct(res.map(s => s.over.goals), 0.5)}, p90 ${pct(res.map(s => s.over.goals), 0.9)}`];
  if (dead.length) lines.push(`  deaths: ${Object.entries(dead.reduce((a, s) => (a[s.over.detail] = (a[s.over.detail] || 0) + 1, a), {})).map(([k, v]) => `${k} ×${v}`).join(' | ')}`);
  for (const gl of GOALS) {
    const days = res.map(s => s.goals[gl.id]?.done ? s.goals[gl.id].day : null).filter(x => x != null);
    if (days.length) lines.push(`  goal ${String(gl.n).padStart(2)} ${gl.title.padEnd(34)} ${String(Math.round(days.length / N * 100)).padStart(3)}%   day p10 ${pct(days, 0.1)} · median ${pct(days, 0.5)} · p90 ${pct(days, 0.9)}`);
    else if (strategy === 'goals') lines.push(`  goal ${String(gl.n).padStart(2)} ${gl.title.padEnd(34)}   0%`);
  }
  const avg = k => fmtg(res.reduce((a, s) => a + s.stats[k], 0) / N);
  lines.push(`  avg spent (gold): tolls ${avg('tolls')} · taxes ${avg('taxes')} · upkeep ${avg('upkeep')} · interest ${avg('interest')} · fights ${fmtg(res.reduce((a, s) => a + s.stats.fights, 0) / N)} (won ${fmtg(res.reduce((a, s) => a + s.stats.wins, 0) / N)})`);
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const N = +process.argv[2] || 200;
  for (const st of process.argv[3] ? [process.argv[3]] : ['goals', 'trader', 'naive']) console.log(report(st, N));
}
