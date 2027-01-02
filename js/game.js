// ─────────────────────────────────────────────────────────────
//  Game logic. Pure: no DOM, no three.js. Actions return a list
//  of "events" (messages / choices) for the UI to show.
//  All money is in bronze pennies.
// ─────────────────────────────────────────────────────────────
import { CONFIG, GOODS, LOCATIONS, REGIONS, RANKS, GOALS, BUILDINGS, G, S } from './data.js';

export const goodById = Object.fromEntries(GOODS.map(g => [g.id, g]));
export const locById = Object.fromEntries(LOCATIONS.map(l => [l.id, l]));
export const regionById = Object.fromEntries(REGIONS.map(r => [r.id, r]));
export const goalById = Object.fromEntries(GOALS.map(g => [g.id, g]));
export const buildingById = Object.fromEntries(BUILDINGS.map(b => [b.id, b]));
const locIndex = Object.fromEntries(LOCATIONS.map((l, i) => [l.id, i]));

export const fmt = n => Math.round(n).toLocaleString('en-US');

// 123456 bronze → "12g 34s" (short) or "12g 34s 56b" (exact)
export function money(v, exact = false) {
  const neg = v < 0;
  v = Math.abs(Math.round(v));
  const gg = Math.floor(v / G), ss = Math.floor((v % G) / S), bb = v % S;
  let parts;
  if (exact) parts = [gg && `${fmt(gg)}g`, ss && `${ss}s`, bb && `${bb}b`];
  else if (gg >= 1000) parts = [`${fmt(gg)}g`];
  else if (gg > 0) parts = [`${gg}g`, ss && `${ss}s`];
  else if (ss > 0) parts = [`${ss}s`, bb && `${bb}b`];
  else parts = [`${bb}b`];
  parts = parts.filter(Boolean);
  return (neg ? '-' : '') + (parts.length ? parts.join(' ') : '0b');
}

export function rankFor(worth) {
  let r = RANKS[0];
  for (const rank of RANKS) if (worth >= rank.min) r = rank;
  return r.title;
}

// deterministic RNG for markets (same town + day → same prices)
function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const matches = (rule, loc) => rule === '*' || (rule[0] === '#' ? (loc.tags || []).includes(rule.slice(1)) : rule === loc.id);
export const canBuyAt = (good, loc) => good.buy.some(r => matches(r, loc));
export const canSellAt = (good, loc) => canBuyAt(good, loc) || (good.sell || []).some(r => matches(r, loc));
const size = id => goodById[id].size || 1;

export class Game {
  constructor(state, rng = Math.random) {
    this.rng = rng;
    this.s = state || Game.newState(rng);
    if (!this.s.prices) this.s.prices = this.marketFor(this.s.location, this.s.day).prices;
  }

  static newState(rng = Math.random) {
    return {
      v: 2,
      seed: Math.floor(rng() * 2 ** 31),
      day: 1,
      cash: CONFIG.startCash,
      debt: CONFIG.startDebt,
      vault: 0,
      health: CONFIG.startHealth,
      maxHealth: CONFIG.startHealth,
      capacity: CONFIG.startCapacity,
      wagon: 0, armor: 0, sellswords: 0, ship: false, horses: false, items: {},
      location: CONFIG.homeLocation,
      inventory: {},          // id -> { qty, cost }
      warehouse: {},          // townId -> { goodId: qty }
      prices: null,
      unlocked: REGIONS.filter(r => r.unlocked).map(r => r.id),
      goals: {},              // id -> { done, day, delivered: {} }
      tourneyWait: 0,
      reaver: false, victory: false,
      flags: {},
      fight: null,
      over: null,
      stats: { bought: 0, sold: 0, fights: 0, wins: 0, best: null, tolls: 0, taxes: 0, upkeep: 0, interest: 0 },
    };
  }

  // ── helpers ────────────────────────────────────────────────
  r(a, b) { return a + this.rng() * (b - a); }
  ri(a, b) { return Math.floor(this.r(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }

  get loc() { return locById[this.s.location]; }
  get region() { return regionById[this.loc.region]; }
  get cargo() { return Object.entries(this.s.inventory).reduce((a, [id, i]) => a + i.qty * size(id), 0); }
  get space() { return this.s.capacity - this.cargo; }
  get worth() { return this.s.cash + this.s.vault - this.s.debt; }
  get daysLeft() { return CONFIG.days - this.s.day; }
  get trusted() { return this.done('debts'); }
  get maxDebt() { return this.trusted ? CONFIG.maxDebtTrusted : CONFIG.maxDebt; }
  get interest() { return this.trusted ? CONFIG.debtInterestTrusted : CONFIG.debtInterest; }
  held(id) { return this.s.inventory[id]?.qty || 0; }
  avgCost(id) { const i = this.s.inventory[id]; return i && i.qty ? i.cost / i.qty : 0; }
  done(goalId) { return !!this.s.goals[goalId]?.done; }
  isOpen(regionId) { return this.s.unlocked.includes(regionId); }
  marketOpen(loc = this.loc) { return this.isOpen(loc.region); }
  armorGuard() { return this.s.armor ? buildingById.steel.levels[this.s.armor - 1].guard : 1; }

  addGoods(id, qty, cost = 0) {
    const inv = this.s.inventory[id] || (this.s.inventory[id] = { qty: 0, cost: 0 });
    inv.qty += qty; inv.cost += cost;
  }
  removeGoods(id, qty) {
    const inv = this.s.inventory[id];
    if (!inv) return 0;
    qty = Math.min(qty, inv.qty);
    inv.cost -= (inv.cost / inv.qty) * qty; inv.qty -= qty;
    if (inv.qty <= 0) delete this.s.inventory[id];
    return qty;
  }
  // pay from cash; if short, the rest goes on the Iron Bank's books
  charge(amount, stat) {
    amount = Math.round(amount);
    if (stat) this.s.stats[stat] = (this.s.stats[stat] || 0) + amount;
    const fromCash = Math.min(this.s.cash, amount);
    this.s.cash -= fromCash;
    this.s.debt += amount - fromCash;
  }

  // ── markets ────────────────────────────────────────────────
  winterMult(day) { return 1 + 1.5 * Math.max(0, Math.min(1, (day - CONFIG.winterComing) / (CONFIG.days - CONFIG.winterComing))); }

  marketFor(locId, day) {
    const loc = locById[locId];
    if (!this.isOpen(loc.region)) return { prices: {}, news: [] };
    const rnd = mulberry(this.s.seed ^ Math.imul(day + 1, 2654435761) ^ Math.imul(locIndex[locId] + 7, 40503));
    const prices = {};
    for (const gd of GOODS) {
      const a = rnd(), p = rnd();
      const home = canBuyAt(gd, loc), sell = canSellAt(gd, loc);
      if (!sell) continue;
      const open = gd.buy[0] === '*' ? 0.85 : home ? 0.9 : 0.8;
      if (a > open) continue;
      const [lo, hi] = home ? [gd.min, gd.max] : [gd.min * gd.away[0], gd.max * gd.away[1]];
      let price = (lo + p * (hi - lo)) * (loc.bias?.[gd.id] ?? 1);
      if (gd.winter) price *= this.winterMult(day);
      const f = CONFIG.famine;
      if (locId === f.town && day >= f.from && day <= f.to && f.goods.includes(gd.id)) price *= f.mult;
      prices[gd.id] = Math.max(1, Math.round(price));
    }
    const news = [];
    const e1 = rnd(), e2 = rnd(), e3 = rnd(), e4 = rnd();
    const ids = Object.keys(prices);
    if (e1 < 0.25 && ids.length) {
      const id = ids[Math.floor(e2 * ids.length)], gd = goodById[id];
      const cheap = e3 < 0.5 && canBuyAt(gd, loc);
      prices[id] = Math.max(1, Math.round(prices[id] * (cheap ? 0.2 + e4 * 0.2 : 2.5 + e4 * 1.5)));
      news.push({ kind: 'market', tone: 'good', title: 'Market News', good: id,
        text: (cheap ? gd.cheap : gd.dear)[Math.floor(e4 * (cheap ? gd.cheap : gd.dear).length)] });
    }
    return { prices, news };
  }

  canBuyHere(id) { return this.marketOpen() && canBuyAt(goodById[id], this.loc) && !!this.s.prices[id]; }

  // Market depth: each town trades about `vol` units of a good a day. Every unit
  // you buy nudges the price up, every unit you sell nudges it down. The effect
  // lasts for the day you are in town.
  volume(id, loc = this.loc) {
    const d = CONFIG.depth, t = loc.tags || [];
    return goodById[id].vol * (t.includes('city') ? d.city : t.includes('market') ? d.market : d.small) * this.renownMult();
  }
  goalsDone() { return GOALS.filter(gl => this.done(gl.id)).length; }
  renownMult() { return 1 + CONFIG.renown * this.goalsDone(); }
  impact() {
    const key = `${this.s.day}|${this.s.location}`;
    if (this.s.impact?.key !== key) this.s.impact = { key, n: {} };
    return this.s.impact.n;
  }
  unitPrice(id, n) {
    const d = CONFIG.depth;
    const k = Math.max(d.floor, Math.min(d.cap, 1 + n / (d.spread * this.volume(id))));
    return Math.max(1, Math.round(this.s.prices[id] * k));
  }
  quote(id) { return this.s.prices[id] ? this.unitPrice(id, this.impact()[id] || 0) : 0; }
  buyCost(id, q) {
    let n = this.impact()[id] || 0, t = 0;
    for (let i = 0; i < q; i++) t += this.unitPrice(id, n++);
    return t;
  }
  sellValue(id, q) {
    let n = this.impact()[id] || 0, t = 0;
    for (let i = 0; i < q; i++) t += this.unitPrice(id, --n);
    return t;
  }
  maxBuy(id) {
    if (!this.s.prices[id] || !this.canBuyHere(id)) return 0;
    const room = Math.floor(this.space / size(id));
    let n = this.impact()[id] || 0, cash = this.s.cash, q = 0;
    while (q < room) {
      const p = this.unitPrice(id, n);
      if (p > cash) break;
      cash -= p; n++; q++;
    }
    return q;
  }
  buy(id, qty) {
    qty = Math.floor(qty);
    if (!this.s.prices[id] || qty <= 0 || !this.canBuyHere(id)) return { ok: false, msg: 'Nothing to buy.' };
    if (qty > this.maxBuy(id)) return { ok: false, msg: 'You can\'t afford or carry that much.' };
    const cost = this.buyCost(id, qty);
    this.addGoods(id, qty, cost);
    this.impact()[id] = (this.impact()[id] || 0) + qty;
    this.s.cash -= cost;
    this.s.stats.bought += cost;
    return { ok: true, msg: `Bought ${qty} ${goodById[id].name} for ${money(cost)}.` };
  }
  saleTax() {
    const r = this.loc.region;
    if (r === 'riverlands' && this.done('writ')) return 0.02;
    if (r === 'westerlands' && this.done('roar')) return 0.10;
    return 0;
  }
  sell(id, qty) {
    qty = Math.floor(qty);
    if (!this.s.prices[id]) return { ok: false, msg: 'No one here is buying that today.' };
    if (qty <= 0 || qty > this.held(id)) return { ok: false, msg: 'You don\'t have that many.' };
    const avg = this.avgCost(id);
    const gross = this.sellValue(id, qty), tax = Math.round(gross * this.saleTax());
    this.removeGoods(id, qty);
    this.impact()[id] = (this.impact()[id] || 0) - qty;
    this.s.cash += gross - tax;
    this.s.stats.sold += gross;
    this.s.stats.taxes += tax;
    const profit = gross - avg * qty - tax;
    const best = this.s.stats.best;
    if (!best || profit > best.profit) this.s.stats.best = { profit: Math.round(profit), good: id, day: this.s.day };
    return { ok: true, msg: `Sold ${qty} ${goodById[id].name} for ${money(gross)}${tax ? ` (${money(tax)} tax)` : ''}.`, profit };
  }

  // ── Iron Bank ──────────────────────────────────────────────
  canBank() { return this.s.location === 'kings-landing'; }
  repay(amt) {
    amt = Math.min(Math.floor(amt), this.s.cash, this.s.debt);
    if (amt <= 0 || !this.canBank()) return { ok: false };
    this.s.cash -= amt; this.s.debt -= amt;
    return { ok: true, msg: `Repaid ${money(amt)} to the Iron Bank.` };
  }
  maxBorrow() { return Math.max(0, this.maxDebt - this.s.debt); }
  borrow(amt) {
    amt = Math.min(Math.floor(amt), this.maxBorrow());
    if (amt <= 0 || !this.canBank()) return { ok: false };
    this.s.cash += amt; this.s.debt += amt;
    return { ok: true, msg: `Borrowed ${money(amt)}. The Iron Bank will have its due.` };
  }
  deposit(amt) {
    amt = Math.min(Math.floor(amt), this.s.cash);
    if (amt <= 0 || !this.canBank()) return { ok: false };
    this.s.cash -= amt; this.s.vault += amt;
    return { ok: true, msg: `Deposited ${money(amt)} in your vault.` };
  }
  withdraw(amt) {
    amt = Math.min(Math.floor(amt), this.s.vault);
    if (amt <= 0 || !this.canBank()) return { ok: false };
    this.s.vault -= amt; this.s.cash += amt;
    return { ok: true, msg: `Withdrew ${money(amt)} from your vault.` };
  }

  // ── travel ─────────────────────────────────────────────────
  // Where can I go, how long does it take, what does it cost?
  reachable(loc) {
    if (this.isOpen(loc.region)) return true;
    return !!loc.gate && this.isOpen(loc.gate);
  }
  lockReason(loc) {
    const goal = GOALS.find(g => (g.unlock || []).includes(loc.region));
    return goal ? `Needs goal ${goal.n}: ${goal.title}` : 'Uncharted';
  }
  seaDist(a, b) {
    const [ax, ay] = a.pos, [bx, by] = b.pos;
    if (a.coast && b.coast && a.coast !== b.coast) {
      const tip = [60, 242];   // sail round Dorne
      return Math.hypot(ax - tip[0], ay - tip[1]) + Math.hypot(bx - tip[0], by - tip[1]);
    }
    return Math.hypot(ax - bx, ay - by);
  }
  route(destId) {
    const s = this.s, from = this.loc, to = locById[destId];
    if (!to || destId === s.location) return { ok: false, reason: 'You are here.' };
    if (!this.reachable(to)) return { ok: false, reason: this.lockReason(to) };
    const dist = Math.hypot(from.pos[0] - to.pos[0], from.pos[1] - to.pos[1]);
    const crossing = from.region !== to.region;
    const needsSea = to.sea || from.sea || (to.seaUntilOpen && !this.isOpen(to.region));
    let mode = 'land', days;

    let landDays = crossing ? Math.max(2, Math.round(dist / 15)) : (dist <= 20 ? 1 : 2);
    if (crossing && s.horses) landDays = Math.max(1, Math.ceil(landDays * 0.67));
    const seaDays = Math.max(1, Math.round(this.seaDist(from, to) / 25)) + (from.tags?.includes('port') ? 0 : 1);

    if (needsSea) {
      const ferry = (to.ferry && from.region === 'crownlands') || (from.ferry && to.region === 'crownlands');
      if (s.ship) { mode = 'sea'; days = seaDays; }
      else if (ferry) { mode = 'ferry'; days = 1; }
      else return { ok: false, reason: 'Only reachable by ship. Buy a cog at a shipwright.' };
    } else {
      days = landDays;
      if (s.ship && from.tags?.includes('port') && to.tags?.includes('port') && seaDays < landDays) { mode = 'sea'; days = seaDays; }
    }
    let toll = 0;
    if (mode === 'ferry') toll = CONFIG.ferry.fee + CONFIG.ferry.perUnit * this.cargo;
    else if (crossing) toll = regionById[to.region].toll + (regionById[to.region].toll ? CONFIG.tollPerUnit * this.cargo : 0);
    const danger = regionById[to.region].danger * (mode === 'sea' ? 0.8 : 1);
    const risk = danger * days > 4 ? 'high' : danger * days > 2 ? 'medium' : 'low';
    const winter = s.day + days > CONFIG.days;
    return { ok: true, days, mode, toll, risk, danger, winter, crossing };
  }

  // Days pass: interest, wages, rent, winter and desert.
  passDays(n, ctx = {}) {
    const s = this.s, ev = [];
    let cold = 0, heat = 0;
    for (let d = 0; d < n; d++) {
      s.day += 1;
      const int = Math.round(s.debt * this.interest);
      s.debt += int; s.stats.interest += int;
      s.vault = Math.round(s.vault * (1 + CONFIG.vaultInterest));
      let upkeep = 0;
      for (const bd of BUILDINGS) if (bd.service === 'hire') { upkeep += s.sellswords * bd.upkeep; break; }
      if (s.horses) upkeep += buildingById.stables.upkeep;
      if (s.ship) upkeep += buildingById.shipwright.upkeep;
      for (const [town, goods] of Object.entries(s.warehouse)) {
        const units = Object.values(goods).reduce((a, q) => a + q, 0);
        const bd = BUILDINGS.find(x => x.service === 'warehouse' && x.town === town);
        if (bd) upkeep += units * bd.rent;
      }
      if (upkeep) this.charge(upkeep, 'upkeep');
      if (ctx.north && s.day >= CONFIG.coldFrom && this.held('furs') < 10) { s.health -= 3; cold += 3; }
      if (ctx.dorne && !s.items.waterskins) { s.health -= 5; heat += 5; }
      if (s.day > CONFIG.days) return [...ev, ...this.end('winter')];
      if (s.health <= 0) return [...ev, ...this.end('dead', cold ? 'Frozen on the road north.' : 'Burned to death by the Dornish sun.')];
    }
    if (cold) ev.push({ kind: 'info', tone: 'bad', title: 'Bitter Cold', text: `The northern winter bites through your cloak. You lose ${cold} health. Carry at least 10 furs to keep warm.` });
    if (heat) ev.push({ kind: 'info', tone: 'bad', title: 'The Dornish Sun', text: `The desert burns you. You lose ${heat} health. Water skins from Bitterbridge would have helped.` });
    return ev;
  }

  travel(destId) {
    const s = this.s;
    if (s.over || s.fight) return [];
    const rt = this.route(destId);
    if (!rt.ok) return [{ kind: 'info', tone: 'bad', title: 'You Cannot Go', text: rt.reason }];
    const from = this.loc, to = locById[destId];
    const short = Math.max(0, rt.toll - s.cash);
    if (rt.toll) this.charge(rt.toll, 'tolls');   // a toll you cannot pay goes on the Iron Bank's books
    const ev = this.passDays(rt.days, { north: from.region === 'north' || to.region === 'north', dorne: to.region === 'dorne' || from.region === 'dorne' });
    if (s.over) return ev;
    if (short) ev.unshift({ kind: 'info', tone: 'bad', title: 'Paid on Credit', text: `You could not pay the full toll. The Iron Bank covered ${money(short)} and added it to your debt.` });

    // The Rains of Castamere
    if (rt.mode === 'land' && (from.region === 'north') !== (to.region === 'north') && this.rng() < 0.03 && this.cargo > 0) {
      const n = this.cargo;
      s.inventory = {};
      s.health -= 15;
      ev.push({ kind: 'info', tone: 'bad', title: 'The Rains of Castamere', text: `At the Twins the musicians play a familiar tune. Frey men seize all ${n} units of your cargo, and you barely escape with your life. You lose 15 health.` });
      if (s.health <= 0) return [...ev, ...this.end('dead', 'Murdered at the Twins.')];
    }

    s.location = destId;
    const m = this.marketFor(destId, s.day);
    s.prices = m.prices;
    ev.push(...m.news);
    if (!this.marketOpen()) ev.push({ kind: 'info', tone: 'neutral', title: 'Market Closed', text: `The people of ${to.name} will not trade with you yet. ${this.lockReason(to)}.` });
    const f = CONFIG.famine;
    if (destId === f.town && s.day >= f.from && s.day <= f.to) ev.push({ kind: 'info', tone: 'good', title: 'Famine in the City', text: 'King\'s Landing is starving. Grain and onions sell for three times their worth.' });
    if (!s.flags.winterNews && s.day >= CONFIG.winterComing) {
      s.flags.winterNews = true;
      ev.push({ kind: 'info', tone: 'neutral', title: 'Winter Is Coming', text: 'A white raven flies from the Citadel: summer is ending. Furs will grow dearer every day, and the North colder.' });
    }
    if (rt.mode === 'sea') ev.push(...this.seaEvents(rt.days));
    if (s.fight) return ev;
    ev.push(...this.encounters(rt));
    return ev;
  }

  seaEvents(days) {
    const s = this.s, ev = [];
    if (this.rng() < 1 - Math.pow(0.95, days) && this.cargo > 0) {
      const id = this.pick(Object.keys(s.inventory));
      const lost = this.removeGoods(id, Math.max(1, Math.floor(this.held(id) * this.r(0.1, 0.3))));
      ev.push({ kind: 'info', tone: 'bad', title: 'Storm at Sea', text: `A storm breaks over your cog. ${lost} ${goodById[id].name} are washed overboard.` });
    }
    if (!s.reaver && this.rng() < 1 - Math.pow(0.97, days)) {
      ev.push(this.startFight('Ironborn reavers'));
    }
    return ev;
  }

  encounters(rt) {
    const s = this.s, loc = this.loc, ev = [];
    const load = this.cargo / s.capacity;
    const danger = rt.danger;
    const days = rt.days;
    const chance = p => 1 - Math.pow(1 - Math.min(0.9, p), days);

    // The Iron Bank sends a reminder.
    if (loc.id === 'kings-landing' && s.debt > g(400) && this.rng() < 0.5) {
      const dmg = Math.round(this.ri(8, 20) * this.armorGuard());
      s.health -= dmg;
      ev.push({ kind: 'info', tone: 'bad', title: 'The Iron Bank Will Have Its Due',
        text: `A soft-spoken Braavosi "reminds" you of your ${money(s.debt)} debt. You lose ${dmg} health.` });
      if (s.health <= 0) return [...ev, ...this.end('dead', 'Killed by the Iron Bank\'s collector.')];
    }
    // The Moon Door
    if (loc.region === 'vale' && this.marketOpen() && this.held('shade') > 0 && this.rng() < 0.1) {
      ev.push(this.moonDoorEvent());
      return ev;
    }
    // Dornish poison
    if (loc.region === 'dorne' && this.rng() < 0.03) {
      const dmg = this.ri(20, 40);
      s.health -= dmg;
      ev.push({ kind: 'info', tone: 'bad', title: 'Poisoned', text: `A cup of wine tastes of almonds. You survive the Dornish poison, but lose ${dmg} health.` });
      if (s.health <= 0) return [...ev, ...this.end('dead', 'Poisoned in Dorne.')];
    }

    // Hazards: at most one per journey.
    const reaverZone = s.reaver && ['north', 'westerlands'].includes(loc.region);
    const hot = this.held('plunder') > 0 ? 1.3 : 1;
    const policeDay = (this.cargo > 0 ? 0.05 + 0.08 * load : 0.02) * danger * (reaverZone ? 1.5 : 1) * hot;
    const roll = this.rng();
    const pPolice = chance(policeDay), pRob = chance(0.05 * danger);
    if (roll < pPolice) { ev.push(this.startFight(loc.police)); return ev; }
    if (roll < pPolice + pRob && s.cash > 0) ev.push(this.robbery());

    // Opportunities: at most one per arrival.
    const o = this.rng();
    if (o < 0.07 && s.sellswords < CONFIG.maxSellswords) {
      const price = g(this.ri(20, 35));
      ev.push({ kind: 'offer', offer: 'sellsword', price, title: 'A Sellsword Approaches',
        text: `A scarred sellsword of the Second Sons offers his blade for ${money(price)}, plus ${money(buildingById.camp.upkeep)} wages a day.`,
        choices: [{ id: 'accept', label: `Hire (${money(price)})`, disabled: s.cash < price }, { id: 'decline', label: 'Decline' }] });
    } else if (o < 0.12 && s.capacity < 300) {
      const extra = this.pick([20, 30, 40]);
      const price = extra * this.ri(80, 140) * S;
      ev.push({ kind: 'offer', offer: 'wagon', price, extra, title: 'A Wainwright\'s Offer',
        text: `A travelling wainwright offers to extend your wagon: +${extra} cargo space for ${money(price)}.`,
        choices: [{ id: 'accept', label: `Buy (${money(price)})`, disabled: s.cash < price }, { id: 'decline', label: 'Decline' }] });
    } else if (o < 0.17) {
      const gd = this.pick(GOODS.filter(x => x.buy[0] === '*'));
      const qty = Math.min(this.ri(3, 12), this.space);
      if (qty > 0) {
        this.addGoods(gd.id, qty);
        ev.push({ kind: 'info', tone: 'good', title: 'Fortune Smiles', text: `You find an abandoned supply wagon on the road: ${qty} ${gd.name}!` });
      }
    } else if (o < 0.24 && s.health < s.maxHealth) {
      const price = (s.maxHealth - s.health) * this.ri(8, 14) * S;
      ev.push({ kind: 'offer', offer: 'maester', price, title: 'A Wandering Maester',
        text: `A grey-robed maester offers to tend your wounds for ${money(price)}.`,
        choices: [{ id: 'accept', label: `Heal (${money(price)})`, disabled: s.cash < price }, { id: 'decline', label: 'Decline' }] });
    } else if (o < 0.27 && this.cargo > 0) {
      const id = this.pick(Object.keys(s.inventory));
      const lost = this.removeGoods(id, Math.max(1, Math.floor(this.held(id) * this.r(0.2, 0.5))));
      ev.push({ kind: 'info', tone: 'bad', title: 'A Broken Axle',
        text: `Your wagon lurches into a ditch. ${lost} ${goodById[id].name} spilled into the mud and ${lost === 1 ? 'is' : 'are'} lost.` });
    }
    return ev;
  }

  robbery() {
    const s = this.s, loc = this.loc;
    if (s.sellswords > 0 && this.rng() < 0.2 * s.sellswords) {
      return { kind: 'info', tone: 'good', title: 'Ambush Repelled', text: `${loc.robbers} try their luck, but your sellswords send them running.` };
    }
    const lost = Math.round(s.cash * this.r(0.1, 0.3));
    s.cash -= lost;
    return { kind: 'info', tone: 'bad', title: 'Robbed!', text: `${loc.robbers} relieve you of ${money(lost)}.` };
  }

  moonDoorEvent() {
    const s = this.s;
    s.fight = { moon: true };
    const chance = this.trialChance();
    return { kind: 'fight', tone: 'bad', title: 'The Moon Door',
      text: `Arryn guards find Shade of the Evening in your wagon. Lady Lysa accuses you of poisoning her court. Confess, or demand a trial by combat (${Math.round(chance * 100)}% chance with your sellswords and armour). Losing means the Moon Door.`,
      choices: [{ id: 'trial', label: 'Trial by combat' }, { id: 'confess', label: 'Confess' }] };
  }
  trialChance() { return Math.min(0.9, 0.15 + 0.15 * this.s.sellswords + 0.1 * this.s.armor); }

  // ── combat ─────────────────────────────────────────────────
  startFight(name) {
    const s = this.s, danger = this.region.danger;
    const n = 1 + this.ri(0, Math.min(5, Math.floor(s.day / 24) + (this.cargo > 60 ? 1 : 0) + (danger > 1.3 ? 1 : 0)));
    s.fight = { enemies: n, start: n, name };
    s.stats.fights++;
    return this.fightEvent(`${n === 1 ? 'A band of' : n + ' bands of'} ${name} ${n === 1 ? 'is' : 'are'} on your trail! They want your cargo.`);
  }
  bribeCost() { return g(2) * (this.s.fight?.enemies || 0) + Math.round(this.s.cash * 0.1); }
  bribeAllowed() { return !(this.s.reaver && ['north', 'westerlands'].includes(this.loc.region)); }

  fightEvent(text) {
    const s = this.s, f = s.fight;
    if (f.moon) return this.moonDoorEvent();
    const bribe = this.bribeCost();
    return {
      kind: 'fight', tone: 'bad', title: `${f.name}: ${f.enemies} remaining`, text,
      choices: [
        { id: 'run', label: 'Run' },
        { id: 'fight', label: s.sellswords ? `Fight (${s.sellswords} ⚔)` : 'Fight', disabled: !s.sellswords },
        { id: 'bribe', label: this.bribeAllowed() ? `Bribe (${money(bribe)})` : 'No bribes', disabled: s.cash < bribe || !this.bribeAllowed() },
        { id: 'surrender', label: 'Surrender cargo' },
      ],
    };
  }

  enemyVolley() {
    const s = this.s;
    let dmg = 0, killed = 0;
    for (let i = 0; i < s.fight.enemies; i++) {
      if (this.rng() < 0.35) {
        if (s.sellswords > 0 && this.rng() < 0.2) { s.sellswords--; killed++; }
        else dmg += this.ri(2, 6);
      }
    }
    dmg = Math.round(dmg * this.armorGuard());
    s.health -= dmg;
    const bits = [];
    if (dmg) bits.push(`You take ${dmg} damage.`);
    if (killed) bits.push(`${killed} sellsword${killed > 1 ? 's' : ''} fall${killed > 1 ? '' : 's'}.`);
    return bits.length ? bits.join(' ') : 'Their blows miss.';
  }

  resolveFight(choice) {
    const s = this.s, f = s.fight;
    if (!f) return [];
    if (f.moon) {
      s.fight = null;
      if (choice === 'confess') {
        const shade = this.held('shade');
        this.removeGoods('shade', shade);
        const fine = Math.round(s.cash * 0.25);
        s.cash -= fine;
        return [{ kind: 'info', tone: 'bad', title: 'Mercy of the Eyrie', text: `You confess. They take all ${shade} Shade of the Evening and a fine of ${money(fine)}, and let you live.` }];
      }
      if (this.rng() < this.trialChance()) {
        s.stats.wins++;
        return [{ kind: 'info', tone: 'good', title: 'The Gods Have Spoken', text: 'Your champion wins the trial by combat. Lady Lysa lets you go, furious.' }];
      }
      return this.end('dead', 'Thrown through the Moon Door.');
    }
    let text = '';
    if (choice === 'run') {
      if (this.rng() < 0.6 - 0.05 * f.enemies) {
        s.fight = null;
        return [{ kind: 'info', tone: 'good', title: 'Escaped!', text: 'You lose them in the back roads.' }];
      }
      text = 'You can\'t shake them! ' + this.enemyVolley();
    } else if (choice === 'fight' && s.sellswords > 0) {
      let downed = 0;
      for (let i = 0; i < s.sellswords + 1 && f.enemies > 0; i++) {
        if (this.rng() < (i === 0 ? 0.3 : 0.5)) { f.enemies--; downed++; }
      }
      if (f.enemies <= 0) {
        const loot = g(this.ri(1, 6)) * f.start;
        s.cash += loot; s.fight = null; s.stats.wins++;
        return [{ kind: 'info', tone: 'good', title: 'Victory!', text: `You cut down the last of them. On the bodies you find ${money(loot)}.` }];
      }
      text = `You cut down ${downed || 'none'} of them. ` + this.enemyVolley();
    } else if (choice === 'bribe' && this.bribeAllowed()) {
      const cost = this.bribeCost();
      if (s.cash >= cost) {
        s.cash -= cost; s.fight = null;
        return [{ kind: 'info', tone: 'neutral', title: 'Coin Talks', text: `You press ${money(cost)} into their palms. They suddenly remember urgent business elsewhere.` }];
      }
    } else if (choice === 'surrender') {
      const n = this.cargo;
      s.inventory = {}; s.fight = null;
      return [{ kind: 'info', tone: 'bad', title: 'Cargo Seized', text: n ? `They take all ${n} units of your cargo.` : 'They search your empty wagon, curse, and let you go.' }];
    }
    if (s.health <= 0) return this.end('dead', `Slain by ${f.name}.`);
    return [this.fightEvent(text)];
  }

  resolveOffer(ev, choice) {
    const s = this.s;
    if (choice !== 'accept' || s.cash < ev.price) return [];
    s.cash -= ev.price;
    if (ev.offer === 'sellsword') s.sellswords++;
    if (ev.offer === 'wagon') s.capacity += ev.extra;
    if (ev.offer === 'maester') s.health = s.maxHealth;
    return [];
  }

  // ── goals ──────────────────────────────────────────────────
  goal(id) { return this.s.goals[id] || (this.s.goals[id] = { done: false, delivered: {} }); }
  goalVisible(gl) { return (gl.req.goals || []).every(id => this.done(id)); }
  requirements(gl) {
    const s = this.s, r = gl.req, out = [];
    for (const id of r.goals || []) out.push({ label: `Goal ${goalById[id].n}: ${goalById[id].title}`, ok: this.done(id) });
    if (r.debtFree) out.push({ label: 'Owe the Iron Bank nothing', ok: s.debt === 0, now: money(s.debt) + ' owed' });
    if (r.worth) out.push({ label: `Net worth of ${money(r.worth)}`, ok: this.worth >= r.worth, now: money(this.worth) });
    if (r.ship) out.push({ label: 'Own a ship', ok: s.ship });
    if (r.wins) out.push({ label: `Win ${r.wins} fights`, ok: s.stats.wins >= r.wins, now: `${s.stats.wins} won` });
    if (r.item) out.push({ label: r.item === 'stonecrows' ? 'Hire Stone Crow guides' : 'Hire a Dornish guide', ok: !!s.items[r.item] });
    const st = this.goal(gl.id);
    for (const [id, q] of Object.entries(gl.deliver || {})) {
      const d = st.delivered[id] || 0;
      out.push({ label: `Deliver ${q} ${goodById[id].name}`, ok: d >= q, now: `${d}/${q}`, deliver: id, need: q - d });
    }
    if (gl.final) out.push({ label: `Before winter (day ${CONFIG.days})`, ok: s.day <= CONFIG.days });
    if (gl.pay) out.push({ label: `Pay ${money(gl.pay)}`, ok: s.cash >= gl.pay, pay: true });
    return out;
  }
  atGoal(gl) {
    if (this.s.location !== gl.at) return false;
    return !gl.building || this.buildingsHere().some(b => b.id === gl.building);
  }
  goalsHere() { return GOALS.filter(gl => !this.done(gl.id) && gl.at === this.s.location && this.goalVisible(gl) && this.atGoal(gl)); }
  canComplete(gl) { return this.atGoal(gl) && !this.done(gl.id) && this.requirements(gl).every(x => x.ok); }

  deliver(goalId, goodId) {
    const gl = goalById[goalId], st = this.goal(goalId);
    if (!this.atGoal(gl)) return { ok: false };
    const need = (gl.deliver?.[goodId] || 0) - (st.delivered[goodId] || 0);
    const qty = Math.min(need, this.held(goodId));
    if (qty <= 0) return { ok: false, msg: 'You have none to deliver.' };
    this.removeGoods(goodId, qty);
    st.delivered[goodId] = (st.delivered[goodId] || 0) + qty;
    return { ok: true, msg: `Delivered ${qty} ${goodById[goodId].name}.` };
  }

  complete(goalId) {
    const gl = goalById[goalId], s = this.s;
    if (!this.canComplete(gl) || gl.tourney) return [];
    if (gl.pay) s.cash -= gl.pay;
    return this.finishGoal(gl);
  }
  finishGoal(gl) {
    const s = this.s, st = this.goal(gl.id);
    st.done = true; st.day = s.day;
    for (const r of gl.unlock || []) if (!s.unlocked.includes(r)) s.unlocked.push(r);
    if (gl.id === 'iron') s.reaver = true;
    if (gl.id === 'onions') { s.maxHealth -= 10; s.health = Math.min(s.health, s.maxHealth); }
    if (gl.final) s.victory = true;
    s.prices = this.marketFor(s.location, s.day).prices;   // a market may have just opened
    return [{ kind: 'goal', goal: gl.id, title: gl.title, tone: 'good',
      text: `${gl.reward}${gl.catch && !gl.catch.startsWith('None') ? ` <br><br><i>But:</i> ${gl.catch}` : ''}`, unlock: gl.unlock || [] }];
  }

  tourneyChance(champion) {
    const s = this.s;
    return Math.min(0.85, 0.15 + 0.08 * Math.min(4, s.sellswords) + 0.1 * s.armor + (champion ? 0.35 : 0));
  }
  enterTourney(champion) {
    const gl = goalById.tourney, s = this.s;
    if (!this.atGoal(gl) || this.done('tourney') || !this.goalVisible(gl)) return [];
    if (s.day < s.tourneyWait) return [{ kind: 'info', tone: 'neutral', title: 'The Lists Are Closed', text: `You may enter again on day ${s.tourneyWait}.` }];
    const cost = gl.entry + (champion ? gl.champion : 0);
    if (s.cash < cost) return [{ kind: 'info', tone: 'bad', title: 'Not Enough Coin', text: `Entry costs ${money(cost)}.` }];
    s.cash -= cost;
    if (this.rng() < this.tourneyChance(champion)) return this.finishGoal(gl);
    const dmg = Math.round(this.ri(10, 25) * this.armorGuard());
    s.health -= dmg;
    s.tourneyWait = s.day + 10;
    if (s.health <= 0) return this.end('dead', 'Killed in the lists.');
    return [{ kind: 'info', tone: 'bad', title: 'Unhorsed', text: `${champion ? 'Your champion is' : 'You are'} knocked from the saddle. You lose ${dmg} health and your entry fee. You may try again on day ${s.tourneyWait}.` }];
  }

  // ── buildings ──────────────────────────────────────────────
  buildingsHere() {
    const open = this.marketOpen();
    return BUILDINGS.filter(b => b.town === this.s.location && (open || b.beforeOpen) && (!b.needs || this.done(b.needs)));
  }
  buildingHere(id) { return this.buildingsHere().find(b => b.id === id); }

  buyArmor(bid) {
    const bd = this.buildingHere(bid), lv = bd?.levels[this.s.armor];
    if (!lv || this.s.cash < lv.price) return { ok: false };
    this.s.cash -= lv.price; this.s.armor++;
    return { ok: true, msg: `You buy ${lv.name}.` };
  }
  wagonPrice(bd) { return bd.levels[this.s.wagon]; }
  buyWagon(bid) {
    const bd = this.buildingHere(bid), price = bd && this.wagonPrice(bd);
    if (!price || this.s.cash < price) return { ok: false };
    this.s.cash -= price; this.s.wagon++; this.s.capacity += 25;
    return { ok: true, msg: 'Your wagon grows by 25.' };
  }
  buyShip(bid) {
    const bd = this.buildingHere(bid);
    if (!bd || this.s.ship || this.s.cash < bd.price) return { ok: false };
    this.s.cash -= bd.price; this.s.ship = true; this.s.capacity += bd.extra;
    return { ok: true, msg: `Your cog is ready: +${bd.extra} cargo, and the sea is open.` };
  }
  buyHorses(bid) {
    const bd = this.buildingHere(bid);
    if (!bd || this.s.horses || this.s.cash < bd.price) return { ok: false };
    this.s.cash -= bd.price; this.s.horses = true;
    return { ok: true, msg: 'Fresh horses: journeys between regions are a third shorter.' };
  }
  healPrice(perHp) { return (this.s.maxHealth - this.s.health) * perHp; }
  heal(bid) {
    const bd = this.buildingHere(bid), price = bd && this.healPrice(bd.perHp);
    if (!price || this.s.cash < price) return { ok: false };
    this.s.cash -= price; this.s.health = this.s.maxHealth;
    return { ok: true, msg: 'Your wounds are tended.' };
  }
  hirePrice(bd) { return bd.price + bd.step * this.s.sellswords; }
  hire(bid) {
    const bd = this.buildingHere(bid), price = bd && this.hirePrice(bd);
    if (!price || this.s.sellswords >= CONFIG.maxSellswords || this.s.cash < price) return { ok: false };
    this.s.cash -= price; this.s.sellswords++;
    return { ok: true, msg: 'A sellsword joins you.' };
  }
  buyItem(bid, item) {
    const bd = this.buildingHere(bid);
    const it = bd?.service === 'item' ? { item: bd.item, price: bd.price, name: bd.name } : bd?.items?.find(x => x.item === item);
    if (!it || this.s.items[it.item] || this.s.cash < it.price) return { ok: false };
    this.s.cash -= it.price; this.s.items[it.item] = true;
    return { ok: true, msg: `Bought: ${it.name}.` };
  }
  rest(bid) {
    const bd = this.buildingHere(bid);
    if (!bd || this.s.cash < bd.rest) return [];
    this.s.cash -= bd.rest;
    this.s.health = Math.min(this.s.maxHealth, this.s.health + bd.restHp);
    const ev = this.passDays(1);
    if (!this.s.over) this.s.prices = this.marketFor(this.s.location, this.s.day).prices;
    return [{ kind: 'info', tone: 'good', title: 'A Night at the Inn', text: `You sleep well and wake on day ${this.s.day}, ${bd.restHp} health better.` }, ...ev];
  }
  // Where does a good sell best today, among towns you can trade in?
  rumour(bid, goodId) {
    const bd = this.buildingHere(bid);
    if (!bd || this.s.cash < bd.rumour) return { ok: false };
    this.s.cash -= bd.rumour;
    let best = null;
    for (const l of LOCATIONS) {
      if (!this.marketOpen(l)) continue;
      const p = this.marketFor(l.id, this.s.day).prices[goodId];
      if (p && (!best || p > best.p)) best = { p, l };
    }
    return { ok: true, msg: best ? `They say ${goodById[goodId].name} fetches ${money(best.p)} in ${best.l.name} today.` : 'Nobody has heard anything.' };
  }
  raven(bid) {
    const bd = this.buildingHere(bid);
    if (!bd || this.s.cash < bd.raven) return null;
    this.s.cash -= bd.raven;
    return LOCATIONS.filter(l => this.marketOpen(l)).map(l => ({ loc: l, prices: this.marketFor(l.id, this.s.day).prices }));
  }
  fixedSell(bid, qty) {
    const bd = this.buildingHere(bid);
    qty = Math.min(qty, this.held(bd?.good));
    if (!bd || qty <= 0) return { ok: false };
    this.removeGoods(bd.good, qty);
    this.s.cash += qty * bd.price; this.s.stats.sold += qty * bd.price;
    return { ok: true, msg: `Sold ${qty} ${goodById[bd.good].name} for ${money(qty * bd.price)}.` };
  }
  fencePrice(bd, id) { const gd = goodById[id]; return id === 'plunder' ? bd.plunder : Math.round(((gd.min + gd.max) / 2) * bd.rate); }
  fence(bid, id, qty) {
    const bd = this.buildingHere(bid);
    qty = Math.min(qty, this.held(id));
    if (!bd || qty <= 0) return { ok: false };
    const p = this.fencePrice(bd, id);
    this.removeGoods(id, qty);
    this.s.cash += qty * p; this.s.stats.sold += qty * p;
    return { ok: true, msg: `The fence pays ${money(qty * p)} for ${qty} ${goodById[id].name}.` };
  }
  stored(town = this.s.location) { return this.s.warehouse[town] || {}; }
  store(bid, id, qty) {
    const bd = this.buildingHere(bid);
    qty = Math.min(qty, this.held(id));
    if (!bd || qty <= 0) return { ok: false };
    this.removeGoods(id, qty);
    const w = this.s.warehouse[bd.town] || (this.s.warehouse[bd.town] = {});
    w[id] = (w[id] || 0) + qty;
    return { ok: true, msg: `Stored ${qty} ${goodById[id].name}.` };
  }
  take(bid, id, qty) {
    const bd = this.buildingHere(bid), w = bd && this.s.warehouse[bd.town];
    qty = Math.min(qty, w?.[id] || 0, Math.floor(this.space / size(id)));
    if (!bd || qty <= 0) return { ok: false, msg: 'No room in your wagon.' };
    w[id] -= qty;
    if (!w[id]) delete w[id];
    this.addGoods(id, qty);
    return { ok: true, msg: `Took ${qty} ${goodById[id].name} from storage.` };
  }

  // ── end ────────────────────────────────────────────────────
  end(reason, detail) {
    let worth = this.worth;
    if (reason === 'dead') worth = Math.min(0, worth);
    const bonus = this.s.victory && worth > 0;
    if (bonus) worth = Math.round(worth * 1.5);
    this.s.over = { reason, worth, rank: rankFor(worth), day: Math.min(this.s.day, CONFIG.days), detail, victory: this.s.victory,
      goals: GOALS.filter(gl => this.done(gl.id)).length };
    this.s.fight = null;
    return [{ kind: 'over', ...this.s.over }];
  }
  retire() { return this.end('retire'); }
}

const g = n => n * G;
