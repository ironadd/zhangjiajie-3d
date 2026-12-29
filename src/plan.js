import { CatmullRomCurve3, Vector3 } from 'three';

// Local metres. +X points east, +Z south. Stations are authored to keep the
// route continuous; the curve is not a survey or a GPS track.
export const lift = { x: 2327, z: -665, low: -512, high: -186, opening: -358 };
export const arch = { x: -414, z: -124, y: -32 };
const lower = [
  [311, -432, 965, 'meeting', '千里相会'],
  [369, -437, 904],
  [413, -441, 826, 'pool', '紫草潭'],
  [483, -443, 804],
  [565, -446, 729],
  [657, -450, 706],
  [765, -456, 640],
  [881, -461, 622, 'library', '秀才藏书'],
  [979, -466, 575],
  [1104, -470, 566],
  [1194, -474, 518],
  [1283, -478, 512, 'grove', '楠木坪'],
  [1408, -482, 465],
  [1502, -485, 452],
  [1535, -485, 452, 'fork', '溪桥岔口'],
  [1569, -485, 452],
  [1634, -487, 419],
  [1775, -490, 392],
  [1892, -495, 381, 'shoal', '浅滩'],
  [2016, -499, 317],
  [2138, -502, 301],
  [2272, -506, 209],
  [2382, -510, 139],
  [2432, -512, 68, 'watergate', '水绕四门'],
  [2421, -512, -29],
  [2460, -512, -135],
  [2430, -512, -197],
  [2471, -512, -308, 'ravine', '林谷'],
  [2436, -512, -402],
  [2347, -512, -501],
  [2319, -512, -563],
  [2327, -512, -604, 'hall', '天梯下站'],
  [2327, -512, -639],
  [2327, -512, -661.98, 'door', '候梯厅'],
];
const upper = [
  [2327, -186, -668.02],
  [2327, -186, -686, 'walkway', '空中连廊'],
  [2327, -186, -715],
  [2327, -186, -724, 'station', '天梯上站'],
  [2281, -177, -741],
  [2214, -169, -678],
  [2084, -159, -672, 'ranks', '神兵聚会'],
  [1964, -149, -581],
  [1957, -146, -490],
  [1870, -139, -396],
  [1833, -132, -301],
  [1670, -118, -261, 'ridge', '山脊林道'],
  [1574, -108, -170],
  [1460, -99, -137],
  [1432, -95, -85],
  [1366, -88, -64, 'rim', '绝壁长廊'],
  [1290, -86, -119],
  [1201, -78, -116],
  [1146, -72, -177],
  [1101, -64, -169],
  [1031, -58, -95, 'cloud', '云径'],
  [965, -52, -96],
  [904, -45, -184],
  [787, -39, -196],
  [706, -30, -257],
  [633, -22, -254, 'garden', '后花园'],
  [589, -20, -180],
  [507, -16, -175],
  [428, -15, -242],
  [353, -11, -235],
  [273, -8, -172, 'mist', '迷魂台'],
  [202, -8, -181],
  [141, -8, -153],
  [106, -7, -157, 'twins', '连心桥'],
  [74, -7, -162],
  [40, -7, -137],
  [12, -7, -132, 'pillar', '乾坤柱观景台'],
  [-34, -7, -147],
  [-68, -8, -202],
  [-151, -14, -236],
  [-238, -19, -196],
  [-272, -24, -143, 'wall', '沿崖栈道'],
  [-300, -28, -135],
  [-335, -32, -124, 'stone', '天下第一桥入口'],
  [-375, -32, -124],
  [-414, -32, -124, 'arch', '天下第一桥'],
  [-449, -32, -124],
  [-476, -32, -124, 'prayer', '祈福台'],
];
const side = [
  [1535, -485, 452, 'fork', '溪桥岔口'],
  [1535, -485, 463, 'cross', '金鞭溪桥'],
  [1535, -485, 479],
  [1547, -484, 495],
  [1562, -481, 520],
  [1552, -476, 548],
  [1531, -470, 560],
  [1523, -470, 563, 'rest', '听溪亭'],
];

function sample(controls, zone) {
  const curve = new CatmullRomCurve3(controls.map(([x, , z]) => new Vector3(x, 0, z)));
  const path = [],
    stops = {},
    labels = [];
  let s = 0;
  for (let i = 1; i < controls.length; i++) {
    const [x, y, z, id, label] = controls[i - 1],
      dy = controls[i][1] - y;
    const point = (t) => curve.getPoint((i - 1 + t) / (controls.length - 1));
    const D = [0];
    let prev = new Vector3(x, 0, z);
    for (let j = 1; j <= 80; j++) {
      const q = point(j / 80);
      D.push(D.at(-1) + q.distanceTo(prev));
      prev = q;
    }
    if (id) {
      stops[id] = path.length;
      labels.push([label, path.length]);
    }
    const length = D.at(-1);
    const steps = Math.round(Math.abs(dy) / 0.152);
    const count = Math.max(steps, Math.ceil(length / (zone === 'stream' ? 0.99 : 0.83)));
    let t = 1;
    for (let j = 0; j < count; j++) {
      const f = j / count,
        d = f * length;
      while (D[t] < d) t++;
      const q = point((t - 1 + (d - D[t - 1]) / (D[t] - D[t - 1])) / 80);
      const h = steps ? y + (dy * Math.round(steps * f)) / steps : y;
      path.push({ x: q.x, y: h, z: q.z, s: s + d, grade: y + f * dy, zone });
    }
    s += length;
  }
  const [x, y, z, id, label] = controls.at(-1);
  stops[id] = path.length;
  labels.push([label, path.length]);
  path.push({ x, y, z, s, grade: y, zone });
  const lookups = {};
  for (const key of Object.keys(stops)) lookups[key] = path[stops[key]];
  for (let j = 0; j < path.length; j++) {
    const p = path[j],
      a = path[Math.max(j - 1, 0)],
      b = path[Math.min(j + 1, path.length - 1)];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    p.nx = (a.z - b.z) / d;
    p.nz = (b.x - a.x) / d;
    p.angle = Math.atan2(p.nx, p.nz);
    p.w = zone === 'stream' ? 1.72 : zone === 'branch' ? 1.52 : 1.61;
    if (zone === 'summit' && Math.abs(p.x - arch.x) < 34) p.w = 1.39;
    if (zone === 'summit' && p.s < 57) p.w = 1.56;
  }
  return { path, stops, labels, at: lookups, zone };
}
export const valley = sample(lower, 'stream'),
  rim = sample(upper, 'summit'),
  spur = sample(side, 'branch');
export const sections = [valley, rim, spur];
export const place = (p, lateral = 0, rise = 0) => [
  p.x + p.nx * lateral,
  p.y + rise,
  p.z + p.nz * lateral,
];
export const positions = Object.assign({}, spur.at, valley.at, rim.at);
export const streamEnd = valley.at.watergate.s + 205;
export const channel = (s) => 11.6 + 0.9 * Math.sin(s * 0.083) + 1.6 * Math.sin(s * 0.017);
export const halfWidth = (s) => 5.36 + 0.84 * Math.sin(s * 0.079) + 1.1 * Math.sin(s * 0.012);

// Multiple levels can share a plan position at the lift and footbridge.
// An index of short segments is cheaper than testing the entire river for
// every terrain vertex. All lookups are in the local XZ plane.
const grid = new Map();
const key = (i, j) => i + j * 8192;
const tile = 24;
for (const { path, zone } of sections) {
  let a = path[0];
  for (let i = 1; i < path.length; i++) {
    const b = path[i];
    if (b.s - a.s < 4.8 && i < path.length - 1) continue;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const e = { a, b, dx, dz, zone, len: Math.hypot(dx, dz) };
    for (let u = Math.floor((a.x - 56) / tile); u <= Math.floor((a.x + 56) / tile); u++) {
      for (let v = Math.floor((a.z - 56) / tile); v <= Math.floor((a.z + 56) / tile); v++) {
        const id = key(u, v);
        if (!grid.has(id)) grid.set(id, []);
        grid.get(id).push(e);
      }
    }
    a = b;
  }
}
export function nearby(x, z, zone = null) {
  const segments = grid.get(key(Math.floor(x / tile), Math.floor(z / tile)));
  if (!segments) return null;
  let best = 49 * 49,
    selected,
    u;
  for (const edge of segments) {
    if (zone && edge.zone !== zone) continue;
    const { a, dx, dz, len } = edge;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (len * len)));
    const d = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
    if (d >= best) continue;
    best = d;
    selected = edge;
    u = t;
  }
  if (!selected) return null;
  const { a, b, dx, dz, len } = selected;
  const mix = (k) => a[k] + u * (b[k] - a[k]);
  return {
    d: Math.sqrt(best),
    lateral: ((z - a.z) * dx - (x - a.x) * dz) / len,
    y: mix('grade'),
    w: mix('w'),
    s: mix('s'),
    zone: a.zone,
  };
}

function buildRoute(name, parts) {
  const walk = [],
    labels = [];
  for (const { section, start = 0, end = section?.path.length ?? 0, custom } of parts) {
    if (custom) {
      for (const [pos, label] of custom) {
        if (label) labels.push([label, walk.length]);
        walk.push(pos);
      }
      continue;
    }
    for (const [text, i] of section.labels) {
      if (i >= start && i < end) labels.push([text, walk.length + i - start]);
    }
    for (let i = start; i < end; i++) walk.push(place(section.path[i]));
  }
  const distances = [0];
  for (let i = 1; i < walk.length; i++) {
    const a = walk[i - 1],
      b = walk[i];
    distances.push(distances[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const length = distances.at(-1);
  const stops = labels.map(([text, i]) => [text, distances[i] / length]);
  const shaft = walk.findIndex(([x, y, z]) => x === lift.x && y === lift.low && z === lift.z);
  return {
    name,
    walk,
    stops,
    start: stops[0][0],
    end: stops.at(-1)[0],
    length,
    entry: shaft < 0 ? null : distances[shaft],
    exit: shaft < 0 ? null : distances[shaft] + 326,
  };
}

const crossing = {
  custom: [
    [[lift.x, lift.low, lift.z], '百龙天梯'],
    [[lift.x, lift.opening, lift.z], '出井'],
    [[lift.x, lift.high, lift.z], '抵达崖顶'],
  ],
};
export const trails = [
  buildRoute('全程 · 金鞭溪至天下第一桥', [{ section: valley }, crossing, { section: rim }]),
  buildRoute('金鞭溪 · 林间步道', [{ section: valley, end: valley.stops.watergate + 1 }]),
  buildRoute('支线 · 溪桥听水', [{ section: spur }]),
  buildRoute('百龙天梯 · 垂直穿越', [
    { section: valley, start: valley.stops.hall },
    crossing,
    { section: rim, end: rim.stops.station + 1 },
  ]),
  buildRoute('袁家界 · 峰顶长廊', [{ section: rim, start: rim.stops.station }]),
  buildRoute('精华段 · 迷魂台与石桥', [{ section: rim, start: rim.stops.mist }]),
];
