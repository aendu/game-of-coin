# Life of a Lannister

A turn-based trading game in the spirit of the classic 1984 *Drug Wars*, set in a fantasy realm and played on a voxel map table in the style of a model-maker's mechanical map, with sepia terrain, castles rising from stone plinths and tiny model towns.

**Buy low. Sell high. Pay your debts.** Winter comes in 120 days. Start with 2,000 gold dragons and a 5,500-gold debt to the Iron Bank, trade across the Crownlands, and strike ten deals with the great lords to open the rest of the realm.

It runs in the browser, is built for phones first, and needs no build step. You can host it on GitHub Pages as is.

## Play

<img src="assets/qr.png" alt="QR code: scan to play" width="220">

Scan to play on your phone: https://aendu.github.io/game-of-coin/

### On GitHub Pages
1. Push this folder to a **public** GitHub repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then pick `main` and `/ (root)`.
4. After a minute the game is live at `https://<your-user>.github.io/<repo-name>/`.

On a phone, use **Add to Home Screen** to play it fullscreen like an app.

### Locally
ES modules need a web server, so opening `index.html` straight from disk won't work. Start a server in this folder instead:

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080.

## How it plays

**Trade.** Prices change every day in every town. Staple goods are sold everywhere. Others can only be *bought* in a few places, such as dragonglass on Dragonstone, wildfire in King's Landing, or Valyrian steel in Oldtown and Casterly Rock, but they *sell* for much more elsewhere. Each region has its own resources, such as northern furs, Casterly gold ore, Tarth sapphires or Dornish sand steeds. You can only buy them at home, and the larger towns and cities pay well for them. Markets have depth: a big trade moves the price against you for the rest of the day.

**Travel.** One day within a region, 2–9 days between regions, with a toll at the border. Islands need the ferry (Dragonstone) or a ship. A cog opens sea routes, and sea travel is faster along the coast but risks storms and reavers. Horses shorten overland trips. Sellsword wages, horse feed, ship crews, storage rent and interest are paid every day.

**Goals.** Ten deals, each opening a region, a building or new goods, and each with a catch:

| # | Goal | Where | Needs | Opens | Catch |
|---|---|---|---|---|---|
| 1 | A Lannister Always Pays His Debts | King's Landing | Clear your debt | Cheaper loans, Littlefinger | — |
| 2 | The Master of Coin's Writ | King's Landing | 25,000g net worth, pay 15,000g | Riverlands | 2% of Riverlands sales |
| 3 | A Frey Alliance | The Twins | 40,000g dowry, 40 Dornish Red, 40 Myrish Lace | The North | The Rains of Castamere |
| 4 | Hear Me Roar | The Golden Tooth | 120,000g net worth, pay 50,000g | Westerlands | 10% lion's share |
| 5 | The Bloody Gate | The Bloody Gate | Stone Crow guides, 100,000g worth, 80 lace, 60 poppy | The Vale | The Moon Door |
| 6 | The Iron Price | Pyke (by ship) | A ship, 3 fights won, 20,000g tribute | Iron Islands | Guards hate reavers |
| 7 | The Hand's Tourney | King's Landing | Win the lists (10,000g entry) | The Reach | Wounds, 10-day wait |
| 8 | The Onion Knight | Storm's End (by ship) | 300 onions, 100 salt | Stormlands | You lose your fingertips |
| 9 | Unbowed, Unbent, Unbroken | Sunspear | Dornish guide, 2 Valyrian blades, 40 Arbor Gold | Dorne | Desert heat, poison |
| 10 | The Long Night | Eastwatch-by-the-Sea | Goals 3 & 7, 200 dragonglass, 100 furs, 150 grain | Victory: final fortune × 1.5 | Before day 120 |

Deliveries can be made over several trips. Each completed goal adds **renown**: +30% trade volume in every market, so you can buy and sell more before prices move.

**Buildings.** None of them are free. The Iron Bank and the Street of Steel (armour), the Alchemists' Guild and the Flea Bottom fence are in King's Landing. There are shipwrights in Duskendale and Lannisport, the maester's tower in Rosby, stables and a wainwright in Stokeworth, and the sellsword camp at Harrenhal. The Inn at the Crossroads sells rest and rumours, and White Harbor has a warehouse. Lannisport has an assay office, Oldtown has the Citadel's ravens, and Bitterbridge has a desert outfitter.

**Danger.** Guards and thieves on every road, worse in the wild regions. Run, bribe, surrender your cargo, or fight with hired sellswords. Armour takes the sting out. After day 60 winter is coming: furs grow dearer and the North grows colder.

**Score.** Gold + vault − debt when winter comes on day 120. Top 10 in a local Hall of Fame.

**Controls:** tap a castle or use the **Travel** tab to move, and the **Town** tab for goals and buildings. Tap the **Day** box for your ledger. Drag to pan the map, and pinch or scroll to zoom.

## Balance

`npm run balance` plays 300 full campaigns for each of three bot players. The bots only see what a player sees: today's prices in their town and the ranges. Latest run:

| Player | Median fortune | Top 10% | Goals done (median) |
|---|---|---|---|
| Chases goals in order | 1,261,000g | 3,367,000g | 5 of 10 |
| Crownlands only, no goals | 900,000g | 1,351,000g | 0 |
| Naive (buys below average) | 658,000g | 1,147,000g | 0 |

Chasing goals pays about 1.4× more than staying in the Crownlands (2.5× at the top), but it is riskier. Goals 1–4 and 7 are reached by most players by mid-game. Goals 5, 6, 8 and 9 are late and costly, and the full ten is a real achievement.

## Project layout

```
index.html            page shell, HUD, panel, dialogs
css/style.css         mobile-first styles (bottom sheet → side panel on desktop)
js/data.js            ALL content: goods, towns, regions, coastline, ranks, tuning
js/game.js            pure game logic (no DOM): market, travel, events, combat
js/map3d.js           three.js voxel map: terrain mesher, castles & towns, fog, astrolabe
js/main.js            UI controller that wires logic + map + DOM together
vendor/three/         three.js r188 (vendored, so there are no CDN dependencies)
tests/sim.test.js     1,500 random games pressing every button + all 10 goals in order
tests/balance.js      bot players for balancing (`npm run balance`)
```

Run the logic test with `npm test` (needs Node 18 or later).

## Changing the world

Everything lives in `js/data.js`: money and tuning in `CONFIG`, goods (price ranges, where they can be bought and sold, market volume), towns (position, tags, castle style), regions (tolls, danger), buildings and goals. Change a number, then run `npm test` and `npm run balance` to see the effect.

## Disclaimer

This is an unofficial, non-commercial fan project. It is not affiliated with, endorsed by, or sponsored by any author, publisher, or studio. All place and item names belong to their respective owners. The game contains no copied art, music, or logos. Every model is generated procedurally from code.
