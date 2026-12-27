// ─────────────────────────────────────────────────────────────
//  LIFE OF A LANNISTER — world data
//  Everything content-related lives here so the world can grow
//  by editing data only: add a location, flip a region to
//  `unlocked: true`, add goods or events.
// ─────────────────────────────────────────────────────────────

export const CONFIG = {
  days: 30,
  startCash: 2000,
  startDebt: 5500,
  startCapacity: 100,
  startHealth: 100,
  debtInterest: 0.10,   // per day, the Iron Bank is patient but not kind
  vaultInterest: 0.05,  // per day
  maxDebt: 30000,
  maxSellswords: 4,
  homeLocation: 'kings-landing',
};

// Price ranges are per unit, in gold dragons.
// `cheap` / `dear` lines are flavour for market events.
export const GOODS = [
  {
    id: 'valyrian', name: 'Valyrian Steel', short: 'Valyrian', icon: '⚔',
    min: 15000, max: 29000, color: '#9aa3b5',
    dear: ['A great lord seeks a Valyrian blade for his heir. Prices soar!'],
    cheap: ['A ruined house sells its ancestral swords for bread. Valyrian steel is cheap!'],
  },
  {
    id: 'shade', name: 'Shade of the Evening', short: 'Shade', icon: '⚗',
    min: 5500, max: 13000, color: '#4b3f8f',
    dear: ['Warlocks from Qarth buy every drop of Shade of the Evening!'],
    cheap: ['A Qartheen galley dumps its cargo of Shade of the Evening!'],
  },
  {
    id: 'wildfire', name: 'Wildfire', short: 'Wildfire', icon: '🜂',
    min: 1500, max: 4400, color: '#3fbf4a',
    dear: ['The Hand orders the city walls defended. Wildfire prices explode!'],
    cheap: ['The Alchemists find a forgotten cache of wildfire beneath the city!'],
  },
  {
    id: 'dragonglass', name: 'Dragonglass', short: 'Dragonglass', icon: '◆',
    min: 500, max: 1400, color: '#1c1c22',
    dear: ['Rumours of White Walkers beyond the Wall! Everyone wants dragonglass!'],
    cheap: ['Miners strike a fresh vein of dragonglass. The market is flooded!'],
  },
  {
    id: 'dornish', name: 'Dornish Red', short: 'Dornish Red', icon: '🍷',
    min: 300, max: 900, color: '#7a1f2b',
    dear: ['The King throws a feast! Dornish Red is in high demand!'],
    cheap: ['A Dornish wine galley unloads at the docks. Barrels go for a song!'],
  },
  {
    id: 'lace', name: 'Myrish Lace', short: 'Myrish Lace', icon: '❋',
    min: 150, max: 450, color: '#d9cfb8',
    dear: ['A royal wedding is announced! Every lady wants Myrish lace!'],
    cheap: ['A Myrish trader goes bankrupt and sells his lace by the bolt!'],
  },
  {
    id: 'poppy', name: 'Milk of the Poppy', short: 'Poppy', icon: '⚱',
    min: 90, max: 250, color: '#e6dcc8',
    dear: ['Plague in the streets! Maesters pay any price for milk of the poppy!'],
    cheap: ['A Citadel shipment of milk of the poppy fell off a wagon!'],
  },
  {
    id: 'sourleaf', name: 'Sourleaf', short: 'Sourleaf', icon: '🍃',
    min: 10, max: 60, color: '#6d8a3a',
    dear: ['Ironborn sailors are in port and want sourleaf. Prices climb!'],
    cheap: ['Ironborn raiders dump a whole hold of sourleaf at the quay!'],
  },
];

// The map is a voxel grid: x = west→east, y = north→south.
// Coordinates below are grid cells (map is MAP.w × MAP.h).
export const MAP = { w: 100, h: 240 };

// Regions. Only `unlocked` regions are playable. The rest of the
// realm is shrouded in fog — future expansions unlock them.
export const REGIONS = [
  { id: 'crownlands', name: 'The Crownlands', unlocked: true,  label: [62, 148] },
  { id: 'beyond',     name: 'Beyond the Wall', unlocked: false, label: [48, 14] },
  { id: 'north',      name: 'The North',      unlocked: false, label: [44, 62] },
  { id: 'iron',       name: 'The Iron Islands', unlocked: false, label: [9, 118] },
  { id: 'riverlands', name: 'The Riverlands', unlocked: false, label: [38, 122] },
  { id: 'vale',       name: 'The Vale',       unlocked: false, label: [76, 122] },
  { id: 'westerlands',name: 'The Westerlands',unlocked: false, label: [22, 140] },
  { id: 'reach',      name: 'The Reach',      unlocked: false, label: [36, 184] },
  { id: 'stormlands', name: 'The Stormlands', unlocked: false, label: [76, 186] },
  { id: 'dorne',      name: 'Dorne',          unlocked: false, label: [66, 222] },
];

// Playable locations. `bias` nudges a good's price at that location
// (0.8 = 20% cheaper, 1.2 = 20% dearer). `castle` drives the voxel model.
export const LOCATIONS = [
  {
    id: 'kings-landing', name: "King's Landing", region: 'crownlands', pos: [67, 160],
    blurb: 'The capital. Home to the Iron Throne, the Iron Bank\'s counting house, and the finest cutpurses of Flea Bottom.',
    bank: true, police: 'Gold Cloaks', robbers: 'Cutpurses from Flea Bottom',
    bias: { lace: 1.15, dornish: 1.1, wildfire: 0.9 },
    castle: { style: 'capital', stone: '#c9b48a', roof: '#9a5b36' },
  },
  {
    id: 'dragonstone', name: 'Dragonstone', region: 'crownlands', pos: [84, 154],
    blurb: 'A brooding island fortress of black stone, carved by dragonfire. Dragonglass lies thick beneath it.',
    police: 'Dragonstone guards', robbers: 'Smugglers from the Gullet',
    bias: { dragonglass: 0.75, shade: 1.1 },
    castle: { style: 'basalt', stone: '#3b3a3f', roof: '#5a2222' },
  },
  {
    id: 'duskendale', name: 'Duskendale', region: 'crownlands', pos: [73, 149],
    blurb: 'A busy port on Crackclaw Point. Myrish and Lysene traders drop anchor here.',
    police: 'Harbour watchmen', robbers: 'Wharf rats',
    bias: { lace: 0.85, sourleaf: 0.85 },
    castle: { style: 'port', stone: '#b7a98d', roof: '#4c5563' },
  },
  {
    id: 'rosby', name: 'Rosby', region: 'crownlands', pos: [62, 153],
    blurb: 'A sleepy market town on the road north. The maesters here keep a well-stocked larder of poppy.',
    police: 'Rosby men-at-arms', robbers: 'Outlaws on the Rosby road',
    bias: { poppy: 0.8 },
    castle: { style: 'keep', stone: '#a89a7e', roof: '#6b4a2b' },
  },
  {
    id: 'stokeworth', name: 'Stokeworth', region: 'crownlands', pos: [58, 162],
    blurb: 'Rich farmland and an even richer cellar. Lady Stokeworth\'s feasts drink the realm dry.',
    police: 'Stokeworth guards', robbers: 'Hedge knights fallen on hard times',
    bias: { dornish: 0.85, sourleaf: 1.1 },
    castle: { style: 'manor', stone: '#bfae88', roof: '#7a5232' },
  },
  {
    id: 'harrenhal', name: 'Harrenhal', region: 'crownlands', pos: [50, 136],
    blurb: 'The cursed ruin on the God\'s Eye. Five melted towers, and no one asks where your goods came from.',
    police: 'Brave Companions', robbers: 'The Brotherhood without Banners',
    bias: { valyrian: 0.85, wildfire: 1.2 },
    castle: { style: 'ruin', stone: '#55524c', roof: '#2a2a2a' },
  },
];

// Locked-region teaser landmarks (shown in the fog, not playable yet).
export const FUTURE_SITES = [
  { name: 'Winterfell',      pos: [42, 66] },
  { name: 'Castle Black',    pos: [46, 30] },
  { name: 'White Harbor',    pos: [62, 86] },
  { name: 'The Eyrie',       pos: [74, 122] },
  { name: 'Riverrun',        pos: [36, 132] },
  { name: 'Casterly Rock',   pos: [19, 146] },
  { name: 'Pyke',            pos: [9, 120] },
  { name: 'Highgarden',      pos: [34, 182] },
  { name: 'Oldtown',         pos: [24, 202] },
  { name: "Storm's End",     pos: [83, 184] },
  { name: 'Sunspear',        pos: [93, 222] },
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
  { c: [7, 118],  r: 3 },     // Pyke & co.
  { c: [12, 124], r: 2.2 },
  { c: [5, 126],  r: 1.8 },
  { c: [20, 218], r: 3 },     // The Arbor
  { c: [88, 44],  r: 4.5 },   // Skagos
  { c: [92, 100], r: 2 },     // Three Sisters
];

export const LAKES = [
  { c: [49, 140], r: 4.2 },   // God's Eye
];

// Rank titles by final net worth.
export const RANKS = [
  { min: -Infinity, title: 'Debtor to the Iron Bank' },
  { min: 0,         title: 'Beggar of Flea Bottom' },
  { min: 5000,      title: 'Hedge Knight' },
  { min: 25000,     title: 'Wandering Merchant' },
  { min: 100000,    title: 'Magister of Pentos' },
  { min: 500000,    title: 'Master of Coin' },
  { min: 1000000,   title: 'Favoured of the Iron Bank' },
  { min: 5000000,   title: 'Richer than the Lannisters' },
];
