// ─────────────────────────────────────────────────────────────
//  LIFE OF A LANNISTER — world data
//  Everything content-related lives here: money, goods, towns,
//  regions, goals and buildings. Balance the game by editing it.
//
//  All money is stored in BRONZE pennies (integers).
//  100 bronze = 1 silver stag, 100 silver = 1 gold dragon.
// ─────────────────────────────────────────────────────────────

export const B = 1, S = 100, G = 10000;           // bronze, silver, gold
const b = n => Math.round(n * B), s = n => Math.round(n * S), g = n => Math.round(n * G);

export const CONFIG = {
  days: 120,                  // winter arrives after day 120
  winterComing: 60,           // from here furs climb and the North gets colder
  coldFrom: 90,               // the North hurts without furs
  startCash: g(20),
  startDebt: g(55),
  startCapacity: 100,
  startHealth: 100,
  debtInterest: 0.02,         // per day, before the debt is cleared once
  debtInterestTrusted: 0.01,  // per day, after goal 1
  maxDebt: g(300),
  maxDebtTrusted: g(1500),
  vaultInterest: 0.005,       // per day
  maxSellswords: 6,
  homeLocation: 'kings-landing',
  tollPerUnit: b(20),         // extra toll per unit of cargo when crossing into a region
  ferry: { fee: s(30), perUnit: b(10) },
  renown: 0.15,               // each goal done: +15% trade volume in every market
  depth: { city: 1.6, market: 1.25, small: 0.8, floor: 0.35, cap: 3, spread: 4 },
  famine: { from: 45, to: 60, town: 'kings-landing', goods: ['grain', 'onions'], mult: 3 },
};

// ── goods ────────────────────────────────────────────────────
// min/max: price range where the good is produced (in bronze).
// buy:  where it can be bought ('*' everywhere, '#tag' by town tag, or town ids).
// sell: extra places where it can only be SOLD, at `away` × the home range.
// size: cargo space per unit.
// vol: units a town trades per day before the price moves against you
//      (buying pushes the price up, selling pushes it down; resets daily).
export const GOODS = [
  // the old staples, traded all over the Crownlands and beyond
  { id: 'sourleaf', vol: 150, name: 'Sourleaf', short: 'Sourleaf', color: '#6d8a3a', min: s(10), max: s(60), buy: ['*'],
    dear: ['Ironborn sailors are in port and want sourleaf. Prices climb!'],
    cheap: ['Ironborn raiders dump a whole hold of sourleaf at the quay!'] },
  { id: 'poppy', vol: 80, name: 'Milk of the Poppy', short: 'Poppy', color: '#e6dcc8', min: s(90), max: s(250), buy: ['*'],
    dear: ['Plague in the streets! Maesters pay any price for milk of the poppy!'],
    cheap: ['A Citadel shipment of milk of the poppy fell off a wagon!'] },
  { id: 'dornish', vol: 50, name: 'Dornish Red', short: 'Dornish Red', color: '#7a1f2b', min: s(300), max: s(900), buy: ['*'],
    dear: ['A lord throws a feast! Dornish Red is in high demand!'],
    cheap: ['A Dornish wine galley unloads at the docks. Barrels go for a song!'] },
  { id: 'lace', vol: 50, name: 'Myrish Lace', short: 'Myrish Lace', color: '#d9cfb8', min: s(150), max: s(450), buy: ['#port'], sell: ['*'], away: [1, 1.5],
    dear: ['A royal wedding is announced! Every lady wants Myrish lace!'],
    cheap: ['A Myrish trader goes bankrupt and sells his lace by the bolt!'] },
  { id: 'dragonglass', vol: 28, name: 'Dragonglass', short: 'Dragonglass', color: '#1c1c22', min: g(5), max: g(14), buy: ['dragonstone'], sell: ['*'], away: [1.1, 1.8],
    dear: ['Rumours of White Walkers beyond the Wall! Everyone wants dragonglass!'],
    cheap: ['Miners strike a fresh vein of dragonglass. The market is flooded!'] },
  { id: 'wildfire', vol: 10, name: 'Wildfire', short: 'Wildfire', color: '#3fbf4a', min: g(15), max: g(44), buy: ['kings-landing'], sell: ['*'], away: [1, 1.5],
    dear: ['A lord prepares for a siege. Wildfire prices explode!'],
    cheap: ['The Alchemists find a forgotten cache of wildfire beneath the city!'] },
  { id: 'shade', vol: 4, name: 'Shade of the Evening', short: 'Shade', color: '#4b3f8f', min: g(60), max: g(160),
    buy: ['duskendale', 'gulltown', 'lannisport', 'oldtown', 'sunspear', 'white-harbor'], sell: ['*'], away: [1, 1.4],
    dear: ['Warlocks from Qarth buy every drop of Shade of the Evening!'],
    cheap: ['A Qartheen galley dumps its cargo of Shade of the Evening!'] },
  { id: 'valyrian', vol: 2, name: 'Valyrian Steel', short: 'Valyrian', color: '#9aa3b5', min: g(400), max: g(900),
    buy: ['oldtown', 'casterly-rock'], sell: ['#market'], away: [1, 1.6],
    dear: ['A great lord seeks a Valyrian blade for his heir. Prices soar!'],
    cheap: ['A ruined house sells its ancestral sword for bread. Valyrian steel is cheap!'] },

  // bulk food, cheap in bronze
  { id: 'onions', vol: 400, name: 'Onions', short: 'Onions', color: '#b98a4a', min: b(10), max: b(40),
    buy: ['stokeworth', 'rosby', 'highgarden', 'bitterbridge'], sell: ['*'], away: [1.5, 3],
    dear: ['A besieged castle is starving. Onions are worth their weight in silver!'],
    cheap: ['A bumper harvest: onions are rotting in the fields.'] },

  // regional resources: bought only at home, sold in larger towns and cities
  { id: 'salt', vol: 250, name: 'Saltpans Salt', short: 'Salt', color: '#e8e4dc', region: 'riverlands', min: b(30), max: b(90),
    buy: ['saltpans', 'fairmarket'], sell: ['#market'], away: [2.5, 5],
    dear: ['Winter stores must be salted. Salt prices rise!'], cheap: ['The salt pans overflow. Salt is cheap!'] },
  { id: 'ale', vol: 200, name: 'Crossroads Ale', short: 'Ale', color: '#a8742e', region: 'riverlands', min: b(40), max: b(150),
    buy: ['inn-crossroads', 'riverrun'], sell: ['#market'], away: [2.5, 5],
    dear: ['Soldiers on the march drink the land dry!'], cheap: ['A brewer\'s cellar floods. Ale goes cheap!'] },
  { id: 'furs', vol: 60, name: 'Northern Furs', short: 'Furs', color: '#6b5440', region: 'north', min: g(2), max: g(6),
    buy: ['winterfell', 'castle-black', 'moat-cailin', 'eastwatch'], sell: ['#market'], away: [2, 4], winter: true,
    dear: ['Winter is coming. Every southron lord wants northern furs!'], cheap: ['Trappers come down from the Wolfswood with heavy packs!'] },
  { id: 'whaleoil', vol: 80, name: 'Whale Oil', short: 'Whale Oil', color: '#c9b46a', region: 'north', min: s(30), max: s(90),
    buy: ['white-harbor'], sell: ['#market'], away: [2.5, 4.5],
    dear: ['Long nights ahead: lamps need whale oil!'], cheap: ['The whalers of White Harbor return with full holds!'] },
  { id: 'goldore', vol: 20, name: 'Casterly Gold Ore', short: 'Gold Ore', color: '#d4a62a', region: 'westerlands', min: g(20), max: g(50),
    buy: ['casterly-rock', 'golden-tooth'], sell: ['#market'], away: [1.8, 3.2],
    dear: ['The crown debases its coin and needs gold!'], cheap: ['A rich new seam under the Rock floods the market!'] },
  { id: 'steel', vol: 45, name: 'Lannisport Steel', short: 'Steel', color: '#8d939c', region: 'westerlands', min: g(4), max: g(12),
    buy: ['lannisport'], sell: ['#market'], away: [2, 3.5],
    dear: ['War is coming! Every lord arms his levies!'], cheap: ['Peace is declared. Smiths sell off their stock!'] },
  { id: 'runic', vol: 12, name: 'Runic Bronze', short: 'Runic Bronze', color: '#a0703a', region: 'vale', min: g(30), max: g(90),
    buy: ['runestone'], sell: ['#market'], away: [2.2, 4],
    dear: ['Knights want armour like the Royces\'! Runic bronze is prized!'], cheap: ['The Royces melt old armour. Runic bronze is cheap!'] },
  { id: 'plunder', vol: 25, name: 'Reaver\'s Plunder', short: 'Plunder', color: '#5b6b74', region: 'iron', min: g(2), max: g(15),
    buy: ['pyke', 'lordsport'], sell: ['#port'], away: [1.8, 3.5], hot: true,
    dear: ['Collectors pay well for loot, no questions asked.'], cheap: ['The reavers are back from a rich season. Plunder is cheap!'] },
  { id: 'arbor', vol: 40, name: 'Arbor Gold', short: 'Arbor Gold', color: '#e2b84a', region: 'reach', min: g(6), max: g(18),
    buy: ['the-arbor', 'oldtown', 'highgarden'], sell: ['#market'], away: [2, 3.5],
    dear: ['A royal feast calls for Arbor gold!'], cheap: ['A vintage glut at the Arbor!'] },
  { id: 'grain', vol: 500, name: 'Reach Grain', short: 'Grain', color: '#c8a45a', region: 'reach', min: b(15), max: b(60),
    buy: ['highgarden', 'bitterbridge'], sell: ['#market'], away: [2.5, 6],
    dear: ['Hungry mouths everywhere. Grain is dear!'], cheap: ['The Reach harvest is the best in years!'] },
  { id: 'sapphires', vol: 6, name: 'Tarth Sapphires', short: 'Sapphires', color: '#2f5fa8', region: 'stormlands', min: g(80), max: g(220),
    buy: ['evenfall'], sell: ['#market'], away: [2, 3.5],
    dear: ['A prince wants sapphires for his bride!'], cheap: ['Miners on Tarth strike a rich seam!'] },
  { id: 'oranges', vol: 100, name: 'Blood Oranges', short: 'Oranges', color: '#c8452e', region: 'dorne', min: s(20), max: s(60),
    buy: ['sunspear', 'hellholt'], sell: ['#market'], away: [2.5, 5],
    dear: ['Northern lords have never tasted a blood orange. They pay anything!'], cheap: ['The orange groves of Sunspear are heavy with fruit!'] },
  { id: 'steeds', vol: 5, name: 'Sand Steeds', short: 'Sand Steeds', color: '#d9b77c', region: 'dorne', min: g(60), max: g(150), size: 5,
    buy: ['sunspear', 'starfall'], sell: ['#market'], away: [2, 3.5],
    dear: ['Knights want Dornish sand steeds for the tourney!'], cheap: ['A breeder sells off his herd!'] },
];

// ── map ──────────────────────────────────────────────────────
// Grid coords: x = west→east, y = north→south, map is MAP.w × MAP.h.
export const MAP = { w: 100, h: 240 };

// Regions. Only crownlands starts open; goals open the rest.
// toll: paid when crossing into the region. danger: scales guards & thieves.
export const REGIONS = [
  { id: 'crownlands', name: 'The Crownlands', unlocked: true, label: [62, 148], toll: s(30), danger: 1.0 },
  { id: 'riverlands', name: 'The Riverlands', label: [38, 122], toll: s(50), danger: 1.5 },
  { id: 'north',      name: 'The North',      label: [44, 62],  toll: g(2),  danger: 1.1 },
  { id: 'westerlands',name: 'The Westerlands',label: [22, 140], toll: g(3),  danger: 0.9 },
  { id: 'vale',       name: 'The Vale',       label: [76, 122], toll: g(2),  danger: 1.5 },
  { id: 'iron',       name: 'The Iron Islands', label: [9, 118], toll: 0,    danger: 1.7 },
  { id: 'reach',      name: 'The Reach',      label: [36, 184], toll: g(1),  danger: 0.6 },
  { id: 'stormlands', name: 'The Stormlands', label: [76, 186], toll: g(1),  danger: 1.0 },
  { id: 'dorne',      name: 'Dorne',          label: [66, 222], toll: g(3),  danger: 1.3 },
  { id: 'beyond',     name: 'Beyond the Wall', label: [48, 14], toll: 0,     danger: 2.0, never: true },
];

// Towns.
//  tags: 'market' (a larger town that buys regional goods), 'port', 'city'
//  coast: 'e' | 'w' for ports (sea routes between coasts sail round Dorne)
//  sea: only reachable by ship · ferry: reachable by ferry without a ship
//  gate: reachable once this region is open, even before its own region
//        opens (its market stays shut until then) — used for goal towns
//  bias: price nudges at this town (0.8 = 20% cheaper)
export const LOCATIONS = [
  // ── Crownlands ──
  { id: 'kings-landing', name: "King's Landing", region: 'crownlands', pos: [67, 160], tags: ['market', 'port', 'city'], coast: 'e',
    blurb: 'The capital. Home to the Iron Throne, the Iron Bank\'s counting house, the Alchemists\' Guild and the finest cutpurses of Flea Bottom.',
    police: 'Gold Cloaks', robbers: 'Cutpurses from Flea Bottom', bias: { lace: 1.15, dornish: 1.1 },
    castle: { style: 'capital', stone: '#c9b48a', roof: '#9a5b36' } },
  { id: 'dragonstone', name: 'Dragonstone', region: 'crownlands', pos: [84, 154], tags: ['port'], coast: 'e', sea: true, ferry: true,
    blurb: 'A brooding island fortress of black stone. The only place in the realm where dragonglass is mined.',
    police: 'Dragonstone guards', robbers: 'Smugglers from the Gullet', bias: { shade: 1.1 },
    castle: { style: 'basalt', stone: '#3b3a3f', roof: '#5a2222' } },
  { id: 'duskendale', name: 'Duskendale', region: 'crownlands', pos: [73, 149], tags: ['port', 'market'], coast: 'e',
    blurb: 'A busy port on Crackclaw Point. Myrish and Qartheen traders drop anchor here, and its shipwright builds sturdy cogs.',
    police: 'Harbour watchmen', robbers: 'Wharf rats', bias: { lace: 0.85, sourleaf: 0.85 },
    castle: { style: 'port', stone: '#b7a98d', roof: '#4c5563' } },
  { id: 'rosby', name: 'Rosby', region: 'crownlands', pos: [62, 153],
    blurb: 'A sleepy market town on the road north. Its maester keeps a well-stocked tower.',
    police: 'Rosby men-at-arms', robbers: 'Outlaws on the Rosby road', bias: { poppy: 0.8 },
    castle: { style: 'keep', stone: '#a89a7e', roof: '#6b4a2b' } },
  { id: 'stokeworth', name: 'Stokeworth', region: 'crownlands', pos: [58, 162],
    blurb: 'Rich farmland, onion fields and good stables. Lady Stokeworth\'s feasts drink the realm dry.',
    police: 'Stokeworth guards', robbers: 'Hedge knights fallen on hard times', bias: { dornish: 0.85, sourleaf: 1.1 },
    castle: { style: 'manor', stone: '#bfae88', roof: '#7a5232' } },
  { id: 'harrenhal', name: 'Harrenhal', region: 'crownlands', pos: [50, 136],
    blurb: 'The cursed ruin on the God\'s Eye. Sellswords camp in its shadow, and no one asks where your goods came from.',
    police: 'Brave Companions', robbers: 'The Brotherhood without Banners', bias: { wildfire: 1.2 },
    castle: { style: 'ruin', stone: '#55524c', roof: '#2a2a2a' } },

  // ── Riverlands (goal 2) ──
  { id: 'riverrun', name: 'Riverrun', region: 'riverlands', pos: [38, 128], tags: ['market'],
    blurb: 'Seat of House Tully, where the Tumblestone meets the Red Fork.',
    police: 'Tully guards', robbers: 'The Brotherhood without Banners', bias: { ale: 0.9 },
    castle: { style: 'keep', stone: '#a8a08a', roof: '#4c5563' } },
  { id: 'inn-crossroads', name: 'Inn at the Crossroads', region: 'riverlands', pos: [46, 126],
    blurb: 'The old inn where the kingsroad meets the river road. Travellers rest here and trade rumours.',
    police: 'Lannister foragers', robbers: 'The Bloody Mummers', bias: {},
    castle: { style: 'inn', stone: '#b59b72', roof: '#6e4a2e' } },
  { id: 'saltpans', name: 'Saltpans', region: 'riverlands', pos: [56, 127], tags: ['port'], coast: 'e',
    blurb: 'A small port on the Bay of Crabs, white with salt flats.',
    police: 'Saltpans watch', robbers: 'The Bloody Mummers', bias: {},
    castle: { style: 'port', stone: '#cfc6b0', roof: '#6e4a2e' } },
  { id: 'twins', name: 'The Twins', region: 'riverlands', pos: [42, 112],
    blurb: 'Two castles and a bridge over the Green Fork. Lord Walder Frey lets no one cross without paying.',
    police: 'Frey men-at-arms', robbers: 'Frey bastards', bias: {},
    castle: { style: 'twins', stone: '#8f8a7c', roof: '#4c5563' } },
  { id: 'fairmarket', name: 'Fairmarket', region: 'riverlands', pos: [34, 119],
    blurb: 'A market town in the west of the Riverlands, known for its salt and cattle fairs.',
    police: 'Vance guards', robbers: 'Broken men', bias: { salt: 1.2 },
    castle: { style: 'manor', stone: '#b5a584', roof: '#5a4a3a' } },

  // ── North (goal 3) ──
  { id: 'moat-cailin', name: 'Moat Cailin', region: 'north', pos: [44, 99],
    blurb: 'Ruined towers in the swamps of the Neck. The gateway to the North.',
    police: 'Crannogmen', robbers: 'Ironborn stragglers', bias: { furs: 1.15 },
    castle: { style: 'ruin', stone: '#5e5a4e', roof: '#2a2a2a' } },
  { id: 'white-harbor', name: 'White Harbor', region: 'north', pos: [61, 86], tags: ['market', 'port', 'city'], coast: 'e',
    blurb: 'The North\'s only city, built of white stone at the mouth of the White Knife. Whalers and merchants crowd its quays.',
    police: 'Manderly guards', robbers: 'Wharf rats', bias: {},
    castle: { style: 'port', stone: '#e2ddd0', roof: '#4c5563' } },
  { id: 'winterfell', name: 'Winterfell', region: 'north', pos: [42, 66], tags: ['market'],
    blurb: 'Seat of House Stark. Grey walls, hot springs, and trappers bringing furs from the Wolfswood.',
    police: 'Stark guards', robbers: 'Wildling raiders', bias: {},
    castle: { style: 'keep', stone: '#8d8b84', roof: '#4c5563' } },
  { id: 'castle-black', name: 'Castle Black', region: 'north', pos: [46, 34],
    blurb: 'Headquarters of the Night\'s Watch at the foot of the Wall. Rangers trade furs from the haunted forest.',
    police: 'Night\'s Watch rangers', robbers: 'Wildlings', bias: { furs: 0.85 },
    castle: { style: 'wall', stone: '#8e8a80', roof: '#3a3a40' } },
  { id: 'eastwatch', name: 'Eastwatch-by-the-Sea', region: 'north', pos: [66, 34], tags: ['port'], coast: 'e',
    blurb: 'The Night\'s Watch\'s sea fort where the Wall meets the Bay of Seals. Supply ships for the Watch unload here.',
    police: 'Night\'s Watch', robbers: 'Wildling raiders from the sea', bias: { furs: 0.9 },
    castle: { style: 'wall', stone: '#8a8780', roof: '#3a3a40' } },

  // ── Westerlands (goal 4) ──
  { id: 'golden-tooth', name: 'The Golden Tooth', region: 'westerlands', gate: 'riverlands', pos: [28, 134],
    blurb: 'A Lannister stronghold guarding the pass into the Westerlands. Its mines still give gold.',
    police: 'Lannister garrison', robbers: 'Mountain clansmen', bias: { goldore: 1.1 },
    castle: { style: 'keep', stone: '#b8955f', roof: '#9a5b36' } },
  { id: 'casterly-rock', name: 'Casterly Rock', region: 'westerlands', pos: [19, 141],
    blurb: 'The seat of House Lannister, carved into a mountain of stone above the gold mines.',
    police: 'Lannister guards', robbers: 'Gold thieves', bias: {},
    castle: { style: 'rock', stone: '#a98c62', roof: '#9a5b36' } },
  { id: 'lannisport', name: 'Lannisport', region: 'westerlands', pos: [21, 150], tags: ['market', 'port', 'city'], coast: 'w',
    blurb: 'The great port below Casterly Rock. Its smiths forge the best steel in the west.',
    police: 'City watch', robbers: 'Cutpurses', bias: {},
    castle: { style: 'port', stone: '#cdb184', roof: '#9a5b36' } },

  // ── Vale (goal 5) ──
  { id: 'bloody-gate', name: 'The Bloody Gate', region: 'vale', gate: 'riverlands', pos: [66, 125],
    blurb: 'The fortified pass into the Vale. The Knight of the Bloody Gate lets no one through without Lady Lysa\'s leave.',
    police: 'Knights of the Bloody Gate', robbers: 'Burned Men', bias: {},
    castle: { style: 'keep', stone: '#9a9384', roof: '#4c5563' } },
  { id: 'eyrie', name: 'The Eyrie', region: 'vale', pos: [73, 120],
    blurb: 'The Arryn castle high on the Giant\'s Lance. Beware the Moon Door.',
    police: 'Arryn guards', robbers: 'Stone Crows', bias: { lace: 1.2, poppy: 1.2 },
    castle: { style: 'eyrie', stone: '#d8d2c4', roof: '#4c5563' } },
  { id: 'runestone', name: 'Runestone', region: 'vale', pos: [80, 126],
    blurb: 'Seat of House Royce, whose smiths work bronze carved with runes of the First Men.',
    police: 'Royce men', robbers: 'Milk Snakes', bias: {},
    castle: { style: 'keep', stone: '#8f7a5a', roof: '#6e4a2e' } },
  { id: 'gulltown', name: 'Gulltown', region: 'vale', pos: [81, 134], tags: ['market', 'port', 'city'], coast: 'e',
    blurb: 'The Vale\'s busy port on the Bite, full of Braavosi and Pentoshi ships.',
    police: 'Gulltown watch', robbers: 'Smugglers', bias: {},
    castle: { style: 'port', stone: '#c2b597', roof: '#4c5563' } },

  // ── Iron Islands (goal 6, by ship) ──
  { id: 'pyke', name: 'Pyke', region: 'iron', gate: 'crownlands', pos: [7, 118], tags: ['port'], coast: 'w', sea: true,
    blurb: 'Seat of House Greyjoy, towers on sea stacks joined by swaying bridges. The ironborn trade only with those who paid the iron price.',
    police: 'Greyjoy reavers', robbers: 'Drowned men', bias: {},
    castle: { style: 'basalt', stone: '#5a5d60', roof: '#2e3134' } },
  { id: 'lordsport', name: 'Lordsport', region: 'iron', pos: [12, 124], tags: ['port'], coast: 'w', sea: true,
    blurb: 'The main harbour of the Iron Islands, where reavers sell their plunder.',
    police: 'Ironborn', robbers: 'Thralls', bias: {},
    castle: { style: 'port', stone: '#77776f', roof: '#3a3a40' } },

  // ── Reach (goal 7) ──
  { id: 'bitterbridge', name: 'Bitterbridge', region: 'reach', pos: [46, 170],
    blurb: 'A bridge town on the Mander where the roseroad begins. Outfitters sell water and guides for the Dornish desert.',
    police: 'Caswell guards', robbers: 'Outlaws', bias: {},
    castle: { style: 'manor', stone: '#c2ab7e', roof: '#5e6a3a' } },
  { id: 'highgarden', name: 'Highgarden', region: 'reach', pos: [34, 182], tags: ['market'],
    blurb: 'The Tyrell seat among rose gardens and endless fields. The breadbasket of the realm.',
    police: 'Tyrell knights', robbers: 'Hedge knights', bias: {},
    castle: { style: 'keep', stone: '#d6c7a0', roof: '#5e6a3a' } },
  { id: 'oldtown', name: 'Oldtown', region: 'reach', pos: [25, 203], tags: ['market', 'port', 'city'], coast: 'w',
    blurb: 'The oldest city in Westeros, under the Hightower. The Citadel sends ravens to every corner of the realm.',
    police: 'Hightower guards', robbers: 'Cutpurses', bias: { valyrian: 1.05 },
    castle: { style: 'hightower', stone: '#cfc6b0', roof: '#4c5563' } },
  { id: 'the-arbor', name: 'The Arbor', region: 'reach', pos: [20, 218], tags: ['port'], coast: 'w', sea: true,
    blurb: 'An island of vineyards. Arbor gold is pressed here.',
    police: 'Redwyne guards', robbers: 'Pirates of the Stepstones', bias: { arbor: 0.85 },
    castle: { style: 'manor', stone: '#d2c29a', roof: '#7a2f3a' } },

  // ── Stormlands (goal 8) ──
  { id: 'storms-end', name: "Storm's End", region: 'stormlands', gate: 'crownlands', pos: [83, 184], tags: ['market', 'port'], coast: 'e', seaUntilOpen: true,
    blurb: 'The great drum tower of House Baratheon, under siege. Only a smuggler by sea can reach it.',
    police: 'Baratheon guards', robbers: 'Siege stragglers', bias: {},
    castle: { style: 'drum', stone: '#8c8678', roof: '#3a3a40' } },
  { id: 'bronzegate', name: 'Bronzegate', region: 'stormlands', pos: [71, 176],
    blurb: 'Seat of House Buckler on the edge of the Kingswood.',
    police: 'Buckler guards', robbers: 'The Kingswood Brotherhood', bias: {},
    castle: { style: 'keep', stone: '#9c7a4e', roof: '#6e4a2e' } },
  { id: 'evenfall', name: 'Evenfall Hall', region: 'stormlands', pos: [90, 180], tags: ['port'], coast: 'e', sea: true,
    blurb: 'The hall of House Tarth on the Sapphire Isle.',
    police: 'Tarth guards', robbers: 'Stepstones pirates', bias: {},
    castle: { style: 'keep', stone: '#b9b3a6', roof: '#2f5fa8' } },

  // ── Dorne (goal 9) ──
  { id: 'sunspear', name: 'Sunspear', region: 'dorne', gate: 'reach', pos: [92, 221], tags: ['market', 'port', 'city'], coast: 'e',
    blurb: 'The seat of House Martell, domes and towers above the shadow city. Prince Doran watches from the Water Gardens.',
    police: 'Martell spearmen', robbers: 'Shadow City thieves', bias: { dornish: 0.6 },
    castle: { style: 'dome', stone: '#d9b77c', roof: '#b8893e' } },
  { id: 'hellholt', name: 'Hellholt', region: 'dorne', pos: [62, 224],
    blurb: 'A hot sandstone castle of House Uller in the deep desert.',
    police: 'Uller guards', robbers: 'Desert raiders', bias: { dornish: 0.7 },
    castle: { style: 'keep', stone: '#c89a62', roof: '#9a5b36' } },
  { id: 'starfall', name: 'Starfall', region: 'dorne', pos: [36, 219], tags: ['port'], coast: 'w',
    blurb: 'House Dayne\'s pale tower where the Torrentine meets the sea.',
    police: 'Dayne guards', robbers: 'Boneway outlaws', bias: { dornish: 0.75 },
    castle: { style: 'hightower', stone: '#e6e0d2', roof: '#8a93a0' } },
];

// Not playable: whispers from beyond the Wall.
export const FUTURE_SITES = [
  { name: 'Hardhome',       pos: [70, 12] },
  { name: "Craster's Keep", pos: [40, 16] },
];

// ── buildings ────────────────────────────────────────────────
// Every service costs money, and some buildings open only after a goal.
export const BUILDINGS = [
  { id: 'ironbank', town: 'kings-landing', name: 'Iron Bank of Braavos', blurb: 'Loans, repayments and a vault that earns interest.', service: 'bank' },
  { id: 'master-of-coin', town: 'kings-landing', name: "Master of Coin's Office", needs: 'debts', blurb: 'Lord Baelish sells writs of passage, for a price.', service: 'none' },
  { id: 'steel', town: 'kings-landing', name: 'Street of Steel', blurb: 'Armour takes the sting out of a fight.', service: 'armor',
    levels: [{ name: 'Boiled leather', price: g(20), guard: 0.75 }, { name: 'Chainmail', price: g(80), guard: 0.55 }, { name: 'Tobho Mott plate', price: g(300), guard: 0.4 }] },
  { id: 'alchemists', town: 'kings-landing', name: "Alchemists' Guild", blurb: 'The pyromancers always buy wildfire back, at a fixed price.', service: 'fixedbuy', good: 'wildfire', price: g(28) },
  { id: 'fence', town: 'kings-landing', name: 'Flea Bottom Fence', needs: 'iron', blurb: 'Buys plunder well and anything else badly.', service: 'fence', plunder: g(18), rate: 0.5 },
  { id: 'tourney', town: 'kings-landing', name: 'Tourney Grounds', needs: 'writ', blurb: 'The Hand\'s Tourney. Fame for the winners.', service: 'none' },
  { id: 'warehouse-kl', town: 'kings-landing', name: 'Royal Warehouse', needs: 'writ', blurb: 'Store goods between journeys.', service: 'warehouse', rent: b(2) },
  { id: 'shipwright', town: 'duskendale', name: 'Shipwright', blurb: 'A cog opens the sea: islands, sea routes and a big hold.', service: 'ship', price: g(400), extra: 150, upkeep: g(1) },
  { id: 'shipwright-l', town: 'lannisport', name: 'Lannisport Shipyard', blurb: 'Cogs for the western sea.', service: 'ship', price: g(450), extra: 150, upkeep: g(1) },
  { id: 'maester', town: 'rosby', name: "Maester's Tower", blurb: 'Wounds tended at a fair price.', service: 'heal', perHp: s(10) },
  { id: 'stables', town: 'stokeworth', name: 'Stables', blurb: 'Fast horses shorten long journeys between regions.', service: 'horses', price: g(60), upkeep: s(50) },
  { id: 'wainwright', town: 'stokeworth', name: 'Wainwright', blurb: 'Bigger wagons: +25 cargo each.', service: 'wagon',
    levels: [g(30), g(60), g(120), g(240), g(480), g(960)] },
  { id: 'camp', town: 'harrenhal', name: 'Sellsword Camp', blurb: 'Blades for hire, any day. Each one costs wages every day.', service: 'hire', price: g(40), step: g(10), upkeep: s(30) },
  { id: 'inn', town: 'inn-crossroads', name: 'The Inn', blurb: 'A bed, a hot meal and the gossip of the road.', service: 'inn', rest: s(30), restHp: 30, rumour: s(50) },
  { id: 'stonecrows', town: 'bloody-gate', name: 'Stone Crow Camp', blurb: 'Clansmen who know the high road. Needed to reach the Eyrie.', service: 'item', item: 'stonecrows', price: g(200), beforeOpen: true },
  { id: 'warehouse-wh', town: 'white-harbor', name: 'Manderly Warehouse', blurb: 'Store goods close to the Wall.', service: 'warehouse', rent: b(2) },
  { id: 'assay', town: 'lannisport', name: 'Assay Office', blurb: 'Buys gold ore at a fixed price, every day.', service: 'fixedbuy', good: 'goldore', price: g(60) },
  { id: 'citadel', town: 'oldtown', name: 'The Citadel', blurb: 'Ravens carry news of every market you can reach. Archmaesters heal, too.', service: 'citadel', raven: g(2), perHp: s(6) },
  { id: 'outfitter', town: 'bitterbridge', name: 'Desert Outfitter', blurb: 'Water skins and a Dornish guide for the crossing.', service: 'outfitter',
    items: [{ item: 'waterskins', name: 'Water skins', price: g(8) }, { item: 'dornishguide', name: 'Dornish guide', price: g(150) }] },
  { id: 'stables-h', town: 'highgarden', name: 'Tyrell Stables', blurb: 'Fast horses for the long roads.', service: 'horses', price: g(60), upkeep: s(50) },
];

// ── goals ────────────────────────────────────────────────────
// at: town where the goal is completed (at `building` if set).
// req: conditions · pay: paid on completion · deliver: goods handed over
// (deliveries can be made in several trips) · unlock: regions opened.
export const GOALS = [
  { id: 'debts', n: 1, title: 'A Lannister Always Pays His Debts', at: 'kings-landing', building: 'ironbank',
    giver: 'The Iron Bank of Braavos',
    text: 'Clear the debt you started with. The Iron Bank remembers who pays.',
    req: { debtFree: true },
    reward: 'Cheaper loans (1% a day), credit up to 1,500g, and Lord Baelish will see you.',
    catch: 'None. The Iron Bank is simply pleased.' },
  { id: 'writ', n: 2, title: "The Master of Coin's Writ", at: 'kings-landing', building: 'master-of-coin',
    giver: 'Lord Petyr Baelish',
    text: 'Littlefinger will sign a writ of free passage for the Riverlands. He wants a fee, and proof you are worth the ink.',
    req: { goals: ['debts'], worth: g(250) }, pay: g(150), unlock: ['riverlands'],
    reward: 'The Riverlands open. The Tourney Grounds and the Royal Warehouse open in King\'s Landing.',
    catch: 'Littlefinger takes 2% of every sale you make in the Riverlands. Outlaws roam the river roads.' },
  { id: 'frey', n: 3, title: 'A Frey Alliance', at: 'twins',
    giver: 'Lord Walder Frey',
    text: 'Lord Walder will let you cross the Twins if you marry one of his daughters. He wants a dowry and a wedding feast: Dornish Red and Myrish lace.',
    req: { goals: ['writ'] }, pay: g(400), deliver: { dornish: 40, lace: 40 }, unlock: ['north'],
    reward: 'The North opens, with no toll at the Twins.',
    catch: 'The Rains of Castamere: every time you cross the Twins there is a small chance the Freys seize all your cargo.' },
  { id: 'roar', n: 4, title: 'Hear Me Roar', at: 'golden-tooth',
    giver: 'Lord Tywin Lannister',
    text: 'The Lannisters open the Golden Tooth only to merchants of real standing, and only after a generous guest gift.',
    req: { goals: ['writ'], worth: g(1200) }, pay: g(500), unlock: ['westerlands'],
    reward: 'The Westerlands open: gold ore, Lannisport steel, and a second shipyard.',
    catch: 'The lion\'s share: House Lannister takes 10% of every sale you make in the Westerlands.' },
  { id: 'vale', n: 5, title: 'The Bloody Gate', at: 'bloody-gate',
    giver: 'Lady Lysa Arryn',
    text: 'Lady Lysa is afraid, ill and vain. Bring her lace and milk of the poppy, hire Stone Crow guides for the high road, and the Bloody Gate will open.',
    req: { goals: ['writ'], item: 'stonecrows', worth: g(1000) }, deliver: { lace: 80, poppy: 60 }, unlock: ['vale'],
    reward: 'The Vale opens: runic bronze from Runestone and the port of Gulltown.',
    catch: 'Mountain clans raid the high road. Anyone caught with Shade of the Evening in the Vale may face the Moon Door.' },
  { id: 'iron', n: 6, title: 'The Iron Price', at: 'pyke',
    giver: 'Lord Balon Greyjoy',
    text: 'The ironborn do not trade, they take. Prove you are one of them: own a ship, win your fights, and pay tribute to the Seastone Chair.',
    req: { goals: ['writ'], ship: true, wins: 3 }, pay: g(200), unlock: ['iron'],
    reward: 'The Iron Islands open: cheap plunder. The Flea Bottom fence will deal with you.',
    catch: 'Friend of reavers: guards in the North and the Westerlands stop you more often and refuse bribes.' },
  { id: 'tourney', n: 7, title: "The Hand's Tourney", at: 'kings-landing', building: 'tourney', tourney: true,
    giver: 'The Hand of the King',
    text: 'Win the Hand\'s Tourney and the Tyrells will welcome you to the Reach. Enter the lists with your sellswords, your armour, or a champion you hire.',
    req: { goals: ['writ'] }, entry: g(100), champion: g(250),
    unlock: ['reach'],
    reward: 'The Reach opens: grain, Arbor gold, Oldtown and the Citadel.',
    catch: 'A lost bout costs the entry fee and blood, and you must wait 10 days to enter again.' },
  { id: 'onions', n: 8, title: 'The Onion Knight', at: 'storms-end',
    giver: 'Lord Stannis Baratheon',
    text: 'Storm\'s End is starving under siege. Run the blockade by sea with onions and salt, as a certain smuggler once did.',
    req: { goals: ['writ'], ship: true }, deliver: { onions: 300, salt: 100 }, unlock: ['stormlands'],
    reward: 'The Stormlands open: Tarth sapphires and Bronzegate.',
    catch: 'Stannis rewards a smuggler, and punishes him too. He takes your fingertips: 10 less maximum health, forever.' },
  { id: 'dorne', n: 9, title: 'Unbowed, Unbent, Unbroken', at: 'sunspear',
    giver: 'Prince Doran Martell',
    text: 'Cross the desert with a Dornish guide and bring Prince Doran gifts worthy of Sunspear: Valyrian blades and Arbor gold.',
    req: { goals: ['tourney'], item: 'dornishguide' }, deliver: { valyrian: 2, arbor: 40 }, unlock: ['dorne'],
    reward: 'Dorne opens: blood oranges, sand steeds and cheap Dornish Red.',
    catch: 'The desert burns anyone without water skins, and Dornish courts are fond of poison.' },
  { id: 'night', n: 10, title: 'The Long Night', at: 'eastwatch', final: true,
    giver: 'Lord Commander of the Night\'s Watch',
    text: 'Winter is coming. Supply the Night\'s Watch before it arrives: dragonglass to fight what comes, furs against the cold and grain to last the winter.',
    req: { goals: ['frey', 'tourney'] }, deliver: { dragonglass: 200, furs: 100, grain: 150 },
    reward: 'The realm is ready for winter. Your final fortune counts one and a half times.',
    catch: 'It must be done before winter comes on day 120.' },
];

// Rank titles by net worth (bronze).
export const RANKS = [
  { min: -Infinity, title: 'Debtor to the Iron Bank' },
  { min: 0,         title: 'Beggar of Flea Bottom' },
  { min: g(100),    title: 'Hedge Knight' },
  { min: g(1000),   title: 'Wandering Merchant' },
  { min: g(5000),   title: 'Magister of Pentos' },
  { min: g(25000),  title: 'Master of Coin' },
  { min: g(100000), title: 'Favoured of the Iron Bank' },
  { min: g(500000), title: 'Richer than the Lannisters' },
];

// Rough outline of the continent (grid coords), clockwise from the north-west.
export const COAST = [
  [16,0],[30,2],[46,0],[62,2],[80,0],[84,8],[78,20],[70,28],[72,40],[79,48],[74,58],[70,66],[72,74],
  [66,80],[64,84],[69,88],[62,92],[58,100],[64,104],[74,103],[86,107],[89,112],[80,115],[85,120],
  [87,128],[84,136],[80,142],[71,144],[67,147],[74,147],[79,151],[73,155],[71,158],[69,161],[77,162],
  [83,166],[77,169],[81,174],[87,180],[84,186],[87,194],[83,200],[72,205],[61,206],[58,210],[70,212],
  [85,211],[94,206],[97,210],[99,220],[95,227],[80,233],[60,235],[42,231],[30,224],[24,214],[19,206],
  [17,196],[15,186],[13,176],[16,164],[18,154],[16,146],[13,136],[18,126],[20,116],[28,112],[30,106],
  [24,98],[20,92],[22,84],[16,74],[10,62],[14,52],[20,48],[22,40],[14,30],[10,18],[12,6],
];

export const ISLANDS = [
  { c: [84, 154], r: 3.2 },   // Dragonstone
  { c: [78, 158], r: 1.8 },   // Driftmark
  { c: [90, 180], r: 3 },     // Tarth
  { c: [7, 118],  r: 3 },     // Pyke
  { c: [12, 124], r: 2.4 },   // Great Wyk / Lordsport
  { c: [5, 126],  r: 1.8 },
  { c: [20, 218], r: 3 },     // The Arbor
  { c: [88, 44],  r: 4.5 },   // Skagos
  { c: [92, 100], r: 2 },     // Three Sisters
];

export const LAKES = [
  { c: [49, 140], r: 4.2 },   // God's Eye
];
