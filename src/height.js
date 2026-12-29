import { sections, nearby, channel, halfWidth, streamEnd, arch, lift } from './plan.js';

export const extent = 18432,
  tile = 128;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export function smooth(a, b, x) {
  const v = clamp((x - a) / (b - a));
  return v * v * (3 - 2 * v);
}
export function seedRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const rand = seedRandom(372522);
const grain = Float32Array.from({ length: 65536 }, () => 2 * rand() - 1);
const sample = (i, j) => grain[(i & 255) + ((j & 255) << 8)];
export function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(i, i + 1, x),
    v = smooth(j, j + 1, z);
  return (
    (1 - v) * ((1 - u) * sample(i, j) + u * sample(i + 1, j)) +
    v * ((1 - u) * sample(i, j + 1) + u * sample(i + 1, j + 1))
  );
}
const mix = (a, b, u) => a + (b - a) * u;
const detailed = new Set();
const id = (i, j) => i + 512 * j;
for (const { path } of sections)
  for (const { x, z } of path) {
    for (const a of [-26, 26])
      for (const b of [-26, 26]) {
        detailed.add(id(Math.floor((x + a) / tile), Math.floor((z + b) / tile)));
      }
  }
export function level(i, j) {
  if (detailed.has(id(i, j))) return 2;
  const x = (i + 0.5) * tile,
    z = (j + 0.5) * tile,
    d = Math.max(Math.abs(x), Math.abs(z));
  if (d < 570) return 4;
  if (x > -900 && x < 2800 && Math.abs(z) < 1270) return 8;
  return d < 3170 ? 16 : d < 6350 ? 32 : d < 10800 ? 64 : 128;
}
// Stamp a wide, smoothly varying valley into the DEM. The fine pass below
// models the stream channel, cut stone and the different levels of the lift.
const width = 512;
function envelope(path, radius) {
  const values = new Float32Array(width * width),
    weight = new Float32Array(values.length);
  for (let k = 0; k < path.length; k += 10) {
    const { x, z, grade } = path[k];
    const a = (x + 896) / 8,
      b = (z + 1696) / 8,
      r = radius / 8;
    for (let i = Math.floor(a - r); i <= a + r; i++)
      for (let j = Math.floor(b - r); j <= b + r; j++) {
        const d = ((i - a) ** 2 + (j - b) ** 2) / (r * r);
        if (d > 1) continue;
        const idx = i + j * width,
          w = (1 - d) ** 3;
        values[idx] += w * grade;
        weight[idx] += w;
      }
  }
  for (let i = 0; i < values.length; i++) if (weight[i]) values[i] /= weight[i];
  return (x, z, h) => {
    const a = (x + 896) / 8,
      b = (z + 1696) / 8,
      i = Math.floor(a),
      j = Math.floor(b);
    if (i < 0 || j < 0 || i >= width - 1 || j >= width - 1) return h;
    const k = i + j * width;
    const read = (p) => mix(h, values[p] - 16, smooth(0, 10.5, weight[p]) * 0.91);
    return mix(
      mix(read(k), read(k + 1), a - i),
      mix(read(k + width), read(k + width + 1), a - i),
      b - j,
    );
  };
}
const basin = envelope(sections[0].path, 204),
  plateau = envelope(sections[1].path.slice(70), 156);
export function createHeight(data) {
  const dem = new Int16Array(data);
  if (dem.length !== 1537 ** 2) throw new Error('Unexpected terrain.bin length');
  function raw(x, z) {
    const a = clamp(768 + x / 24, 0, 1536),
      b = clamp(768 + z / 24, 0, 1536);
    const i = Math.min(1535, Math.floor(a)),
      j = Math.min(1535, Math.floor(b)),
      k = i + j * 1537;
    return (
      0.25 * mix(mix(dem[k], dem[k + 1], a - i), mix(dem[k + 1537], dem[k + 1538], a - i), b - j)
    );
  }
  function height(x, z) {
    let h = raw(x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) > 3550) return h;
    const rough =
      noise(x / 21, z / 17) * 5.6 + noise(x / 7, z / 6) * 2.1 + noise(x / 3, z / 2.8) * 0.61;
    h = basin(x, z, plateau(x, z, h)) + rough;
    let p = nearby(x, z);
    if (p?.zone === 'branch' && p.s < 24) p = nearby(x, z, 'stream');
    if (p) {
      let y = p.y - 0.67;
      if (p.zone === 'stream' && p.s < streamEnd + 12) {
        const bank = Math.abs(p.lateral - channel(p.s)) - halfWidth(p.s);
        y -= (1 - smooth(-0.35, 2.4, bank)) * (2.2 + noise(x / 5, z / 5) * 0.51);
        h = mix(y, h, smooth(p.lateral > 0 ? 23 : 5, 49, p.d));
      } else h = mix(y, h, smooth(5, 49, p.d));
    }
    // The skywalk is supported by steel trusses over a 326 m drop.
    if (Math.abs(x - lift.x) < 100 && z < -540 && z > -725) {
      const w =
        (1 - smooth(20, 90, Math.abs(x - lift.x))) *
        (1 - smooth(-620, -540, z)) *
        smooth(-723, -701, z);
      h = mix(h, Math.min(h, lift.low - 1.2 + Math.min(0, rough)), w);
    }
    if (Math.abs(x - arch.x) < 54 && Math.abs(z - arch.z) < 125) {
      const w =
        (1 - smooth(16, 46, Math.abs(x - arch.x))) * (1 - smooth(58, 125, Math.abs(z - arch.z)));
      h = mix(h, Math.min(h, -248 + rough * 3), w);
    }
    // The cap rock and sheer shaft add the remaining 150 m of relief.
    if (Math.abs(x) < 94 && Math.abs(z) < 94)
      h = mix(-79 + rough, h, smooth(8, 94, Math.hypot(x, z)));
    return h;
  }
  return { height, raw };
}
export function walkwayHeight(x, z) {
  const p = nearby(x, z);
  return p && p.d < p.w + 0.08 ? p.y : null;
}
