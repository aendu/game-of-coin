# Life of a Lannister

A turn-based trading game in the spirit of the classic 1984 *Drug Wars*, set in a fantasy realm and played on a voxel map table in the style of a model-maker's mechanical map, with sepia terrain, castles rising from stone plinths and tiny model towns.

**Buy low. Sell high. Pay your debts.** You have 30 days to turn 2,000 gold dragons and a 5,500 gold debt to the Iron Bank into a fortune.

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

| Mechanic | In this game |
|---|---|
| Boroughs | Six Crownlands towns: King's Landing, Dragonstone, Duskendale, Rosby, Stokeworth, Harrenhal |
| Drugs | Valyrian Steel, Shade of the Evening, Wildfire, Dragonglass, Dornish Red, Myrish Lace, Milk of the Poppy, Sourleaf |
| Trenchcoat | Your wagon: 100 cargo, can be upgraded by passing wainwrights |
| Loan shark | The Iron Bank of Braavos: 10% interest a day, collectors visit if you owe too much |
| Bank | Your vault in King's Landing: 5% interest a day, safe from thieves |
| Police | Gold Cloaks and local guards. Run, bribe, surrender your cargo, or fight |
| Guns | Sellswords: hire up to 4 to fight beside you |
| Muggings | Cutpurses, outlaws, smugglers, the Brotherhood without Banners |
| Hospital | Wandering maesters heal you for a price |

Every town has its own price leanings. Dragonglass is cheap on Dragonstone and poppy is cheap in Rosby. Random market news causes crashes and booms. Your score is gold + vault − debt on day 30. The top 10 scores are kept in a local Hall of Fame.

**Controls:** tap a castle or use the **Travel** tab to move. Drag to pan the map, and pinch or scroll to zoom.

## Project layout

```
index.html            page shell, HUD, panel, dialogs
css/style.css         mobile-first styles (bottom sheet → side panel on desktop)
js/data.js            ALL content: goods, towns, regions, coastline, ranks, tuning
js/game.js            pure game logic (no DOM): market, travel, events, combat
js/map3d.js           three.js voxel map: terrain mesher, castles & towns, fog, astrolabe
js/main.js            UI controller that wires logic + map + DOM together
vendor/three/         three.js r188 (vendored, so there are no CDN dependencies)
tests/sim.test.js     plays 3,000 random games to check the logic
```

Run the logic test with `npm test` (needs Node 18 or later).

## Expanding the world

The rest of the realm is already on the map, shrouded in mist. It's built to grow:

1. **Unlock a region:** in `js/data.js`, set `unlocked: true` on a region in `REGIONS`.
2. **Add towns:** add entries to `LOCATIONS` with `region`, `pos` (grid coords on the 100×240 map), price `bias`, local `police`/`robbers` names and a `castle` style (`capital`, `basalt`, `port`, `keep`, `manor`, `ruin`, or add a new one in `buildCastleVoxels` in `map3d.js`).
3. **Add goods / events:** append to `GOODS`, with `cheap`/`dear` news lines.

Ideas for later chapters: travel times by distance, ships for sea routes, region-specific goods, reputation with the great houses, winter arriving mid-game, unlocking regions by paying for travel papers, and dragons.

## Disclaimer

This is an unofficial, non-commercial fan project. It is not affiliated with, endorsed by, or sponsored by any author, publisher, or studio. All place and item names belong to their respective owners. The game contains no copied art, music, or logos. Every model is generated procedurally from code.
