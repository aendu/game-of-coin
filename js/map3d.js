// ─────────────────────────────────────────────────────────────
//  Voxel map table, after a model-maker's mechanical map: a
//  sepia voxel continent on a dark sea, castles and tiny towns
//  that rise from stone plinths, and an astrolabe sun overhead.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { MAP, COAST, ISLANDS, LAKES, REGIONS, LOCATIONS, FUTURE_SITES } from './data.js';

const W = MAP.w, H = MAP.h;
const TAU = Math.PI * 2;
const coarse = matchMedia('(pointer: coarse)').matches;

// ── tiny deterministic noise ─────────────────────────────────
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const s = t => t * t * (3 - 2 * t);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  const u = s(xf), v = s(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  return 0.5 * vnoise(x, y) + 0.3 * vnoise(x * 2.1, y * 2.1) + 0.2 * vnoise(x * 4.3, y * 4.3);
}
function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

const RANGES = [
  { a: [68, 112], b: [80, 134], r: 7, h: 7 },   // Mountains of the Moon
  { a: [34, 206], b: [80, 207], r: 4.5, h: 6 }, // Red Mountains
  { a: [20, 126], b: [26, 152], r: 6, h: 3.5 }, // Westerlands hills
  { a: [14, 6], b: [40, 20], r: 7, h: 6 },      // Frostfangs
  { a: [74, 176], b: [80, 196], r: 4, h: 3 },   // Stormlands hills
  { a: [26, 60], b: [34, 90], r: 5, h: 3 },     // Northern hills
];

const REGION_SEEDS = {
  iron: [9, 120], riverlands: [38, 124], vale: [77, 122], westerlands: [20, 142],
  reach: [36, 185], stormlands: [78, 186], dorne: [66, 222],
};
export function regionAt(x, y) {
  if (y < 28) return 'beyond';
  if (y < 101) return 'north';
  const ex = (x - 64) / 22, ey = (y - 150) / 20;
  if (y >= 128 && ex * ex + ey * ey <= 1) return 'crownlands';
  let best = null, bd = Infinity;
  for (const [id, [sx, sy]] of Object.entries(REGION_SEEDS)) {
    const d = Math.hypot(x - sx, (y - sy) * 0.9);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

const VOX = 0.25;         // terrain voxel size (world units = map units)
const BASE = -0.4;        // bottom of the land voxels
const WATER_Y = 0.15;     // sea level
const TOWN_FLAT = 4.2;    // radius levelled around a town

// Per-site footprint: the capital stands on a bigger, square plinth.
const SITES = {
  capital: { land: 4.6, plinth: 4.55, seg: 4, ring: 4.85, houses: [4.7, 5.1, 14], top: 0.49 },
  default: { land: 2.4, plinth: 2.5, seg: 8, ring: 2.7, houses: [2.55, 4.05, 40], top: 0.49 },
};
const siteOf = loc => SITES[loc.castle.style] || SITES.default;

// Growable typed buffers for the terrain mesher.
class MeshBuilder {
  constructor() { this.n = 0; this.cap = 0; this.grow(65536); }
  grow(cap) {
    const nu = (a, size) => { const b = new Float32Array(cap * 4 * size); if (a) b.set(a); return b; };
    this.pos = nu(this.pos, 3); this.nor = nu(this.nor, 3); this.col = nu(this.col, 3); this.uv = nu(this.uv, 2);
    this.cap = cap;
  }
  // a, d are the bottom corners (colour `bot`), b, c the top (colour `top`).
  // axis says which world axes feed the UVs, so the texture tiles once per voxel.
  quad(a, b, c, d, n, top, bot, axis) {
    if (this.n >= this.cap) this.grow(this.cap * 2);
    const v = this.n * 4, pts = [a, b, c, d], cols = [bot, top, top, bot];
    for (let t = 0; t < 4; t++) {
      const p = pts[t], o3 = (v + t) * 3, o2 = (v + t) * 2;
      this.pos[o3] = p[0]; this.pos[o3 + 1] = p[1]; this.pos[o3 + 2] = p[2];
      this.nor[o3] = n[0]; this.nor[o3 + 1] = n[1]; this.nor[o3 + 2] = n[2];
      this.col[o3] = cols[t].r; this.col[o3 + 1] = cols[t].g; this.col[o3 + 2] = cols[t].b;
      const U = axis === 'zy' ? p[2] : p[0], V = axis === 'xz' ? p[2] : p[1] - BASE;
      this.uv[o2] = U / VOX; this.uv[o2 + 1] = V / VOX;
    }
    this.n++;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 12), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 12), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 12), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 8), 2));
    const idx = new Uint32Array(n * 6);
    for (let q = 0; q < n; q++) {
      const b = q * 4, o = q * 6;
      idx[o] = b; idx[o + 1] = b + 1; idx[o + 2] = b + 2; idx[o + 3] = b; idx[o + 4] = b + 2; idx[o + 5] = b + 3;
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// Shader tweak: each voxel gets its own slight shade, even inside a merged quad.
function voxelJitter(mat, size) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uVox = { value: size };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVoxP;\nvarying vec3 vVoxN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVoxP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvVoxN = objectNormal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVoxP;\nvarying vec3 vVoxN;\nuniform float uVox;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 cellId = floor((vVoxP - vVoxN * uVox * 0.5 - vec3(0.0, ${BASE.toFixed(2)}, 0.0)) / uVox);
        float jit = fract(sin(dot(cellId, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        diffuseColor.rgb *= 0.91 + 0.18 * jit;`);
  };
}

function voxelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32);
  g.strokeStyle = 'rgba(0,0,0,0.24)'; g.lineWidth = 2; g.strokeRect(1, 1, 30, 30);
  g.strokeStyle = 'rgba(255,255,255,0.32)'; g.lineWidth = 1; g.strokeRect(3.5, 3.5, 25, 25);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function seaTexture() {
  // Faint wind streaks on a dark slate sea.
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const x = hash(i, 1) * 256, y = hash(i, 2) * 256, w = 20 + hash(i, 3) * 70;
    g.fillStyle = hash(i, 4) > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
    g.fillRect(x, y, w, 1.5);
    g.fillRect(x - 256, y, w, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 14);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeEnvironment(renderer) {
  // A warm candle-lit hall for the bronze to reflect.
  const env = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const cols = [];
  const top = new THREE.Color('#ffdcaa'), bot = new THREE.Color('#1a120a');
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const y = geo.attributes.position.getY(i) / 50;
    cols.push(...bot.clone().lerp(top, Math.pow((y + 1) / 2, 1.6)).toArray());
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 20), new THREE.MeshBasicMaterial({ color: '#fff0d6' }));
  lamp.position.set(10, 40, 10); env.add(lamp);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.04).texture;
  pm.dispose();
  return tex;
}

// Sepia map-table palette: tan, umber, slate and bronze.
const TERRAIN = {
  grass:  ['#a99572', '#9d977f', '#c2a374'],   // south / north / dorne
  forest: ['#7a6e4b', '#66654f', '#8a7650'],
  beach:  ['#cdb994', '#c3b9a0', '#d6bf92'],
  hill:   ['#8e7957', '#857c69', '#a58560'],
  stone: '#75695b', snow: '#e2dccc', ice: '#d3dcdf',
};
const LOCKED_TINT = new THREE.Color('#4a4843');

// ── the map ──────────────────────────────────────────────────
export class WorldMap {
  constructor(canvas, labelLayer, handlers = {}) {
    this.canvas = canvas;
    this.labelLayer = labelLayer;
    this.handlers = handlers;
    this.dof = handlers.dof || null;
    this.insets = { top: 0, bottom: 0, right: 0 };
    this.anims = [];
    this.castles = {};
    this.labels = [];
    this.current = null;
    this.timer = new THREE.Timer();

    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 2 : 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color('#1b1611');
    scene.fog = new THREE.Fog('#1b1611', 110, 300);
    scene.environment = makeEnvironment(renderer);
    scene.environmentIntensity = 0.5;

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 600);
    this.view = { target: new THREE.Vector3(10, 0, 30), dist: 70, pitch: 0.98 };
    this.fly = null;

    this.brass = new THREE.MeshStandardMaterial({ color: '#b98a3e', metalness: 0.9, roughness: 0.32 });
    this.darkBrass = new THREE.MeshStandardMaterial({ color: '#6e4f22', metalness: 0.85, roughness: 0.45 });
    this.copper = new THREE.MeshStandardMaterial({ color: '#a4583a', metalness: 0.85, roughness: 0.4 });
    this.bronze = new THREE.MeshStandardMaterial({ color: '#7d5a33', metalness: 0.75, roughness: 0.42 });

    this.buildLights();
    this.buildTerrain();
    this.buildFrame();
    this.buildCastles();
    this.buildFog();
    this.unlocked = REGIONS.filter(r => r.unlocked).map(r => r.id);
    this.meshedFor = true;
    this.buildAstrolabe();
    this.buildToken();
    this.buildLabels();
    this.bindInput();

    this.resize();
    addEventListener('resize', () => this.resize());
    renderer.setAnimationLoop(() => this.tick());
  }

  // map coords (x east, y south) → world (x, z)
  w(x, y) { return new THREE.Vector3(x - W / 2, 0, y - H / 2); }
  cell(x, y) {
    const i = Math.max(0, Math.min(this.GW - 1, Math.floor(x / VOX)));
    const j = Math.max(0, Math.min(this.GH - 1, Math.floor(y / VOX)));
    return j * this.GW + i;
  }
  layerAt(x, y) { return this.layers[this.cell(x, y)]; }
  isLand(x, y) { return this.layerAt(x, y) > 0; }
  isOpen(x, y) { return this.openCell[this.cell(x, y)] === 1; }
  heightAt(x, y) { const L = this.layerAt(x, y); return L ? BASE + L * VOX : WATER_Y; }

  buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#a9b0b8', '#2a1d12', 0.6));
    const sun = this.sun = new THREE.DirectionalLight('#ffd29a', 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -55; c.right = c.top = 55; c.near = 1; c.far = 220;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    s.add(sun, sun.target);
  }

  buildTerrain() {
    const S = VOX, GW = this.GW = Math.round(W / S), GH = this.GH = Math.round(H / S), N = GW * GH;
    const minL = Math.round((0.6 - BASE) / S);           // lowest land top sits at y = 0.6
    const land = new Uint8Array(N);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const cx = (i + 0.5) * S, cy = (j + 0.5) * S;
      let l = inPoly(cx, cy, COAST);
      for (const is of ISLANDS) if (Math.hypot(cx - is.c[0], cy - is.c[1]) <= is.r) l = true;
      for (const lk of LAKES) if (Math.hypot(cx - lk.c[0], cy - lk.c[1]) <= lk.r) l = false;
      for (const loc of LOCATIONS) if (Math.hypot(cx - loc.pos[0], cy - loc.pos[1]) <= siteOf(loc).land) l = true;
      land[j * GW + i] = l ? 1 : 0;
    }
    // distance to the sea, in cells (BFS)
    const dist = new Int16Array(N).fill(-1), q = new Int32Array(N);
    let qn = 0;
    for (let k = 0; k < N; k++) if (!land[k]) { dist[k] = 0; q[qn++] = k; }
    for (let qi = 0; qi < qn; qi++) {
      const k = q[qi], i = k % GW, j = (k / GW) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
        const n = nj * GW + ni;
        if (dist[n] < 0) { dist[n] = dist[k] + 1; q[qn++] = n; }
      }
    }

    const layers = this.layers = new Uint8Array(N);
    const kind = new Uint8Array(N);   // 0 grass 1 forest 2 beach 3 hill 4 stone 5 snow 6 the Wall
    const regionIdx = this.regionIdx = new Uint8Array(N);
    this.kind = kind;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = j * GW + i;
      if (!land[k]) continue;
      const x = (i + 0.5) * S, y = (j + 0.5) * S, dm = dist[k] * S;
      let h = 0.7 + Math.min(1.4, dm * 0.22) + fbm(x * 0.09, y * 0.09) * 1.6;
      let mount = 0;
      for (const r of RANGES) {
        const d = segDist(x, y, r.a, r.b);
        if (d < r.r) mount += r.h * Math.pow(1 - d / r.r, 1.4) * (0.55 + 0.6 * vnoise(x * 0.4, y * 0.4));
      }
      h += mount;
      let kd = 0;
      if (dm <= 1) kd = 2;
      else if (mount > 4) kd = h > 8 ? 5 : 4;
      else if (mount > 1.5 || h >= 3.6) kd = 3;
      else if (fbm(x * 0.17 + 40, y * 0.17) > 0.6) kd = 1;
      if (y >= 27 && y < 29) { h = 8.5; kd = 6; }      // the Wall
      if (y < 27 && kd !== 6 && h > 2.2) kd = 5;
      let L = Math.max(minL, Math.round((h - BASE) / S));
      if (kd === 1 && hash(i, j) > 0.55) L += 1 + (hash(j, i) > 0.7 ? 1 : 0);   // little tree tops
      layers[k] = Math.min(255, L);
      kind[k] = kd;
      regionIdx[k] = REGIONS.findIndex(r => r.id === regionAt(x, y));
    }
    // level the ground under each town
    for (const loc of LOCATIONS) {
      const [px, py] = loc.pos, R = Math.max(TOWN_FLAT, siteOf(loc).land + 0.8);
      const base = Math.min(Math.round((1.6 - BASE) / S), Math.max(minL, this.layerAt(px, py)));
      for (let j = Math.floor((py - R) / S); j <= (py + R) / S; j++)
        for (let i = Math.floor((px - R) / S); i <= (px + R) / S; i++) {
          const k = j * GW + i;
          if (!layers[k] || kind[k] === 6 || Math.hypot((i + 0.5) * S - px, (j + 0.5) * S - py) > R) continue;
          layers[k] = base;
          if (kind[k] === 1 || kind[k] === 2) kind[k] = 0;
        }
    }

    this.meshTerrain(REGIONS.filter(r => r.unlocked).map(r => r.id));

    // The sea: dark slate, a little sheen.
    const water = this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 40, H + 40),
      new THREE.MeshStandardMaterial({ color: '#3a4853', map: seaTexture(), roughness: 0.26, metalness: 0.35, envMapIntensity: 0.7 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = WATER_Y;
    water.receiveShadow = true;
    this.scene.add(water);
  }

  // Colour and mesh the terrain; open regions in full colour, the rest in mist.
  meshTerrain(unlocked) {
    // ── greedy mesher ──────────────────────────────────────
    // Neighbouring faces that look alike merge into one quad. UVs are in
    // world units (one texture tile per voxel), and the shader adds a
    // per-voxel colour jitter, so it still reads as individual blocks.
    const S = VOX, GW = this.GW, GH = this.GH, N = GW * GH, layers = this.layers, kind = this.kind;
    const open = this.openCell = new Uint8Array(N);
    const openIdx = new Set(unlocked.map(id => REGIONS.findIndex(r => r.id === id)));
    for (let k = 0; k < N; k++) open[k] = openIdx.has(this.regionIdx[k]) ? 1 : 0;
    const band = j => (j * S < 101 ? 1 : j * S > 204 ? 2 : 0);
    const keyOf = k => (layers[k] ? ((layers[k] << 6) | (kind[k] << 3) | (open[k] << 2) | band((k / GW) | 0)) + 1 : 0);
    const colorOf = (k, out) => {
      const kd = kind[k], b = band((k / GW) | 0);
      out.set([TERRAIN.grass[b], TERRAIN.forest[b], TERRAIN.beach[b], TERRAIN.hill[b], TERRAIN.stone, TERRAIN.snow, TERRAIN.ice][kd]);
      out.multiplyScalar(0.72 + Math.min(0.24, layers[k] * S * 0.022));
      if (!open[k]) out.lerp(LOCKED_TINT, 0.7).multiplyScalar(0.62);
      return out;
    };
    const B = new MeshBuilder();
    const c = new THREE.Color(), side = new THREE.Color(), foot = new THREE.Color();
    const keys = new Int32Array(N);
    for (let k = 0; k < N; k++) keys[k] = keyOf(k);

    // tops: 2D greedy rectangles
    const done = new Uint8Array(N);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = j * GW + i, key = keys[k];
      if (!key || done[k]) continue;
      let w = 1;
      while (i + w < GW && keys[k + w] === key && !done[k + w]) w++;
      let h = 1;
      grow: while (j + h < GH) {
        for (let t = 0; t < w; t++) { const kk = (j + h) * GW + i + t; if (keys[kk] !== key || done[kk]) break grow; }
        h++;
      }
      for (let a = 0; a < h; a++) done.fill(1, (j + a) * GW + i, (j + a) * GW + i + w);
      const x0 = i * S - W / 2, x1 = x0 + w * S, z0 = j * S - H / 2, z1 = z0 + h * S, yt = BASE + layers[k] * S;
      colorOf(k, c);
      B.quad([x0, yt, z0], [x0, yt, z1], [x1, yt, z1], [x1, yt, z0], [0, 1, 0], c, c, 'xz');
    }

    // sides: runs along each edge where the neighbour is lower
    const Lat = (i, j) => (i < 0 || j < 0 || i >= GW || j >= GH ? 0 : layers[j * GW + i]);
    const sideRun = (k, nL) => keys[k] * 4096 + nL;
    const emitSide = (k, nL, pts, n, axis) => {
      const L = layers[k], span = L - nL;
      colorOf(k, c);
      side.copy(c).multiplyScalar(kind[k] === 6 ? 0.9 : 0.74);
      foot.copy(side).multiplyScalar(span * S > 1.5 ? 0.5 : 0.78);
      const yt = BASE + L * S, yb = BASE + nL * S;
      B.quad(...pts(yb, yt), n, side, foot, axis);
    };
    // ±z faces: scan rows
    for (const dz of [1, -1]) for (let j = 0; j < GH; j++) {
      let i = 0;
      while (i < GW) {
        const k = j * GW + i, L = layers[k], nL = Lat(i, j + dz);
        if (!L || nL >= L) { i++; continue; }
        const run = sideRun(k, nL);
        let w = 1;
        while (i + w < GW && layers[k + w] && sideRun(k + w, Lat(i + w, j + dz)) === run) w++;
        const x0 = i * S - W / 2, x1 = x0 + w * S, z = (dz > 0 ? (j + 1) : j) * S - H / 2;
        if (dz > 0) emitSide(k, nL, (yb, yt) => [[x1, yb, z], [x1, yt, z], [x0, yt, z], [x0, yb, z]], [0, 0, 1], 'xy');
        else emitSide(k, nL, (yb, yt) => [[x0, yb, z], [x0, yt, z], [x1, yt, z], [x1, yb, z]], [0, 0, -1], 'xy');
        i += w;
      }
    }
    // ±x faces: scan columns
    for (const dx of [1, -1]) for (let i = 0; i < GW; i++) {
      let j = 0;
      while (j < GH) {
        const k = j * GW + i, L = layers[k], nL = Lat(i + dx, j);
        if (!L || nL >= L) { j++; continue; }
        const run = sideRun(k, nL);
        let h = 1;
        while (j + h < GH && layers[k + h * GW] && sideRun(k + h * GW, Lat(i + dx, j + h)) === run) h++;
        const z0 = j * S - H / 2, z1 = z0 + h * S, x = (dx > 0 ? (i + 1) : i) * S - W / 2;
        if (dx > 0) emitSide(k, nL, (yb, yt) => [[x, yb, z0], [x, yt, z0], [x, yt, z1], [x, yb, z1]], [1, 0, 0], 'zy');
        else emitSide(k, nL, (yb, yt) => [[x, yb, z1], [x, yt, z1], [x, yt, z0], [x, yb, z0]], [-1, 0, 0], 'zy');
        j += h;
      }
    }

    const geo = B.geometry();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: voxelTexture(), roughness: 0.9, metalness: 0, envMapIntensity: 0.45 });
    voxelJitter(mat, S);
    if (this.terrain) { this.scene.remove(this.terrain); this.terrain.geometry.dispose(); this.terrain.material.dispose(); this.terrain.material.map?.dispose(); }
    const mesh = this.terrain = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = !coarse;
    this.scene.add(mesh);
    this.stats = { quads: B.n, cells: N };

  }

  buildFrame() {
    // The map table: dark wood with a bronze rim.
    const fw = W + 40, fh = H + 40;
    const wood = new THREE.MeshStandardMaterial({ color: '#2b1e14', roughness: 0.8, metalness: 0.05 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(fw + 6, 3, fh + 6), wood);
    plinth.position.y = -1.4;
    this.scene.add(plinth);
    for (const [w, d, x, z] of [[fw + 4, 1.6, 0, -(fh / 2 + 0.8)], [fw + 4, 1.6, 0, fh / 2 + 0.8], [1.6, fh + 4, -(fw / 2 + 0.8), 0], [1.6, fh + 4, fw / 2 + 0.8, 0]]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(w, 1, d), this.bronze);
      r.position.set(x, 0.2, z);
      r.receiveShadow = true;
      this.scene.add(r);
    }
  }

  buildCastles() {
    const u = 0.18;
    const box = new THREE.BoxGeometry(1, 1, 1);
    const stoneMat = new THREE.MeshStandardMaterial({ map: voxelTexture(), roughness: 0.78, envMapIntensity: 0.6 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#ffb456', toneMapped: false });
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#6f604c', roughness: 0.85, flatShading: true, map: voxelTexture() });
    const m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();

    for (const loc of LOCATIONS) {
      const vox = buildCastleVoxels(loc.castle);
      const solid = vox.filter(v => v[3] !== GLOW), glow = vox.filter(v => v[3] === GLOW);
      const mesh = new THREE.InstancedMesh(box, stoneMat, solid.length);
      solid.forEach(([x, y, z, color], n) => {
        m.makeScale(u, u, u).setPosition(x * u, y * u + u / 2, z * u);
        mesh.setMatrixAt(n, m);
        mesh.setColorAt(n, c.set(color).multiplyScalar(0.88 + hash(x * 31 + n, y * 17 + z) * 0.24));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.locId = loc.id;
      const lights = new THREE.InstancedMesh(box, glowMat, Math.max(1, glow.length));
      glow.forEach(([x, y, z], n) => { m.makeScale(u * 1.02, u * 1.02, u * 1.02).setPosition(x * u, y * u + u / 2, z * u); lights.setMatrixAt(n, m); });
      lights.count = glow.length;

      // the town: tiny cube houses around the castle, like a model village
      const [px, py] = loc.pos;
      const ground = this.heightAt(px, py);
      const houses = [];
      const site = siteOf(loc), [r0, r1, want] = site.houses;
      for (let k = 0; k < want * 4 && houses.length < want; k++) {
        const a = hash(k, px * 7) * TAU, r = r0 + hash(py * 3, k) * (r1 - r0);
        const hx = Math.cos(a) * r, hz = Math.sin(a) * r;
        if (!this.isLand(px + hx, py + hz)) continue;
        const w = 0.18 + hash(k, 3) * 0.2, d = 0.18 + hash(k, 5) * 0.2, h = 0.14 + hash(k, 9) * 0.26;
        if (houses.some(o => Math.abs(o.x - hx) < (o.w + w) / 2 + 0.06 && Math.abs(o.z - hz) < (o.d + d) / 2 + 0.06)) continue;
        houses.push({ x: hx, z: hz, w, d, h, k, y: this.heightAt(px + hx, py + hz) - ground });
      }
      const town = new THREE.InstancedMesh(box, stoneMat, Math.max(1, houses.length * 2));
      let hn = 0;
      for (const o of houses) {
        town.setMatrixAt(hn, m.compose(p.set(o.x, o.y + o.h / 2, o.z), q, sc.set(o.w, o.h, o.d)));
        town.setColorAt(hn++, c.set(HOUSE[o.k % HOUSE.length]).multiplyScalar(0.9 + hash(o.k, 1) * 0.2));
        town.setMatrixAt(hn, m.compose(p.set(o.x, o.y + o.h + 0.03, o.z), q, sc.set(o.w * 1.1, 0.06, o.d * 1.1)));
        town.setColorAt(hn++, c.set(ROOFS[o.k % ROOFS.length]));
      }
      town.count = hn;
      town.castShadow = town.receiveShadow = true;

      // stepped stone plinth the castle stands on
      const group = new THREE.Group();
      group.position.copy(this.w(px, py)).setY(ground);
      const R = site.plinth, seg = site.seg;
      const t1 = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.15, R, 0.26, seg), plinthMat);
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.12, R - 0.12, 0.05, seg), this.bronze);
      const t2 = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.38, R - 0.28, 0.2, seg), plinthMat);
      t1.position.y = 0.13; trim.position.y = 0.27; t2.position.y = 0.39;
      for (const t of [t1, t2, trim]) { t.rotation.y = Math.PI / seg; t.castShadow = t.receiveShadow = true; t.userData.locId = loc.id; }
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(site.ring, 0.07, 6, 64),
        new THREE.MeshStandardMaterial({ color: '#ffcf6b', emissive: '#ffb030', emissiveIntensity: 1.4, metalness: 0.5, roughness: 0.3 })
      );
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; ring.visible = false;
      const tower = new THREE.Group();
      tower.position.y = 0.49;
      tower.add(mesh, lights);
      const townGroup = new THREE.Group();
      townGroup.add(town);
      group.add(t1, trim, t2, ring, tower, townGroup);
      this.scene.add(group);
      const top = Math.max(...vox.map(v => v[1])) * u + u;
      this.castles[loc.id] = { group, ring, tower, town: townGroup, mesh, picks: [mesh, t1, t2], top: ground + 0.49 + top + 0.4 };
    }
  }

  buildFog() {
    // Drifting voxel clouds over the uncharted realm.
    if (this.fog) { this.scene.remove(this.fog.mesh); this.fog.mesh.geometry.dispose(); }
    const cells = [];
    for (let y = 2; y < H - 2; y += 3) for (let x = 2; x < W - 2; x += 3) {
      if (!this.isLand(x, y) || this.isOpen(x, y) || hash(x, y + 99) < 0.84) continue;
      // keep a clear margin next to open land
      if ([[-5, 0], [5, 0], [0, -5], [0, 5]].some(([dx, dy]) => this.isLand(x + dx, y + dy) && this.isOpen(x + dx, y + dy))) continue;
      cells.push([x, y]);
    }
    const puffs = [];
    for (const [cx, cy] of cells) {
      const n = 3 + Math.floor(hash(cx, cy) * 6);
      for (let k = 0; k < n; k++) {
        puffs.push({
          x: cx + (hash(cx + k, cy) - 0.5) * 6, y: cy + (hash(cx, cy + k) - 0.5) * 4,
          h: 8 + hash(cx * k, cy) * 2.5, s: 1.2 + hash(k, cx + cy) * 1.6, ph: hash(cx, k) * TAU,
        });
      }
    }
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#cfc6b4', transparent: true, opacity: 0.45, roughness: 1, depthWrite: false }),
      puffs.length
    );
    mesh.frustumCulled = false;
    this.fog = { mesh, puffs };
    this.updateFog(0);
    this.scene.add(mesh);
  }
  updateFog(t) {
    const { mesh, puffs } = this.fog, m = new THREE.Matrix4(), s = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3();
    puffs.forEach((f, i) => {
      p.set(f.x - W / 2 + Math.sin(t * 0.07 + f.ph) * 2.5, f.h + Math.sin(t * 0.4 + f.ph) * 0.3, f.y - H / 2);
      s.set(f.s * 1.6, f.s * 0.7, f.s);
      mesh.setMatrixAt(i, m.compose(p, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  buildAstrolabe() {
    const g = this.astrolabe = new THREE.Group();
    const sunMat = new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff8a1e', emissiveIntensity: 2.2 });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), sunMat);
    core.material.flatShading = true;
    g.add(core);
    const light = new THREE.PointLight('#ffb062', 120, 90, 1.6);
    g.add(light);
    this.rings = [];
    const bands = [[7, 0.35], [8.6, 0.28], [10.2, 0.22]];
    bands.forEach(([r, t], i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 64), i === 1 ? this.copper : this.brass);
      const holder = new THREE.Group();
      holder.rotation.set(i * 0.7 + 0.3, i * 1.1, i * 0.5);
      holder.add(ring);
      // engraved tick blocks on each band
      for (let k = 0; k < 12; k++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.9), this.darkBrass);
        const a = (k / 12) * TAU;
        b.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        b.rotation.z = a;
        ring.add(b);
      }
      ring.userData.speed = 0.15 + i * 0.08;
      this.rings.push(ring);
      g.add(holder);
    });
    g.position.set(-8, 38, -30);
    this.scene.add(g);
  }

  buildToken() {
    // A little voxel wagon with a brass banner.
    const g = this.token = new THREE.Group();
    const u = 0.24;
    const add = (x, y, z, w, h, d, color, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * u, h * u, d * u), mat || new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
      m.position.set(x * u, y * u, z * u); m.castShadow = true; g.add(m);
    };
    add(0, 1.5, 0, 3, 1, 5, '#6b4423');
    add(0, 2.6, 0, 3, 1.2, 4, '#d8cba8');
    for (const [x, z] of [[-1.7, -1.6], [1.7, -1.6], [-1.7, 1.6], [1.7, 1.6]]) add(x, 0.8, z, 0.5, 1.6, 1.6, '#2e2116');
    add(0, 4.5, -1.8, 0.3, 4, 0.3, '', this.brass);
    add(0.8, 5.6, -1.8, 1.6, 1.2, 0.15, '#9c2f25');
    g.visible = false;
    this.scene.add(g);
    // and a little cog for sea voyages
    const sh = this.shipToken = new THREE.Group();
    const addS = (x, y, z, w, h, d, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * u, h * u, d * u), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
      m.position.set(x * u, y * u, z * u); m.castShadow = true; sh.add(m);
    };
    addS(0, 0.6, 0, 3, 1.2, 7, '#5a3b22'); addS(0, 1.4, -2.6, 2.4, 0.6, 1.6, '#6b4423'); addS(0, 1.4, 2.8, 2.2, 0.8, 1.2, '#6b4423');
    addS(0, 4, 0, 0.3, 6, 0.3, '#3a2a1a'); addS(0, 4.4, 0.2, 3.6, 3.4, 0.15, '#e6dcc4'); addS(0, 7.3, 0, 1, 0.5, 0.1, '#9c2f25');
    sh.visible = false;
    this.scene.add(sh);
  }

  buildLabels() {
    const layer = this.labelLayer;
    for (const loc of LOCATIONS) {
      const el = document.createElement('button');
      el.className = 'map-label';
      el.innerHTML = `<span>${loc.name}</span>`;
      el.addEventListener('click', e => { e.stopPropagation(); this.handlers.onSelect?.(loc.id); });
      layer.appendChild(el);
      const c = this.castles[loc.id];
      this.labels.push({ el, pos: c.group.position.clone().setY(c.top + 1.2), id: loc.id, kind: 'loc', name: loc.name, locked: !REGIONS.find(r => r.id === loc.region).unlocked });
    }
    for (const site of FUTURE_SITES) {
      const el = document.createElement('button');
      el.className = 'map-label locked';
      el.innerHTML = `<span>🔒 ${site.name}</span>`;
      el.addEventListener('click', e => { e.stopPropagation(); this.handlers.onLocked?.(site); });
      layer.appendChild(el);
      const [x, y] = site.pos;
      this.labels.push({ el, pos: this.w(x, y).setY(this.heightAt(x, y) + 1.5), kind: 'site' });
    }
    for (const r of REGIONS) {
      const el = document.createElement('div');
      el.className = 'map-region' + (r.unlocked ? ' open' : '');
      el.textContent = r.name;
      layer.appendChild(el);
      const [x, y] = r.label;
      this.labels.push({ el, pos: this.w(x, y).setY(r.unlocked ? 9 : 17), kind: 'region', unlocked: !!r.unlocked, region: r.id });
    }
  }

  // ── input: drag to pan, pinch / wheel to zoom, tap castles ──
  bindInput() {
    const el = this.canvas, pts = new Map();
    let pinch = null, down = null;
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.fly = null;
      if (pts.size === 1) down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.view.dist }; }
    });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        this.view.dist = THREE.MathUtils.clamp(pinch.dist * pinch.d / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), 16, 230);
        if (down) down.moved = 99;
      } else if (pts.size === 1) {
        if (down) down.moved += Math.abs(dx) + Math.abs(dy);
        const wpp = (2 * this.view.dist * Math.tan((this.camera.fov * Math.PI) / 360)) / this.canvas.clientHeight;
        this.view.target.x -= dx * wpp;
        this.view.target.z -= (dy * wpp) / Math.sin(this.view.pitch);
        this.clampView();
      }
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (down && pts.size === 0) {
        if (down.moved < 8 && performance.now() - down.t < 500) this.tap(e.clientX, e.clientY);
        down = null;
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => {
      e.preventDefault();
      this.fly = null;
      this.view.dist = THREE.MathUtils.clamp(this.view.dist * Math.exp(e.deltaY * 0.0012), 16, 230);
    }, { passive: false });
  }
  clampView() {
    const t = this.view.target;
    t.x = THREE.MathUtils.clamp(t.x, -W / 2 - 5, W / 2 + 5);
    t.z = THREE.MathUtils.clamp(t.z, -H / 2 - 5, H / 2 + 5);
  }
  tap(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const targets = Object.values(this.castles).flatMap(c => c.picks);
    const hit = ray.intersectObjects(targets, false)[0];
    if (hit) this.handlers.onSelect?.(hit.object.userData.locId);
  }

  // ── public API ─────────────────────────────────────────────
  setInsets(top, bottom, right) { this.insets = { top, bottom, right }; this.resize(); }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Shift the image so the focus point sits in the uncovered part of the screen.
    this.camera.setViewOffset(w, h, this.insets.right / 2, (this.insets.bottom - this.insets.top) / 2, w, h);
    this.camera.updateProjectionMatrix();
    // Tilt-shift: blur the bands above and below the uncovered view, like a miniature.
    if (this.dof) {
      const top = this.insets.top, bot = h - this.insets.bottom, span = bot - top;
      const a = top + span * 0.04, b = top + span * 0.24, c = bot - span * 0.18, d = bot;
      this.dof.style.setProperty('--dof', `linear-gradient(to bottom, #000 ${a}px, transparent ${b}px, transparent ${c}px, #000 ${d}px)`);
    }
  }

  flyTo(x, z, dist = this.view.dist, dur = 1.2) {
    this.fly = {
      from: this.view.target.clone(), to: new THREE.Vector3(x, 0, z),
      d0: this.view.dist, d1: dist, t: 0, dur,
    };
  }

  focus(locId, dist) {
    const c = this.castles[locId];
    this.flyTo(c.group.position.x, c.group.position.z, dist ?? Math.min(this.view.dist, 60));
  }

  overview() { this.flyTo(6, 20, 165, 2); }

  // Lift the mist from newly opened regions (and raise their castles).
  setUnlocked(ids, animate = false) {
    const before = this.unlocked || REGIONS.filter(r => r.unlocked).map(r => r.id);
    const same = ids.length === before.length && ids.every(id => before.includes(id));
    this.unlocked = [...ids];
    if (!same || !this.meshedFor) { this.meshTerrain(ids); this.buildFog(); this.meshedFor = true; }
    for (const l of this.labels) {
      if (l.kind === 'region') { l.unlocked = ids.includes(l.region); l.el.classList.toggle('open', l.unlocked); l.pos.y = l.unlocked ? 9 : 17; }
    }
    if (animate) for (const loc of LOCATIONS) if (ids.includes(loc.region) && !before.includes(loc.region)) this.rise(loc.id, 0.3 + Math.random() * 0.8);
  }
  // Which towns the player can travel to now (the rest get a lock).
  setAccess(reachable, near) {
    this.reachable = new Set(reachable);
    this.near = new Set(near || reachable);
    for (const l of this.labels) {
      if (l.kind !== 'loc') continue;
      l.locked = !this.reachable.has(l.id) && l.id !== this.current;
      l.el.classList.toggle('locked', l.locked);
      l.el.innerHTML = `<span>${l.locked ? '🔒 ' : ''}${l.name}</span>`;
    }
    this.drawRoutes();
  }
  setCurrent(locId) {
    this.current = locId;
    for (const [id, c] of Object.entries(this.castles)) c.ring.visible = id === locId;
    for (const l of this.labels) if (l.kind === 'loc') l.el.classList.toggle('here', l.id === locId);
    this.drawRoutes();
  }

  drawRoutes() {
    if (this.routes) { this.scene.remove(this.routes); this.routes.traverse(o => o.geometry?.dispose()); }
    const g = this.routes = new THREE.Group();
    const from = this.castles[this.current];
    if (!from) return;
    const mat = new THREE.LineDashedMaterial({ color: '#f0c36a', dashSize: 0.8, gapSize: 0.6, transparent: true, opacity: 0.8 });
    for (const [id, c] of Object.entries(this.castles)) {
      if (id === this.current || (this.near && !this.near.has(id))) continue;
      const curve = this.arc(from.group.position, c.group.position, 0.7);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)), mat);
      line.computeLineDistances();
      g.add(line);
    }
    this.scene.add(g);
  }

  arc(a, b, lift = 1) {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y = Math.max(a.y, b.y) + 2 + a.distanceTo(b) * 0.25 * lift;
    return new THREE.QuadraticBezierCurve3(a.clone().setY(a.y + 1), mid, b.clone().setY(b.y + 1));
  }

  // The castle and its town rise out of the map, as on a mechanical map table.
  rise(locId, delay = 0) {
    const c = this.castles[locId];
    c.tower.scale.y = c.town.scale.y = 0.001;
    this.anims.push({ t: -delay, dur: 1.6, step: k => {
      const e = k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 4) : 1;
      c.tower.scale.y = Math.max(0.001, e);
      c.town.scale.y = Math.max(0.001, Math.min(1, k * 1.8));
    } });
  }
  // Castles rise nearest-first, all within about two seconds.
  riseAll() {
    const here = this.castles[this.current]?.group.position || this.view.target;
    const order = LOCATIONS.map(l => ({ id: l.id, d: this.castles[l.id].group.position.distanceTo(here) })).sort((a, b) => a.d - b.d);
    order.forEach((o, i) => this.rise(o.id, 0.2 + Math.min(1.8, i * 0.12)));
  }

  travel(fromId, toId, mode = 'land') {
    return new Promise(resolve => {
      const a = this.castles[fromId].group.position, b = this.castles[toId].group.position;
      const curve = this.arc(a, b, 1);
      const tok = mode === 'land' ? this.token : this.shipToken;
      tok.visible = true;
      const dist = Math.max(this.view.dist, Math.min(110, a.distanceTo(b) * 2.2 + 24));
      const dur = Math.min(3.6, 1.3 + a.distanceTo(b) * 0.025);
      this.fly = null;
      const d0 = this.view.dist;
      this.anims.push({ t: 0, dur, step: k => {
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const p = curve.getPoint(e), p2 = curve.getPoint(Math.min(1, e + 0.02));
        tok.position.copy(p);
        tok.lookAt(p2.x, p.y, p2.z);
        tok.position.y += Math.abs(Math.sin(k * 18)) * 0.25;
        this.view.target.lerp(new THREE.Vector3(p.x, 0, p.z), 0.12);
        this.view.dist = d0 + (dist - d0) * Math.sin(k * Math.PI) * 0.6;
        if (k >= 1) {
          tok.visible = false;
          this.setCurrent(toId);
          this.rise(toId);
          this.focus(toId, d0);
          setTimeout(resolve, 450);
        }
      } });
    });
  }

  // ── frame loop ─────────────────────────────────────────────
  tick() {
    this.timer.update();
    const dt = Math.min(0.05, this.timer.getDelta()), t = this.timer.getElapsed();

    for (const a of this.anims) {
      a.t += dt;
      if (a.t >= 0) a.step(Math.min(1, a.t / a.dur));
    }
    this.anims = this.anims.filter(a => a.t < a.dur);

    if (this.fly) {
      const f = this.fly;
      f.t += dt;
      const k = Math.min(1, f.t / f.dur), e = 1 - Math.pow(1 - k, 3);
      this.view.target.lerpVectors(f.from, f.to, e);
      this.view.dist = f.d0 + (f.d1 - f.d0) * e;
      if (k >= 1) this.fly = null;
    }

    for (const c of Object.values(this.castles)) {
      if (c.ring.visible) c.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.04);
    }
    this.rings.forEach((r, i) => { r.rotation.z += r.userData.speed * dt * (i % 2 ? -1 : 1); });
    this.astrolabe.children[0].rotation.y += dt * 0.3;
    this.updateFog(t);

    const v = this.view;
    this.camera.position.set(v.target.x, Math.sin(v.pitch) * v.dist, v.target.z + Math.cos(v.pitch) * v.dist);
    this.camera.lookAt(v.target);
    this.sun.position.set(v.target.x + 45, 55, v.target.z + 22);
    this.sun.target.position.copy(v.target);
    const span = THREE.MathUtils.clamp(v.dist * 0.9, 40, 140);
    const sc = this.sun.shadow.camera;
    if (sc.right !== span) { sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.updateProjectionMatrix(); }

    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  }

  updateLabels() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, p = new THREE.Vector3();
    const far = this.view.dist;
    for (const l of this.labels) {
      p.copy(l.pos).project(this.camera);
      const visible = p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2;
      let show = visible;
      if (l.kind === 'loc') show = visible && (l.locked ? far > 45 && far < 190 : far < 120 || l.id === this.current);
      if (l.kind === 'site') show = visible && far > 55 && far < 190;
      if (l.kind === 'region') show = visible && (l.unlocked ? far > 70 : far > 45);
      l.el.style.display = show ? '' : 'none';
      if (show) l.el.style.transform = `translate(-50%, -100%) translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`;
    }
  }
}

// ── castle designs (voxel coords: x/z centred on 0, y up) ────
// Wood, sandstone, slate and bronze, with lit windows, after the
// model-maker look of a mechanical map table.
const GLOW = 'glow';
const PAL = {
  tan: '#cfae7c', sand: '#d8c39a', wood: '#b08a5a', dark: '#5e4129', slate: '#4c5563',
  copper: '#9a5b36', brass: '#d0a85c', win: '#22180f', red: '#9e5a3a',
};
const HOUSE = ['#c9ab7c', '#b8955f', '#d6c19a', '#a88a62', '#bfa27a', '#9c8a70'];
const ROOFS = ['#6e4a2e', '#4c5563', '#8a5a36', '#5a4a3a'];

function buildCastleVoxels({ style, stone, roof }) {
  const v = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  const put = (x, y, z, c) => v.set(key(x, y, z), [x, y, z, c]);
  const fill = (x0, y0, z0, w, h, d, c) => {
    for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) for (let z = z0; z < z0 + d; z++) put(x, y, z, c);
  };
  const disc = (cx, cz, r, y, c, shell = false) => {
    const R = Math.ceil(r);
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z);
      if (d <= r + 0.35 && (!shell || d > r - 0.75)) put(cx + x, y, cz + z, c);
    }
  };
  const cyl = (cx, cz, r, y0, h, c, shell) => { for (let y = y0; y < y0 + h; y++) disc(cx, cz, r, y, c, shell); };
  const cone = (cx, cz, r, y0, c) => {
    let y = y0;
    for (let rr = r; rr > 0.2; rr -= 0.55) disc(cx, cz, rr, y++, c);
    put(cx, y, cz, c); put(cx, y + 1, cz, PAL.brass);
  };
  const dome = (cx, cz, r, y0, c) => {
    const R = Math.ceil(r);
    for (let y = 0; y <= R; y++) disc(cx, cz, Math.sqrt(Math.max(0, r * r - y * y)), y0 + y, c);
    put(cx, y0 + R + 1, cz, PAL.brass); put(cx, y0 + R + 2, cz, PAL.brass);
  };
  const crown = (cx, cz, r, y, c) => {
    const R = Math.ceil(r);
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z);
      if (d <= r + 0.35 && d > r - 0.75 && ((x + z) & 1) === 0) put(cx + x, y, cz + z, c);
    }
  };
  const windows = (cx, cz, r, y0, h, glow = 0.5) => {
    const R = Math.floor(r + 0.35);
    for (let y = y0 + 1; y < y0 + h - 1; y += 3)
      for (const [dx, dz] of [[R, 0], [-R, 0], [0, R], [0, -R]])
        put(cx + dx, y, cz + dz, hash(cx * 13 + dx * 5 + y, cz * 7 + dz * 3) < glow ? GLOW : PAL.win);
  };
  const tower = (cx, cz, r, h, c, top = 'cone', topC = roof, glow = 0.45) => {
    cyl(cx, cz, r, 0, h, c);
    windows(cx, cz, r, 0, h, glow);
    if (top === 'cone') cone(cx, cz, r + 0.6, h, topC);
    else if (top === 'dome') dome(cx, cz, r, h, topC);
    else { disc(cx, cz, r + 0.6, h, c); crown(cx, cz, r + 0.6, h + 1, c); }
  };
  const wall = (r, h, c, gate = true) => {
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
      if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
      const g = gate && z === r && Math.abs(x) <= 1;
      for (let y = g ? h - 1 : 0; y < h; y++) put(x, y, z, c);
      if (((x + z) & 1) === 0) put(x, h, z, c);
    }
  };
  const squareCrown = (x0, z0, s, y, c) => {
    for (let x = x0; x < x0 + s; x++) for (let z = z0; z < z0 + s; z++)
      if ((x === x0 || z === z0 || x === x0 + s - 1 || z === z0 + s - 1) && ((x + z) & 1) === 0) put(x, y, z, c);
  };
  const cottages = (spots, c = PAL.tan) => spots.forEach(([x, z], i) => {
    const h = 1 + (i % 2);
    fill(x, 0, z, 1, h, 1, HOUSE[i % HOUSE.length]);
    put(x, h, z, ROOFS[i % ROOFS.length]);
  });

  switch (style) {
    case 'capital': {
      // King's Landing: a walled square city. The Red Keep stands on its hill at the
      // back right, the domed Great Sept at the back left, and a straight main street
      // runs from the south gate between neat blocks of houses.
      const R = 14, wallC = PAL.sand, keepC = PAL.red;
      wall(R, 4, wallC);
      for (const [x, z] of [[-R, -R], [R, -R], [-R, R], [R, R]]) tower(x, z, 1.2, 6, wallC, 'cren', null, 0.3);
      for (const [x, z] of [[0, -R], [-R, 0], [R, 0]]) tower(x, z, 1.3, 7, wallC, 'cren', null, 0.3);
      tower(-2, R, 1, 6, wallC, 'cren', null, 0.4);            // south gatehouse
      tower(2, R, 1, 6, wallC, 'cren', null, 0.4);

      // Aegon's hill and the Red Keep
      fill(2, 0, -12, 11, 2, 9, '#8f7a58');
      fill(4, 2, -11, 7, 5, 6, keepC);
      for (let x = 4; x <= 10; x++) for (const z of [-11, -6]) if ((x & 1) === 0) put(x, 7, z, keepC);
      for (let z = -11; z <= -6; z++) for (const x of [4, 10]) if ((z & 1) === 0) put(x, 7, z, keepC);
      for (const [x, z, h] of [[4, -11, 13], [10, -11, 15], [4, -6, 12], [10, -6, 12]]) tower(x, z, 1.4, h, keepC, 'cone', PAL.copper, 0.6);
      fill(6, 7, -10, 3, 5, 3, '#a86542');
      squareCrown(6, -10, 3, 12, '#a86542');
      for (let y = 2; y < 6; y += 2) for (const x of [5, 7, 9]) put(x, y + 1, -5, GLOW);

      // The Great Sept: round hall, slate dome, four slim spires
      cyl(-7, -7, 3.5, 0, 5, PAL.sand);
      windows(-7, -7, 3.5, 0, 5, 0.85);
      dome(-7, -7, 3.5, 5, '#8a93a0');
      for (const [x, z] of [[-11, -11], [-3, -11], [-11, -3], [-3, -3]]) tower(x, z, 0.6, 9, PAL.sand, 'cone', PAL.brass, 0);

      // City blocks: 3×3 lots split into two houses, streets one voxel wide.
      const cols = [-12, -8, -4, 2, 6, 10], rows = [-1, 3, 7, 11];
      cols.forEach((bx, ci) => rows.forEach((bz, ri) => {
        if (bz + 2 >= R) return;
        const seed = ci * 7 + ri * 3;
        for (const [z0, d] of [[bz, 2], [bz + 2, 1]]) {
          const h = 1 + Math.floor(hash(seed, z0) * 3);
          const c = HOUSE[(seed + z0) % HOUSE.length];
          fill(bx, 0, z0, 3, h, d, c);
          fill(bx, h, z0, 3, 1, d, ROOFS[(seed + d) % ROOFS.length]);
          if (h > 1) put(bx + 1, 1, z0 + d - 1, hash(seed + 1, z0) < 0.6 ? GLOW : PAL.win);
        }
      }));
      // market square in front of the keep, with a fountain
      fill(-1, 0, -2, 3, 1, 3, '#8f7a58');
      put(0, 1, -1, PAL.brass);
      break;
    }
    case 'basalt': {    // Dragonstone: black towers, red spikes
      const lava = '#6a2a22';
      fill(-3, 0, -3, 7, 11, 7, stone);
      windows(0, 0, 3, 0, 11, 0.55);
      squareCrown(-3, -3, 7, 11, stone);
      for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { put(x, 12, z, lava); put(x, 13, z, lava); }
      tower(-6, 2, 1.3, 16, stone, 'cone', lava, 0.5);
      tower(6, -2, 1.3, 14, stone, 'cone', lava, 0.5);
      tower(1, -6, 1, 12, stone, 'cone', lava, 0.5);
      fill(-6, 0, 0, 13, 3, 1, stone);
      fill(-2, 0, 4, 5, 2, 3, '#2b2a2e');
      break;
    }
    case 'port': {      // Duskendale: lighthouse and harbour
      wall(6, 3, stone);
      tower(4, -4, 1.3, 18, PAL.sand, 'cren', null, 0.25);
      put(4, 20, -4, GLOW); put(4, 21, -4, GLOW);
      cone(4, -4, 1.3, 22, PAL.slate);
      tower(-2, -2, 2, 10, stone, 'cone', roof, 0.5);
      cottages([[2, 2], [3, 4], [-4, 3], [-2, 4], [0, 3], [4, 1], [-4, 1]]);
      fill(7, 0, 1, 2, 1, 2, '#6b5a45');
      break;
    }
    case 'keep': {      // Rosby: square keep with four turrets
      wall(6, 3, stone);
      fill(-3, 0, -3, 7, 8, 7, stone);
      windows(0, 0, 3, 0, 8, 0.5);
      squareCrown(-3, -3, 7, 8, stone);
      for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) tower(x, z, 1, 11, stone, 'cone', roof, 0.4);
      cottages([[-5, 4], [5, 4], [-5, -5], [5, -4]]);
      break;
    }
    case 'manor': {     // Stokeworth: great hall, tower and barns
      wall(7, 1, PAL.dark);
      fill(-5, 0, -2, 10, 4, 5, stone);
      for (let x = -4; x <= 4; x += 2) put(x, 2, 2, hash(x, 2) < 0.6 ? GLOW : PAL.win);
      for (let k = 0; k < 3; k++) fill(-5, 4 + k, -2 + k, 10, 1, 5 - 2 * k, roof);
      tower(5, -1, 1.8, 9, stone, 'cone', roof, 0.5);
      fill(-6, 0, 4, 2, 2, 2, PAL.wood); fill(-6, 2, 4, 2, 1, 2, roof);
      fill(3, 0, 4, 3, 2, 2, PAL.wood); fill(3, 2, 4, 3, 1, 2, roof);
      break;
    }
    case 'inn': {       // the Inn at the Crossroads: a long timber inn and a stable
      fill(-5, 0, -3, 9, 3, 6, PAL.wood);
      for (let k = 0; k < 3; k++) fill(-5, 3 + k, -3 + k, 9, 1, 6 - 2 * k, roof);
      fill(2, 3, -1, 1, 4, 1, '#6b5a45');
      for (let x = -4; x <= 2; x += 2) { put(x, 1, 2, hash(x, 5) < 0.7 ? GLOW : PAL.win); put(x, 2, 2, PAL.win); }
      fill(-4, 0, 4, 4, 2, 3, PAL.dark); fill(-4, 2, 4, 4, 1, 3, roof);
      put(5, 0, 3, PAL.dark); put(5, 1, 3, PAL.dark); put(5, 2, 3, PAL.brass);
      break;
    }
    case 'twins': {     // two castles facing each other across the Green Fork, joined by a bridge
      fill(-1, 0, -9, 3, 1, 19, '#3a4853');
      for (const x0 of [-8, 3]) {
        fill(x0, 0, -4, 5, 9, 8, stone);
        squareCrown(x0, -4, 5, 9, stone);
        for (let y = 2; y < 8; y += 3) { put(x0 + 2, y, 4, hash(x0, y) < 0.5 ? GLOW : PAL.win); }
        tower(x0 + 2, -5, 1, 12, stone, 'cone', roof, 0.4);
      }
      fill(-3, 4, -1, 7, 1, 3, stone);
      for (let x = -3; x <= 3; x += 2) { put(x, 5, -1, stone); put(x, 5, 1, stone); }
      break;
    }
    case 'wall': {      // a fort of the Night's Watch under the Wall
      fill(-9, 0, -8, 19, 13, 3, '#d3dcdf');
      for (let x = -9; x <= 9; x += 2) put(x, 13, -8, '#d3dcdf');
      fill(-4, 0, -3, 7, 4, 6, stone); squareCrown(-4, -3, 6, 4, stone);
      tower(5, 1, 1.3, 8, stone, 'cren', null, 0.5);
      for (let k = 0; k < 9; k++) fill(-8 + k, k, -5, 2, 1, 1, PAL.dark);    // the switchback stair
      cottages([[-6, 3], [-3, 5], [1, 5]]);
      break;
    }
    case 'rock': {      // Casterly Rock: a castle carved into a mountain of stone
      for (let y = 0; y < 10; y++) disc(0, 0, 8.5 - y * 0.75, y, y % 3 === 2 ? '#8f7a5a' : '#a08a64');
      fill(-2, 10, -2, 5, 4, 5, stone); squareCrown(-2, -2, 5, 14, stone);
      for (const [x, z] of [[-3, 2], [3, -2], [1, 3]]) { cyl(x, z, 0.8, 8, 7, stone); put(x, 15, z, roof); put(x, 16, z, PAL.brass); }
      for (let y = 2; y < 9; y += 3) for (const [x, z] of [[7 - y * 0.7, 0], [0, 7 - y * 0.7], [-(7 - y * 0.7), 0]]) put(Math.round(x), y, Math.round(z), GLOW);
      break;
    }
    case 'eyrie': {     // the Eyrie: slender white towers on a mountain spire
      for (let y = 0; y < 9; y++) disc(0, 0, 4.5 - y * 0.35, y, y % 2 ? '#8a8378' : '#7b746a');
      cyl(0, 0, 2.2, 9, 3, stone);
      for (const [x, z, h] of [[-1, -1, 9], [2, 1, 7], [-2, 2, 6], [1, -2, 8]]) {
        cyl(x, z, 0.8, 12, h, stone);
        cone(x, z, 1.2, 12 + h, roof);
        put(x + 1, 14, z, GLOW);
      }
      break;
    }
    case 'hightower': { // the Hightower of Oldtown (and Starfall's pale tower)
      fill(-4, 0, -4, 9, 6, 9, stone);
      fill(-3, 6, -3, 7, 6, 7, stone);
      fill(-2, 12, -2, 5, 6, 5, stone);
      fill(-1, 18, -1, 3, 5, 3, stone);
      for (const [y, r] of [[6, 4], [12, 3], [18, 2]]) squareCrown(-r, -r, 2 * r + 1, y, stone);
      fill(-1, 23, -1, 3, 1, 3, GLOW); put(0, 24, 0, GLOW);
      for (let y = 2; y < 22; y += 4) put(0, y, y < 6 ? 4 : y < 12 ? 3 : y < 18 ? 2 : 1, GLOW);
      cottages([[-7, 5], [6, 5], [-6, -6], [6, -6], [5, 7]]);
      break;
    }
    case 'drum': {      // Storm's End: one vast round drum tower
      cyl(0, 0, 8, 0, 3, stone, true);
      cyl(0, 0, 4.6, 0, 12, stone);
      disc(0, 0, 5.2, 12, stone); crown(0, 0, 5.2, 13, stone);
      windows(0, 0, 4.6, 0, 12, 0.4);
      for (let y = 2; y < 11; y += 4) { put(3, y, 3, GLOW); put(-3, y, -3, PAL.win); }
      break;
    }
    case 'dome': {      // Sunspear: sandstone walls, a golden dome, the Spear Tower
      wall(8, 3, stone);
      fill(-4, 0, -4, 9, 4, 9, stone);
      dome(0, 0, 3.6, 4, roof);
      tower(-5, -5, 1, 12, stone, 'dome', roof, 0.5);
      tower(5, -5, 0.8, 15, stone, 'cone', roof, 0.5);
      for (let x = -3; x <= 3; x += 2) put(x, 2, 4, GLOW);
      cottages([[-6, 3], [6, 3], [-3, 6], [4, 6]]);
      break;
    }
    case 'ruin': {      // Harrenhal: five vast towers, their tops melted
      const hs = [17, 13, 19, 11, 15];
      hs.forEach((h, i) => {
        const a = (i / 5) * TAU - Math.PI / 2, x = Math.round(Math.cos(a) * 5), z = Math.round(Math.sin(a) * 5);
        const c = i % 2 ? stone : '#47443f';
        cyl(x, z, 2, 0, h, c);
        windows(x, z, 2, 0, h, 0.15);
        for (let y = h - 4; y < h; y++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++)
          if (hash(x * 9 + dx + y, z * 7 + dz) < ((y - (h - 4)) / 4) * 0.85) v.delete(key(x + dx, y, z + dz));
          else if (y === h - 1 && v.has(key(x + dx, y, z + dz))) put(x + dx, y, z + dz, '#2a2826');
      });
      cyl(0, 0, 7.2, 0, 3, stone, true);
      for (const [x, z] of [[0, 7], [1, 7], [-7, 2], [-7, 3], [6, -4]]) for (let y = 0; y < 3; y++) v.delete(key(x, y, z));
      fill(-2, 0, -2, 5, 4, 5, '#3d3a36');
      break;
    }
  }
  return [...v.values()];
}
