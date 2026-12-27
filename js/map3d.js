// ─────────────────────────────────────────────────────────────
//  Voxel clockwork map, inspired by a mechanical map table:
//  a brass-framed voxel continent, spinning gears, castles that
//  rise out of the ground, and an astrolabe sun overhead.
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

// ── materials & textures ─────────────────────────────────────
function voxelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32);
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 2; g.strokeRect(1, 1, 30, 30);
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1; g.strokeRect(3, 3, 26, 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function waterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(W + 40, H + 40);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeEnvironment(renderer) {
  // A warm candle-lit hall for the brass to reflect.
  const env = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const cols = [];
  const top = new THREE.Color('#ffe2b0'), bot = new THREE.Color('#1a120a');
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const y = geo.attributes.position.getY(i) / 50;
    cols.push(...bot.clone().lerp(top, Math.pow((y + 1) / 2, 1.6)).toArray());
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 20), new THREE.MeshBasicMaterial({ color: '#fff4dd' }));
  lamp.position.set(10, 40, 10); env.add(lamp);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.04).texture;
  pm.dispose();
  return tex;
}

function gearGeometry(R, teeth, thick, holes = 5) {
  const shape = new THREE.Shape();
  const step = TAU / teeth, d = Math.max(0.35, R * 0.12);
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [[a, R - d], [a + step * 0.2, R], [a + step * 0.5, R], [a + step * 0.7, R - d]];
    pts.forEach(([ang, r], k) => {
      const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
      if (i === 0 && k === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  const hub = new THREE.Path(); hub.absarc(0, 0, R * 0.14, 0, TAU, true); shape.holes.push(hub);
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * TAU, h = new THREE.Path();
    h.absarc(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, R * 0.2, 0, TAU, true);
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1, curveSegments: 6,
  });
  g.rotateX(-Math.PI / 2);
  return g;
}

// ── the map ──────────────────────────────────────────────────
export class WorldMap {
  constructor(canvas, labelLayer, handlers = {}) {
    this.canvas = canvas;
    this.labelLayer = labelLayer;
    this.handlers = handlers;
    this.insets = { top: 0, bottom: 0, right: 0 };
    this.anims = [];
    this.castles = {};
    this.labels = [];
    this.current = null;
    this.selected = null;
    this.timer = new THREE.Timer();

    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 2 : 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color('#120e0a');
    scene.fog = new THREE.Fog('#120e0a', 90, 260);
    scene.environment = makeEnvironment(renderer);
    scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 600);
    this.view = { target: new THREE.Vector3(10, 0, 30), dist: 70, pitch: 0.98 };
    this.fly = null;

    this.brass = new THREE.MeshStandardMaterial({ color: '#b98a3e', metalness: 0.9, roughness: 0.32 });
    this.darkBrass = new THREE.MeshStandardMaterial({ color: '#6e4f22', metalness: 0.85, roughness: 0.45 });
    this.copper = new THREE.MeshStandardMaterial({ color: '#a4583a', metalness: 0.85, roughness: 0.4 });

    this.buildLights();
    this.buildTerrain();
    this.buildFrame();
    this.buildCastles();
    this.buildFog();
    this.buildAstrolabe();
    this.buildToken();
    this.buildLabels();
    this.bindInput();

    this.resize();
    addEventListener('resize', () => this.resize());
    renderer.setAnimationLoop(() => this.tick());
  }

  // grid (x,y) → world (x,z)
  w(x, y) { return new THREE.Vector3(x - W / 2, 0, y - H / 2); }
  heightAt(x, y) {
    const xi = Math.max(0, Math.min(W - 1, Math.floor(x))), yi = Math.max(0, Math.min(H - 1, Math.floor(y)));
    return this.heights[yi * W + xi];
  }

  buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#bcc7d6', '#3a2a18', 0.9));
    const sun = this.sun = new THREE.DirectionalLight('#ffd9a0', 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -55; c.right = c.top = 55; c.near = 1; c.far = 220;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
    s.add(sun, sun.target);
  }

  buildTerrain() {
    const land = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      let l = inPoly(cx, cy, COAST);
      for (const is of ISLANDS) if (Math.hypot(cx - is.c[0], cy - is.c[1]) <= is.r) l = true;
      for (const lk of LAKES) if (Math.hypot(cx - lk.c[0], cy - lk.c[1]) <= lk.r) l = false;
      land[y * W + x] = l ? 1 : 0;
    }
    // make sure every castle stands on land
    for (const loc of LOCATIONS) {
      const [px, py] = loc.pos;
      for (let y = Math.floor(py - 2); y <= py + 2; y++) for (let x = Math.floor(px - 2); x <= px + 2; x++)
        if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= 2.2) land[y * W + x] = 1;
    }
    // distance to the sea (BFS)
    const dist = new Int16Array(W * H).fill(-1), q = [];
    for (let i = 0; i < W * H; i++) if (!land[i]) { dist[i] = 0; q.push(i); }
    for (let qi = 0; qi < q.length; qi++) {
      const i = q[qi], x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); }
      }
    }
    const heights = this.heights = new Uint8Array(W * H);
    const kind = new Uint8Array(W * H); // 0 grass 1 forest 2 beach 3 hill 4 stone 5 snow 6 ice-wall
    const unlocked = new Set(REGIONS.filter(r => r.unlocked).map(r => r.id));
    this.unlockedCell = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!land[i]) continue;
      let h = 1 + Math.min(2, Math.floor(dist[i] / 4)) + Math.floor(fbm(x * 0.09, y * 0.09) * 2.2);
      let mount = 0;
      for (const r of RANGES) {
        const d = segDist(x, y, r.a, r.b);
        if (d < r.r) mount += r.h * Math.pow(1 - d / r.r, 1.4) * (0.55 + 0.6 * vnoise(x * 0.4, y * 0.4));
      }
      h += Math.round(mount);
      let k = 0;
      if (dist[i] <= 1) k = 2;
      else if (mount > 4) k = h > 8 ? 5 : 4;
      else if (mount > 1.5 || h >= 4) k = 3;
      else if (fbm(x * 0.17 + 40, y * 0.17) > 0.6) k = 1;
      if (y >= 27 && y <= 28) { h = 9; k = 6; }   // the Wall
      if (y < 27 && k !== 6 && h > 2) k = 5;
      heights[i] = Math.max(1, Math.min(12, h));
      kind[i] = k;
      if (unlocked.has(regionAt(x, y))) this.unlockedCell[i] = 1;
    }
    for (const loc of LOCATIONS) {
      const [px, py] = loc.pos, base = Math.min(3, this.heightAt(px, py));
      for (let y = Math.floor(py - 3); y <= py + 3; y++) for (let x = Math.floor(px - 3); x <= px + 3; x++)
        if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= 2.6) { heights[y * W + x] = base; if (kind[y * W + x] === 1) kind[y * W + x] = 0; }
    }

    const palette = (k, x, y) => {
      const north = y < 101, dorne = y > 204;
      const c = new THREE.Color([
        north ? '#97a07c' : dorne ? '#c8a86a' : '#8f9a58',
        north ? '#3f5a3c' : '#4e6a36',
        dorne ? '#dcc18a' : '#cdbb8a',
        dorne ? '#b48a55' : '#9b8a5e',
        '#86827a', '#eef1f3', '#d6ecf5',
      ][k]);
      const v = 0.92 + hash(x * 7, y * 13) * 0.16;
      return c.multiplyScalar(v);
    };
    const lockedTint = new THREE.Color('#6a6760');

    // Count visible voxels: top + exposed sides only.
    const cubes = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, h = heights[i];
      if (!h) continue;
      let lo = h - 1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        const nh = nx < 0 || ny < 0 || nx >= W || ny >= H ? 0 : heights[ny * W + nx];
        lo = Math.min(lo, nh);
      }
      for (let k = Math.max(0, lo); k < h; k++) cubes.push(i, k);
    }
    const count = cubes.length / 2;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: voxelTexture(), roughness: 0.92, metalness: 0, envMapIntensity: 0.5 });
    const mesh = this.terrain = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    for (let n = 0; n < count; n++) {
      const i = cubes[n * 2], k = cubes[n * 2 + 1], x = i % W, y = (i / W) | 0, h = heights[i];
      m.makeTranslation(x - W / 2 + 0.5, k + 0.5 - 0.4, y - H / 2 + 0.5);
      mesh.setMatrixAt(n, m);
      col.copy(palette(kind[i], x, y));
      if (k < h - 1) col.multiplyScalar(kind[i] === 6 ? 0.85 : 0.62);
      if (!this.unlockedCell[i]) col.lerp(lockedTint, 0.72).multiplyScalar(0.62);
      mesh.setColorAt(n, col);
    }
    mesh.receiveShadow = true;
    mesh.castShadow = !coarse;
    this.scene.add(mesh);

    // The sea: a dark teal sheet with a voxel grid.
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 40, H + 40),
      new THREE.MeshStandardMaterial({ color: '#2a4f5c', map: waterTexture(), roughness: 0.35, metalness: 0.3, envMapIntensity: 0.6 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.2;
    water.receiveShadow = true;
    this.water = water;
    this.scene.add(water);
  }

  buildFrame() {
    // Brass table the map sits on, plus great gears turning beneath it.
    const fw = W + 40, fh = H + 40;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(fw + 4, 3, fh + 4), this.darkBrass);
    plinth.position.y = -1.4;
    this.scene.add(plinth);
    const rimGeo = new THREE.BoxGeometry(fw + 4, 1.2, 2);
    for (const z of [-(fh / 2 + 1), fh / 2 + 1]) {
      const r = new THREE.Mesh(rimGeo, this.brass); r.position.set(0, 0.3, z); this.scene.add(r);
    }
    const rimGeo2 = new THREE.BoxGeometry(2, 1.2, fh + 4);
    for (const x of [-(fw / 2 + 1), fw / 2 + 1]) {
      const r = new THREE.Mesh(rimGeo2, this.brass); r.position.set(x, 0.3, 0); this.scene.add(r);
    }
    this.gears = [];
    const spots = [
      [-fw / 2 - 2, -60, 12, 24, 1], [-fw / 2 - 4, -36, 8, 16, -1], [fw / 2 + 3, 10, 13, 26, -1],
      [fw / 2 + 1, 34, 8, 16, 1], [-fw / 2 - 2, 70, 11, 22, -1], [fw / 2 + 2, -90, 10, 20, 1],
      [0, -fh / 2 - 6, 9, 18, 1], [-14, fh / 2 + 5, 7, 14, -1], [6, fh / 2 + 7, 10, 20, 1],
    ];
    spots.forEach(([x, z, R, teeth, dir], i) => {
      const g = new THREE.Mesh(gearGeometry(R, teeth, 0.8), i % 3 === 1 ? this.copper : this.brass);
      g.position.set(x, -0.2 - (i % 2) * 0.9, z);
      g.castShadow = g.receiveShadow = true;
      g.userData.speed = (dir * 0.25) / R * 6;
      this.gears.push(g);
      this.scene.add(g);
    });
  }

  buildCastles() {
    const u = 0.3;
    const box = new THREE.BoxGeometry(u, u, u);
    const castleMat = new THREE.MeshStandardMaterial({ map: voxelTexture(), roughness: 0.85, envMapIntensity: 0.6 });
    for (const loc of LOCATIONS) {
      const vox = buildCastleVoxels(loc.castle);
      const mesh = new THREE.InstancedMesh(box, castleMat, vox.length);
      const m = new THREE.Matrix4(), c = new THREE.Color();
      vox.forEach(([x, y, z, color], n) => {
        m.makeTranslation(x * u, y * u + u / 2, z * u);
        mesh.setMatrixAt(n, m);
        c.set(color).multiplyScalar(0.9 + hash(x * 31 + n, y * 17 + z) * 0.2);
        mesh.setColorAt(n, c);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.locId = loc.id;

      const group = new THREE.Group();
      const [px, py] = loc.pos;
      const ground = this.heightAt(px, py) - 0.4;
      group.position.copy(this.w(px, py)).setY(ground);
      const gear = new THREE.Mesh(gearGeometry(1.9, 14, 0.3, 4), this.brass);
      gear.position.y = 0.02;
      gear.receiveShadow = true;
      gear.userData.locId = loc.id;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.4, 0.1, 6, 48),
        new THREE.MeshStandardMaterial({ color: '#ffcf6b', emissive: '#ffb030', emissiveIntensity: 1.2, metalness: 0.5, roughness: 0.3 })
      );
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; ring.visible = false;
      const tower = new THREE.Group();
      tower.position.y = 0.32;
      tower.add(mesh);
      group.add(gear, ring, tower);
      this.scene.add(group);
      const top = Math.max(...vox.map(v => v[1])) * u + u;
      this.castles[loc.id] = { group, gear, ring, tower, mesh, top: ground + top + 0.6, spin: 0.3 };
    }
  }

  buildFog() {
    // Drifting voxel clouds over the uncharted realm.
    const cells = [];
    for (let y = 2; y < H - 2; y += 3) for (let x = 2; x < W - 2; x += 3) {
      const i = y * W + x;
      if (!this.heights[i] || this.unlockedCell[i] || hash(x, y + 99) < 0.84) continue;
      if (Math.hypot(x - 64, (y - 150) * 1.1) < 34) continue;   // keep the Crownlands clear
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
      new THREE.MeshStandardMaterial({ color: '#d9d4c8', transparent: true, opacity: 0.5, roughness: 1, depthWrite: false }),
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
      this.labels.push({ el, pos: c.group.position.clone().setY(c.top + 1.2), id: loc.id, kind: 'loc' });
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
      this.labels.push({ el, pos: this.w(x, y).setY(r.unlocked ? 9 : 17), kind: 'region', unlocked: r.unlocked });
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
    const targets = Object.values(this.castles).flatMap(c => [c.mesh, c.gear]);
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
      if (id === this.current) continue;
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

  // The castle rises out of the ground on its gear, as on a clockwork map.
  rise(locId, delay = 0) {
    const c = this.castles[locId];
    c.tower.scale.y = 0.001;
    c.spin = 4;
    this.anims.push({ t: -delay, dur: 1.4, step: k => {
      const e = k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 4) : 1;
      c.tower.scale.y = Math.max(0.001, e);
      c.spin = 0.3 + (1 - k) * 4;
    } });
  }
  riseAll() {
    LOCATIONS.forEach((l, i) => this.rise(l.id, 0.25 + i * 0.22));
  }

  travel(fromId, toId) {
    return new Promise(resolve => {
      const a = this.castles[fromId].group.position, b = this.castles[toId].group.position;
      const curve = this.arc(a, b, 1);
      const tok = this.token;
      tok.visible = true;
      const dist = Math.max(this.view.dist, Math.min(110, a.distanceTo(b) * 2.2 + 24));
      const dur = 1.3 + a.distanceTo(b) * 0.025;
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

    for (const g of this.gears) g.rotation.y += g.userData.speed * dt;
    for (const c of Object.values(this.castles)) {
      c.gear.rotation.y += c.spin * dt;
      if (c.ring.visible) c.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.04);
    }
    this.rings.forEach((r, i) => { r.rotation.z += r.userData.speed * dt * (i % 2 ? -1 : 1); });
    this.astrolabe.children[0].rotation.y += dt * 0.3;
    this.updateFog(t);

    const v = this.view;
    this.camera.position.set(v.target.x, Math.sin(v.pitch) * v.dist, v.target.z + Math.cos(v.pitch) * v.dist);
    this.camera.lookAt(v.target);
    this.sun.position.set(v.target.x + 40, 70, v.target.z + 30);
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
      if (l.kind === 'loc') show = visible && (far < 120 || l.id === this.current);
      if (l.kind === 'site') show = visible && far > 55 && far < 190;
      if (l.kind === 'region') show = visible && (l.unlocked ? far > 70 : far > 45);
      l.el.style.display = show ? '' : 'none';
      if (show) l.el.style.transform = `translate(-50%, -100%) translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`;
    }
  }
}

// ── castle designs (voxel coords: x/z centred on 0, y up) ────
function buildCastleVoxels({ style, stone, roof }) {
  const v = new Map();
  const put = (x, y, z, c) => v.set(`${x},${y},${z}`, [x, y, z, c]);
  const fill = (x0, y0, z0, w, h, d, c) => {
    for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) for (let z = z0; z < z0 + d; z++) put(x, y, z, c);
  };
  const ring = (r, h, c, gate = true) => {
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
      if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
      if (gate && z === r && Math.abs(x) <= 0) { put(x, h - 1, z, c); continue; }
      for (let y = 0; y < h; y++) put(x, y, z, c);
      if ((x + z) % 2 === 0) put(x, h, z, c);
    }
  };
  const tower = (x, z, h, c, cap, s = 1) => {
    fill(x, 0, z, s, h, s, c);
    if (cap) { fill(x, h, z, s, 1, s, cap); if (s === 1) put(x, h + 1, z, cap); else fill(x, h + 1, z, 1, 1, 1, cap); }
  };
  const dark = '#2b2a2e';
  switch (style) {
    case 'capital':
      ring(5, 3, stone);
      for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) tower(x, z, 5, stone, roof);
      fill(-2, 0, -3, 4, 7, 4, '#b04a3a');               // the Red Keep
      fill(-1, 7, -2, 2, 2, 2, roof);
      tower(-4, -3, 8, '#b04a3a', roof);
      tower(2, 1, 4, stone, '#d9c27a', 2);                 // great sept
      put(2, 6, 1, '#e8d48a');
      fill(-3, 0, 2, 2, 2, 2, stone); fill(-3, 2, 2, 2, 1, 2, roof);
      break;
    case 'basalt':
      fill(-1, 0, -1, 3, 10, 3, stone);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(x, 10, z, roof);
      put(0, 11, 0, roof);
      tower(-4, 1, 7, stone, roof);
      tower(4, -1, 8, stone, roof);
      fill(-4, 0, 0, 9, 2, 1, stone);
      fill(-2, 0, 3, 5, 3, 1, dark);
      put(-2, 3, 3, dark); put(2, 3, 3, dark);
      break;
    case 'port':
      ring(4, 2, stone);
      fill(3, 0, -4, 1, 9, 1, '#e7e1d2');
      put(3, 9, -4, '#ffd27a'); put(3, 10, -4, roof);
      for (const [x, z] of [[-2, -2], [0, 1], [-2, 1]]) { fill(x, 0, z, 2, 2, 2, '#c9b996'); fill(x, 2, z, 2, 1, 2, roof); }
      tower(1, -2, 5, stone, roof);
      break;
    case 'keep':
      ring(4, 2, stone);
      fill(-2, 0, -2, 4, 5, 4, stone);
      fill(-1, 5, -1, 2, 1, 2, roof);
      for (const [x, z] of [[-2, -2], [1, -2], [-2, 1], [1, 1]]) put(x, 5, z, stone);
      tower(3, -4, 4, stone, roof);
      break;
    case 'manor':
      fill(-3, 0, -1, 6, 3, 3, stone);
      fill(-3, 3, -1, 6, 1, 3, roof);
      fill(-3, 4, 0, 6, 1, 1, roof);
      tower(3, -1, 6, stone, roof, 2);
      fill(-4, 0, 3, 8, 1, 1, '#6e5a3a');                // fence
      fill(-4, 0, -3, 1, 1, 6, '#6e5a3a');
      break;
    case 'ruin': {
      const hs = [10, 7, 11, 6, 9];
      hs.forEach((h, i) => {
        const a = (i / 5) * TAU, x = Math.round(Math.cos(a) * 4), z = Math.round(Math.sin(a) * 4);
        fill(x, 0, z, 2, h - 1, 2, i % 2 ? stone : '#47443f');
        put(x, h - 1, z, dark); put(x + 1, h - 2, z + 1, dark);
      });
      ring(5, 2, stone, true);
      for (let i = 0; i < 10; i++) v.delete(`${-5 + i},2,5`);
      fill(-1, 0, -1, 3, 3, 3, '#3d3a36');
      break;
    }
  }
  return [...v.values()];
}
