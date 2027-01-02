// Plays thousands of random games, pressing every button the UI offers,
// and checks that the state never breaks.
import { Game, goodById } from '../js/game.js';
import { GOODS, GOALS, LOCATIONS, BUILDINGS, CONFIG } from '../js/data.js';
import { seeded } from './balance.js';

let games = 0, deaths = 0, goalsDone = 0;
const check = (g, where) => {
  const s = g.s;
  for (const k of ['cash', 'debt', 'vault', 'health', 'capacity', 'day']) {
    if (!Number.isFinite(s[k])) throw new Error(`${where}: bad ${k}: ${s[k]}`);
  }
  if (s.cash < 0) throw new Error(`${where}: negative cash ${s.cash}`);
  if (s.debt < 0) throw new Error(`${where}: negative debt`);
  if (g.cargo > s.capacity) throw new Error(`${where}: over capacity ${g.cargo}/${s.capacity}`);
  for (const [id, i] of Object.entries(s.inventory)) if (!(i.qty > 0) || !goodById[id]) throw new Error(`${where}: bad inventory ${id}`);
  if (!s.over && s.day > CONFIG.days) throw new Error(`${where}: past winter but not over`);
  JSON.parse(JSON.stringify(s));
};

for (let n = 0; n < 1500; n++) {
  const rng = seeded(n + 1);
  const g = new Game(null, rng);
  const pick = a => a[Math.floor(rng() * a.length)];
  // give some games a head start so late-game code runs too
  if (n % 3 === 0) { g.s.cash += 5e7; g.s.unlocked = ['crownlands', 'riverlands', 'north', 'westerlands', 'vale', 'reach']; }
  let guard = 0;
  const resolve = q => {
    while (q.length && !g.s.over) {
      const ev = q.shift();
      if (ev.kind === 'fight') q.unshift(...g.resolveFight(pick(ev.choices.filter(c => !c.disabled)).id));
      else if (ev.kind === 'offer') q.unshift(...g.resolveOffer(ev, rng() < 0.5 ? 'accept' : 'decline'));
    }
  };
  while (!g.s.over && guard++ < 600) {
    // trade
    for (const gd of GOODS) {
      if (rng() < 0.3 && g.held(gd.id) && g.s.prices[gd.id]) g.sell(gd.id, Math.ceil(g.held(gd.id) * rng()));
      if (rng() < 0.3 && g.maxBuy(gd.id)) g.buy(gd.id, Math.ceil(g.maxBuy(gd.id) * rng()));
    }
    check(g, 'trade');
    // buildings
    for (const bd of g.buildingsHere()) {
      if (rng() < 0.5) continue;
      ({
        bank: () => { g.repay(g.s.cash * rng()); g.borrow(g.maxBorrow() * rng()); g.deposit(g.s.cash * rng() * 0.3); g.withdraw(g.s.vault * rng()); },
        armor: () => g.buyArmor(bd.id), wagon: () => g.buyWagon(bd.id), ship: () => g.buyShip(bd.id), horses: () => g.buyHorses(bd.id),
        heal: () => g.heal(bd.id), citadel: () => { g.heal(bd.id); g.raven(bd.id); }, hire: () => g.hire(bd.id),
        inn: () => { if (rng() < 0.3) resolve(g.rest(bd.id)); g.rumour(bd.id, pick(GOODS).id); },
        item: () => g.buyItem(bd.id), outfitter: () => g.buyItem(bd.id, pick(bd.items).item),
        fixedbuy: () => g.fixedSell(bd.id, 5), fence: () => { const id = Object.keys(g.s.inventory)[0]; if (id) g.fence(bd.id, id, 3); },
        warehouse: () => { const id = Object.keys(g.s.inventory)[0]; if (id) g.store(bd.id, id, 5); const st = Object.keys(g.stored(bd.town))[0]; if (st) g.take(bd.id, st, 3); },
        none: () => {},
      })[bd.service]();
      check(g, `building ${bd.id}`);
      if (g.s.over) break;
    }
    if (g.s.over) break;
    // goals
    for (const gl of g.goalsHere()) {
      for (const id of Object.keys(gl.deliver || {})) g.deliver(gl.id, id);
      if (gl.tourney) resolve(g.enterTourney(rng() < 0.5));
      else resolve(g.complete(gl.id));
      check(g, `goal ${gl.id}`);
    }
    if (g.s.over) break;
    // travel somewhere reachable
    const dests = LOCATIONS.filter(l => g.route(l.id).ok);
    if (!dests.length) { resolve(g.retire()); break; }
    resolve(g.travel(pick(dests).id));
    check(g, 'travel');
  }
  if (!g.s.over) throw new Error(`game ${n} never ended (day ${g.s.day})`);
  games++;
  if (g.s.over.reason === 'dead') deaths++;
  goalsDone += g.goalsDone();
}
console.log(`ok: ${games} random games, ${deaths} deaths, ${goalsDone} goals completed, no broken state`);

// ── every goal, completed in order, with its effects ─────────
{
  const g = new Game(null, seeded(99));
  const s = g.s;
  const goTo = id => { s.location = id; s.prices = g.marketFor(id, s.day).prices; };
  const expect = (cond, msg) => { if (!cond) throw new Error('goal test: ' + msg); };
  s.cash = 1e9; s.capacity = 5000;
  for (const gl of GOALS) {
    expect(g.goalVisible(gl), `${gl.id} should be visible after its prerequisites`);
    if (gl.req.ship) s.ship = true;
    if (gl.req.item) s.items[gl.req.item] = true;
    if (gl.req.wins) s.stats.wins = gl.req.wins;
    if (gl.req.debtFree) { goTo('kings-landing'); g.repay(s.debt); }
    goTo(gl.at);
    expect(g.atGoal(gl), `${gl.id}: should be at its goal town`);
    for (const [id, q] of Object.entries(gl.deliver || {})) {
      g.addGoods(id, q);
      expect(g.deliver(gl.id, id).ok, `${gl.id}: deliver ${id}`);
    }
    let ev;
    if (gl.tourney) { let tries = 0; while (!g.done(gl.id) && tries++ < 50) { s.tourneyWait = 0; s.health = 100; g.enterTourney(true); } }
    else { expect(g.canComplete(gl), `${gl.id}: should be completable (${g.requirements(gl).filter(r => !r.ok).map(r => r.label)})`); ev = g.complete(gl.id); expect(ev[0]?.kind === 'goal', `${gl.id}: goal event`); }
    expect(g.done(gl.id), `${gl.id}: done`);
    for (const r of gl.unlock || []) expect(s.unlocked.includes(r), `${gl.id}: unlocks ${r}`);
  }
  expect(s.reaver, 'iron price sets reaver');
  expect(s.maxHealth === 90, 'onion knight costs fingertips');
  expect(s.victory, 'long night gives victory');
  goTo('riverrun'); expect(g.saleTax() === 0.02, 'littlefinger cut');
  goTo('lannisport'); expect(g.saleTax() === 0.10, 'lion share');
  expect(g.renownMult() > 2.4, 'renown grows with goals');
  expect(LOCATIONS.every(l => l.id === s.location || g.route(l.id).ok), 'every town reachable at the end: ' + LOCATIONS.filter(l => l.id !== s.location && !g.route(l.id).ok).map(l => l.id));
  const ev = g.retire();
  expect(ev[0].victory && ev[0].worth > 0, 'victory bonus at the end');
  console.log('ok: all 10 goals complete in order with their effects');
}
