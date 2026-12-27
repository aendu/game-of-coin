// Plays thousands of random games to make sure the logic never breaks.
import { Game } from '../js/game.js';
import { GOODS } from '../js/data.js';

let games = 0, deaths = 0, totalWorth = 0, best = -Infinity;
for (let g = 0; g < 3000; g++) {
  const game = new Game();
  let guard = 0;
  while (!game.s.over && guard++ < 500) {
    let queue = game.travel(game.pick(game.locations().filter(l => l.id !== game.s.location)).id);
    while (queue.length) {
      const ev = queue.shift();
      if (ev.kind === 'fight') {
        const opts = ev.choices.filter(c => !c.disabled);
        queue.unshift(...game.resolveFight(game.pick(opts).id));
      } else if (ev.kind === 'offer') {
        queue.unshift(...game.resolveOffer(ev, game.rng() < 0.5 ? 'accept' : 'decline'));
      }
    }
    if (game.s.over) break;
    // naive strategy: sell anything above cost, buy the cheapest-relative good
    for (const id of Object.keys(game.s.inventory)) {
      if (game.s.prices[id] && game.s.prices[id] > game.avgCost(id)) game.sell(id, game.held(id));
    }
    if (game.canBank()) game.repay(game.s.cash * 0.5);
    let pick = null, ratio = 1;
    for (const gd of GOODS) {
      const p = game.s.prices[gd.id];
      if (p && p / gd.max < ratio && game.maxBuy(gd.id) > 0) { ratio = p / gd.max; pick = gd.id; }
    }
    if (pick) game.buy(pick, game.maxBuy(pick));
    for (const k of ['cash', 'debt', 'vault', 'health', 'capacity']) {
      if (!Number.isFinite(game.s[k])) throw new Error(`bad ${k}: ${game.s[k]}`);
    }
    if (game.s.cash < 0) throw new Error('negative cash');
    if (game.cargo > game.s.capacity) throw new Error('over capacity');
  }
  if (!game.s.over) throw new Error('game never ended');
  JSON.parse(JSON.stringify(game.s)); // serialisable
  games++; totalWorth += game.s.over.worth; best = Math.max(best, game.s.over.worth);
  if (game.s.over.reason === 'dead') deaths++;
}
console.log(`ok: ${games} games, ${deaths} deaths, avg worth ${Math.round(totalWorth / games)}, best ${best}`);
