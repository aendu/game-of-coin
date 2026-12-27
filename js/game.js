// ─────────────────────────────────────────────────────────────
//  Game logic. Pure: no DOM, no three.js. Every action returns a
//  list of "events" (messages / choices) for the UI to show.
// ─────────────────────────────────────────────────────────────
import { CONFIG, GOODS, LOCATIONS, REGIONS, RANKS } from './data.js';

const goodById = Object.fromEntries(GOODS.map(g => [g.id, g]));
const locById = Object.fromEntries(LOCATIONS.map(l => [l.id, l]));

export const fmt = n => {
  const s = Math.round(Math.abs(n)).toLocaleString('en-US');
  return (n < 0 ? '-' : '') + s;
};

export function rankFor(worth) {
  let r = RANKS[0];
  for (const rank of RANKS) if (worth >= rank.min) r = rank;
  return r.title;
}

export class Game {
  constructor(state, rng = Math.random) {
    this.rng = rng;
    this.s = state || Game.newState();
    if (!this.s.prices) this.rollMarket();
  }

  static newState() {
    return {
      v: 1,
      day: 1,
      cash: CONFIG.startCash,
      debt: CONFIG.startDebt,
      vault: 0,
      health: CONFIG.startHealth,
      capacity: CONFIG.startCapacity,
      sellswords: 0,
      location: CONFIG.homeLocation,
      inventory: {},          // id -> { qty, cost }  (cost = total paid)
      prices: null,           // id -> price | null (not sold here today)
      unlocked: REGIONS.filter(r => r.unlocked).map(r => r.id),
      fight: null,
      over: null,             // null | { reason, worth }
      stats: { bought: 0, sold: 0, fights: 0, best: null },
    };
  }

  // ── helpers ────────────────────────────────────────────────
  r(a, b) { return a + this.rng() * (b - a); }
  ri(a, b) { return Math.floor(this.r(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }

  get loc() { return locById[this.s.location]; }
  get cargo() { return Object.values(this.s.inventory).reduce((a, i) => a + i.qty, 0); }
  get space() { return this.s.capacity - this.cargo; }
  get worth() { return this.s.cash + this.s.vault - this.s.debt; }
  get daysLeft() { return CONFIG.days - this.s.day; }
  get isLastDay() { return this.s.day >= CONFIG.days; }
  held(id) { return this.s.inventory[id]?.qty || 0; }
  avgCost(id) { const i = this.s.inventory[id]; return i && i.qty ? i.cost / i.qty : 0; }
  locations() { return LOCATIONS.filter(l => this.s.unlocked.includes(l.region)); }

  // ── market ─────────────────────────────────────────────────
  rollMarket(eventChance = 0.3) {
    const loc = this.loc;
    const prices = {};
    for (const g of GOODS) {
      const bias = loc.bias?.[g.id] ?? 1;
      prices[g.id] = Math.max(1, Math.round(this.ri(g.min, g.max) * bias));
    }
    // A few goods simply aren't on offer today.
    const missing = this.ri(0, 3);
    const ids = GOODS.map(g => g.id);
    for (let i = 0; i < missing; i++) prices[this.pick(ids)] = null;

    const events = [];
    if (this.rng() < eventChance) {
      const g = this.pick(GOODS);
      const base = Math.round(this.ri(g.min, g.max) * (loc.bias?.[g.id] ?? 1));
      if (this.rng() < 0.5) {
        prices[g.id] = Math.max(1, Math.round(base * this.r(0.2, 0.4)));
        events.push({ kind: 'market', title: 'Market News', text: this.pick(g.cheap), good: g.id, tone: 'good' });
      } else {
        prices[g.id] = Math.round(base * this.r(2.5, 4));
        events.push({ kind: 'market', title: 'Market News', text: this.pick(g.dear), good: g.id, tone: 'good' });
      }
    }
    this.s.prices = prices;
    return events;
  }

  maxBuy(id) {
    const p = this.s.prices[id];
    if (!p) return 0;
    return Math.max(0, Math.min(Math.floor(this.s.cash / p), this.space));
  }

  buy(id, qty) {
    const p = this.s.prices[id];
    qty = Math.floor(qty);
    if (!p || qty <= 0) return { ok: false, msg: 'Nothing to buy.' };
    if (qty > this.maxBuy(id)) return { ok: false, msg: 'You can\'t afford or carry that much.' };
    const inv = this.s.inventory[id] || (this.s.inventory[id] = { qty: 0, cost: 0 });
    inv.qty += qty;
    inv.cost += qty * p;
    this.s.cash -= qty * p;
    this.s.stats.bought += qty * p;
    return { ok: true, msg: `Bought ${qty} ${goodById[id].name} for ${fmt(qty * p)} gold.` };
  }

  sell(id, qty) {
    const p = this.s.prices[id];
    qty = Math.floor(qty);
    const inv = this.s.inventory[id];
    if (!p) return { ok: false, msg: 'No one here is buying that today.' };
    if (!inv || qty <= 0 || qty > inv.qty) return { ok: false, msg: 'You don\'t have that many.' };
    const avg = inv.cost / inv.qty;
    inv.cost -= avg * qty;
    inv.qty -= qty;
    if (inv.qty === 0) delete this.s.inventory[id];
    this.s.cash += qty * p;
    this.s.stats.sold += qty * p;
    const profit = (p - avg) * qty;
    const best = this.s.stats.best;
    if (!best || profit > best.profit) this.s.stats.best = { profit: Math.round(profit), good: id, day: this.s.day };
    return { ok: true, msg: `Sold ${qty} ${goodById[id].name} for ${fmt(qty * p)} gold.`, profit };
  }

  // ── Iron Bank ──────────────────────────────────────────────
  canBank() { return !!this.loc.bank; }
  repay(amt) {
    amt = Math.min(Math.floor(amt), this.s.cash, this.s.debt);
    if (amt <= 0 || !this.canBank()) return { ok: false };
    this.s.cash -= amt; this.s.debt -= amt;
    return { ok: true, msg: `Repaid ${fmt(amt)} to the Iron Bank.` };
  }
  maxBorrow() { return Math.max(0, CONFIG.maxDebt - this.s.debt); }
  borrow(amt) {
    amt = Math.min(Math.floor(amt), this.maxBorrow());
    if (amt <= 0 || !this.canBank()) return { ok: false };
    this.s.cash += amt; this.s.debt += amt;
    return { ok: true, msg: `Borrowed ${fmt(amt)}. The Iron Bank will have its due.` };
  }
  deposit(amt) {
    amt = Math.min(Math.floor(amt), this.s.cash);
    if (amt <= 0 || !this.canBank()) return { ok: false };
    this.s.cash -= amt; this.s.vault += amt;
    return { ok: true, msg: `Deposited ${fmt(amt)} in your vault.` };
  }
  withdraw(amt) {
    amt = Math.min(Math.floor(amt), this.s.vault);
    if (amt <= 0 || !this.canBank()) return { ok: false };
    this.s.vault -= amt; this.s.cash += amt;
    return { ok: true, msg: `Withdrew ${fmt(amt)} from your vault.` };
  }

  // ── travel ─────────────────────────────────────────────────
  travel(destId) {
    const s = this.s;
    if (s.over || s.fight || destId === s.location) return [];
    if (!locById[destId] || !s.unlocked.includes(locById[destId].region)) return [];

    if (this.isLastDay) return this.end('time');

    s.day += 1;
    s.location = destId;
    s.debt = Math.round(s.debt * (1 + CONFIG.debtInterest));
    s.vault = Math.round(s.vault * (1 + CONFIG.vaultInterest));

    const events = [...this.rollMarket()];
    events.push(...this.encounters());
    return events;
  }

  encounters() {
    const s = this.s, loc = this.loc, ev = [];
    const load = this.cargo / s.capacity;

    // The Iron Bank sends a reminder.
    if (loc.bank && s.debt > 15000 && this.rng() < 0.5) {
      const dmg = this.ri(8, 20);
      s.health -= dmg;
      ev.push({ kind: 'info', tone: 'bad', title: 'The Iron Bank Will Have Its Due',
        text: `A soft-spoken Braavosi "reminds" you of your ${fmt(s.debt)} gold debt. You lose ${dmg} health.` });
      if (s.health <= 0) return [...ev, ...this.end('dead', 'Killed by the Iron Bank\'s collector.')];
    }

    // Hazards: at most one per day.
    const policeChance = this.cargo > 0 ? 0.08 + 0.14 * load : 0.03;
    const roll = this.rng();
    if (roll < policeChance) {
      ev.push(this.startFight());
      return ev;          // fight resolves before anything else
    } else if (roll < policeChance + 0.08 && s.cash > 100) {
      ev.push(this.robbery());
    }

    // Opportunities: at most one per day.
    const o = this.rng();
    if (o < 0.07 && s.sellswords < CONFIG.maxSellswords) {
      const price = this.ri(300, 500) + s.day * 15;
      ev.push({ kind: 'offer', offer: 'sellsword', price, title: 'A Sellsword Approaches',
        text: `A scarred sellsword of the Second Sons offers his blade for ${fmt(price)} gold. He'll fight beside you on the road.`,
        choices: [{ id: 'accept', label: `Hire (${fmt(price)})`, disabled: s.cash < price }, { id: 'decline', label: 'Decline' }] });
    } else if (o < 0.13 && s.capacity < 250) {
      const extra = this.pick([20, 30, 40]);
      const price = extra * this.ri(8, 14);
      ev.push({ kind: 'offer', offer: 'wagon', price, extra, title: 'A Wainwright\'s Offer',
        text: `A wainwright offers a bigger wagon: +${extra} cargo space for ${fmt(price)} gold.`,
        choices: [{ id: 'accept', label: `Buy (${fmt(price)})`, disabled: s.cash < price }, { id: 'decline', label: 'Decline' }] });
    } else if (o < 0.19) {
      const g = this.pick(GOODS.slice(3));   // cheaper goods only
      const qty = Math.min(this.ri(3, 12), this.space);
      if (qty > 0) {
        const inv = s.inventory[g.id] || (s.inventory[g.id] = { qty: 0, cost: 0 });
        inv.qty += qty;
        ev.push({ kind: 'info', tone: 'good', title: 'Fortune Smiles',
          text: `You find an abandoned Lannister supply wagon on the road: ${qty} ${g.name}!` });
      }
    } else if (o < 0.26 && s.health < 100) {
      const price = (100 - s.health) * this.ri(8, 14);
      ev.push({ kind: 'offer', offer: 'maester', price, title: 'A Wandering Maester',
        text: `A grey-robed maester offers to tend your wounds for ${fmt(price)} gold.`,
        choices: [{ id: 'accept', label: `Heal (${fmt(price)})`, disabled: s.cash < price }, { id: 'decline', label: 'Decline' }] });
    } else if (o < 0.29 && this.cargo > 0) {
      const ids = Object.keys(s.inventory);
      const id = this.pick(ids);
      const lost = Math.max(1, Math.floor(s.inventory[id].qty * this.r(0.2, 0.5)));
      const inv = s.inventory[id];
      inv.cost -= (inv.cost / inv.qty) * lost; inv.qty -= lost;
      if (inv.qty <= 0) delete s.inventory[id];
      ev.push({ kind: 'info', tone: 'bad', title: 'A Broken Axle',
        text: `Your wagon lurches into a ditch. ${lost} ${goodById[id].name} spilled into the mud and ${lost === 1 ? 'is' : 'are'} lost.` });
    }
    return ev;
  }

  robbery() {
    const s = this.s, loc = this.loc;
    if (s.sellswords > 0 && this.rng() < 0.2 * s.sellswords) {
      return { kind: 'info', tone: 'good', title: 'Ambush Repelled',
        text: `${loc.robbers} try their luck, but your sellswords send them running.` };
    }
    const lost = Math.round(s.cash * this.r(0.1, 0.3));
    s.cash -= lost;
    return { kind: 'info', tone: 'bad', title: 'Robbed!',
      text: `${loc.robbers} relieve you of ${fmt(lost)} gold dragons.` };
  }

  // ── combat ─────────────────────────────────────────────────
  startFight() {
    const s = this.s;
    const n = 1 + this.ri(0, Math.min(5, Math.floor(s.day / 6) + (this.cargo > 60 ? 1 : 0)));
    s.fight = { enemies: n, start: n, name: this.loc.police };
    s.stats.fights++;
    return this.fightEvent(`${n === 1 ? 'A patrol of' : n + ' patrols of'} ${s.fight.name} ${n === 1 ? 'is' : 'are'} on your trail! They want to inspect your cargo.`);
  }

  bribeCost() { return 250 * (this.s.fight?.enemies || 0) + Math.round(this.s.cash * 0.1); }

  fightEvent(text) {
    const s = this.s, f = s.fight;
    const bribe = this.bribeCost();
    return {
      kind: 'fight', tone: 'bad', title: `${f.name} — ${f.enemies} remaining`, text,
      choices: [
        { id: 'run', label: 'Run' },
        { id: 'fight', label: s.sellswords ? `Fight (${s.sellswords} ⚔)` : 'Fight', disabled: !s.sellswords },
        { id: 'bribe', label: `Bribe (${fmt(bribe)})`, disabled: s.cash < bribe },
        { id: 'surrender', label: 'Surrender cargo' },
      ],
    };
  }

  // Enemies take their shots. Returns a sentence.
  enemyVolley() {
    const s = this.s;
    let dmg = 0, killed = 0;
    for (let i = 0; i < s.fight.enemies; i++) {
      if (this.rng() < 0.35) {
        if (s.sellswords > 0 && this.rng() < 0.2) { s.sellswords--; killed++; }
        else dmg += this.ri(2, 6);
      }
    }
    s.health -= dmg;
    const bits = [];
    if (dmg) bits.push(`You take ${dmg} damage.`);
    if (killed) bits.push(`${killed} sellsword${killed > 1 ? 's' : ''} fall${killed > 1 ? '' : 's'}.`);
    return bits.length ? bits.join(' ') : 'Their blows miss.';
  }

  resolveFight(choice) {
    const s = this.s, f = s.fight;
    if (!f) return [];
    let text = '';
    if (choice === 'run') {
      if (this.rng() < 0.6 - 0.05 * f.enemies) {
        s.fight = null;
        return [{ kind: 'info', tone: 'good', title: 'Escaped!', text: 'You lose them in the back alleys.' }];
      }
      text = 'You can\'t shake them! ' + this.enemyVolley();
    } else if (choice === 'fight' && s.sellswords > 0) {
      let downed = 0;
      for (let i = 0; i < s.sellswords + 1 && f.enemies > 0; i++) {
        if (this.rng() < (i === 0 ? 0.3 : 0.5)) { f.enemies--; downed++; }
      }
      if (f.enemies <= 0) {
        const loot = this.ri(100, 600) * f.start;
        s.cash += loot; s.fight = null;
        return [{ kind: 'info', tone: 'good', title: 'Victory!',
          text: `You cut down the last of them. Searching the bodies, you find ${fmt(loot)} gold.` }];
      }
      text = `You cut down ${downed || 'none'} of them. ` + this.enemyVolley();
    } else if (choice === 'bribe') {
      const cost = this.bribeCost();
      if (s.cash >= cost) {
        s.cash -= cost; s.fight = null;
        return [{ kind: 'info', tone: 'neutral', title: 'Coin Talks',
          text: `You press ${fmt(cost)} gold into their palms. They suddenly remember urgent business elsewhere.` }];
      }
    } else if (choice === 'surrender') {
      const n = this.cargo;
      s.inventory = {}; s.fight = null;
      return [{ kind: 'info', tone: 'bad', title: 'Cargo Seized',
        text: n ? `They confiscate all ${n} units of your cargo "in the name of the King".` : 'They search your empty wagon, curse, and let you go.' }];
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
    if (ev.offer === 'maester') s.health = 100;
    return [];
  }

  // ── end ────────────────────────────────────────────────────
  end(reason, detail) {
    const worth = reason === 'dead' ? Math.min(0, this.worth) : this.worth;
    this.s.over = { reason, worth, rank: rankFor(worth), day: this.s.day, detail };
    this.s.fight = null;
    return [{ kind: 'over', ...this.s.over }];
  }

  retire() { return this.end('time'); }
}
