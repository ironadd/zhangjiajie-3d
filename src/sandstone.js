import * as T from 'three';
import { seedRandom, clamp, smooth, noise } from './height.js';
import { TAU } from './geometry.js';
import { arch, sections, nearby, lift } from './plan.js';

const { cos, sin, abs, hypot } = Math;
const tracks = sections.flatMap(({ path }) => path.filter((_, i) => i % 12 === 0));
// Free sightlines along the bridge, stream, and the open side of the lift.
function reserve(x, z, r) {
  if (
    (abs(x - lift.x) < r + 44 && z < -298) ||
    (abs(x - arch.x) < r + 75 && abs(z - arch.z) < r + 141)
  )
    return true;
  if (hypot(x, z) < r + 151 || hypot(x - 100, z - 187) < r + 102) return true;
  if (abs(x - 280) < r + 45 && z > -175 && z < 113) return true;
  for (const p of tracks)
    if (
      abs(x - p.x) < r + 32 &&
      abs(z - p.z) < r + 32 &&
      hypot(x - p.x, z - p.z) < r + (p.zone === 'stream' ? 29 : 7)
    )
      return true;
  return false;
}
function tint(geo) {
  const { position: p, normal: n } = geo.attributes,
    c = new Uint8Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      ny = n.getY(i);
    const wet = noise(x * 0.17 + z * 0.091, y * 0.012 + z * 0.041);
    const sand = noise((x + z) * 0.017, y * 0.184);
    const moss =
      smooth(0.14, 0.65, ny + wet * 0.28) * smooth(-0.45, 0.28, wet + noise(z * 0.11, x * 0.14));
    const shade = clamp(
      0.75 +
        0.14 * sand +
        0.17 * wet +
        0.12 * noise(x / 29, z / 21) +
        0.095 * ny +
        0.065 * noise(x * 0.43, z * 0.52),
      0.31,
      1,
    );
    c[4 * i] = 255 * shade * (1 - 0.66 * moss);
    c[4 * i + 1] = 251 * shade * (1 - 0.37 * moss);
    c[4 * i + 2] = 241 * shade * (1 - 0.69 * moss);
    c[4 * i + 3] = 255;
  }
  geo.setAttribute('color', new T.Uint8BufferAttribute(c, 4, true));
}
export function pillars(g, m, height, forest, obstacles) {
  const rand = seedRandom(144995),
    towers = [];
  const materials = [m.rock, m.edge, m.weathered].map((mat) => {
    const t = mat.clone();
    t.vertexColors = true;
    return t;
  });
  // Irregular joint-bounded cross sections, locally undercut ledges, and
  // angular weathering make neighbouring towers share the same bedding.
  function column(x, z, rx, rz, top, kind = 'normal', detail = 0, angle = rand() * TAU) {
    const hero = kind === 'pillar',
      well = kind === 'lift',
      pier = kind === 'pier',
      base = kind === 'foot';
    const sides = hero ? 72 : detail === 2 ? 40 : detail ? 26 : 14;
    const steps = hero ? 114 : pier ? 127 : detail === 2 ? 56 : detail ? 32 : 16;
    const ca = cos(angle),
      sa = sin(angle),
      seed = rand() * 61;
    const drift = kind === 'normal' || kind === 'group';
    const taper = drift ? 0.23 + 0.21 * cos(seed) : 0;
    const skew = drift ? 0.41 : 0.16;
    const leanX = (rand() - 0.5) * skew * 2,
      leanZ = (rand() - 0.5) * skew * 2;
    const center = height(x, z);
    // The exposed pedestal is continuous with the rock beneath the shaft.
    const start = hero
      ? -86
      : Math.min(center - 5, top - (pier ? 242 : well ? 328 : base ? 213 : 62));
    const ground = [];
    const spec = [];
    for (let i = 0; i < sides; i++) {
      const a = (TAU * i) / sides;
      const r = 1 / Math.pow(abs(cos(a)) ** 4.4 + abs(sin(a)) ** 4.4, 1 / 4.4);
      const d =
        1 +
        0.079 * cos(3 * a + seed) +
        0.053 * sin(6 * a - 2.4 * seed) +
        0.037 * sin(9 * a + seed) +
        0.056 * (rand() - 0.5);
      spec.push([d * r * sin(a), d * r * cos(a), a, rand() - 0.5]);
    }
    const size = Math.max(rx, rz);
    function ring(i, u) {
      const [a, b, t, joint] = spec[i % sides];
      let radius = 0.89 + 0.24 * (1 - u) ** 3 + 0.036 * sin(u * 8.8 + seed);
      if (hero)
        radius =
          0.74 +
          0.13 * smooth(0.57, 0.8, u) -
          0.115 * smooth(0.12, 0.43, u) +
          0.39 * (1 - u) ** 3 +
          0.05 * cos(u * 16);
      if (drift) {
        const bench = smooth(0.41 + 0.2 * cos(seed), 0.58 + 0.2 * cos(seed), u);
        radius += taper * (0.56 - 1.18 * u) + 0.13 * cos(seed) * bench;
        radius += 0.28 * (1 - smooth(0.05, 0.32, u)) + 0.07 * sin(u * 13 + seed);
      }
      if (pier) radius = 0.965 + 0.06 * cos(7 * u) + 0.027 * sin(u * 109) + 0.018 * cos(u * 152);
      if (well) radius = 0.87 + 0.046 * sin(11 * u);
      if (base) radius = 0.68 + 0.59 * (1 - u) ** 2;
      const ledge =
        sin(21 * u + seed + cos(t * 3.0 + u * 6) * 0.33) +
        0.38 * sin(u * 67 + seed) +
        0.45 * sin(u * 121 - 1);
      let local =
        radius +
        0.043 * ledge +
        joint * 0.07 +
        0.055 * noise(3.3 * a + seed + u, 2.1 * b - 5 * u) +
        0.02 * sin(16 * t + u * 7 + seed);
      if (hero) {
        // Parallel dark joints and the narrow waist under the upper ledges.
        local -= 0.091 * Math.exp(-((u - 0.65) ** 2) / 0.0007);
        local += 0.05 * sin(5 * t + u * 7) * smooth(0.72, 0.94, u);
        local += 0.065 * smooth(0.78, 0.94, u) - 0.09 * smooth(0.974, 1, u);
      } else if (!pier) local -= 0.119 * smooth(0.915, 1, u);
      const dx = rx * (a * local + leanX * (u - 0.49)),
        dz = rz * (b * local + leanZ * (u - 0.49));
      const X = x + dx * ca + dz * sa,
        Z = z - dx * sa + dz * ca;
      const crown =
        (pier ? 0.06 : drift ? Math.min(13, size * 0.48) : Math.min(4.7, size * 0.16)) *
        (0.76 - 0.47 * cos(t * 3 + seed) - 0.44 * sin(t * 5 + seed) - joint * 0.39);
      const rough = sin(2 * t - 0.51) * 0.97 + noise(seed + a * 3, b * 4 + u * 11) * 1.13;
      const Y = Math.min(
        top - (pier ? 0.085 : 0.24),
        start + (top - start) * u + rough * sin(u * Math.PI) - crown * u ** 12,
      );
      return [X, Y, Z];
    }
    let radius = 0,
      minimum = Infinity;
    for (let i = 0; i < sides; i++) {
      const pt = ring(i, 0);
      const y = height(pt[0], pt[2]);
      minimum = Math.min(minimum, y);
      // A dedicated skirt is sunk below the terrain at each angular sample.
      ground.push([pt[0], Math.min(start - 4, y - 12), pt[2]]);
    }
    if (center > top - 16 && !hero && !pier && !well && !base) return;
    const mat = hero || pier ? materials[0] : materials[rand() < 0.61 ? 0 : rand() < 0.43 ? 1 : 2];
    const caps = spec.map((_, i) => ring(i, 1));
    const uvWidth = Math.max(
      2,
      Math.round(((rx + rz) * Math.PI) / (pier ? 9.2 : hero ? 16.5 : 23)),
    );
    const uvHeight = Math.max(1, (top - start) / (pier ? 13.4 : hero ? 16 : 22));
    g.sheet(
      mat,
      sides,
      steps + 1,
      (u, v, i, j) => {
        if (!j) return ground[i % sides];
        const point = ring(i, (j - 1) / steps);
        radius = Math.max(radius, hypot(point[0] - x, point[2] - z));
        return point;
      },
      uvWidth,
      uvHeight,
    );
    g.sheet(
      mat,
      sides,
      3,
      (u, v, i) => {
        const [X, Y, Z] = caps[i % sides];
        return [X + (x - X) * v, Y + (top - Y) * v, Z + (z - Z) * v];
      },
      uvWidth,
      Math.max(1, size / 19),
    );
    towers.push({ x, z, top, radius, kind, minimum, ground });
    // Route-adjacent abutments are below deck. Keep the approach corridor clear.
    if (!pier && !well && !base && Math.max(abs(x), abs(z)) < 3000) {
      const half = radius * 0.8;
      obstacles.push([x - half, z - half, x + half, z + half, top + 2]);
    }
    // Near piers grow a dense fringe of pines on the southern rock lip.
    if (pier) {
      for (let i = 0; i < 8; i++) {
        const [a, h, b] = caps[(i * 3 + 28) % sides];
        if (abs(b - arch.z) < 7) continue;
        forest.tree(a, h - 0.26, b, 5.16 + ((i * 9) % 6), true, 'rock');
      }
      for (let i = 0; i < 25; i++) {
        const [a, b, c] = ring((i * 13 + 4) % sides, (steps - 1 - ((i * 7) % 39)) / steps);
        if (abs(c - arch.z) < 6 || c < arch.z) continue;
        forest.tree(a, b - 0.36, c, 3.8 + ((i * 7) % 5), true, 'rock');
      }
    }
    // Each root coincides with a vertex on the ledge or on its sloping cap.
    if (!base) {
      for (let i = 0; i < sides; i += detail ? 1 : 2) {
        const [X, Y, Z] = caps[i];
        const t = rand() * 0.86;
        const a = X + (x - X) * t,
          b = Z + (z - Z) * t,
          h = Y + (top - Y) * t;
        const H = 2.7 + rand() * Math.min(10, size * 0.57);
        if ((pier && abs(b - arch.z) < 4.5) || (well && abs(a - lift.x) < 14)) continue;
        if ((hero && i % 7 === 0) || (detail === 2 && i % 14 === 0) || (pier && i % 3 === 0))
          forest.tree(a, h - 0.32, b, H + 0.8, true, 'rock');
        const shrub = detail === 2 ? H * 0.44 : H;
        forest.clump(
          a,
          h + 0.18 * shrub,
          b,
          shrub * 1.59,
          shrub * 0.84,
          shrub * 1.55,
          rand() < 0.45,
        );
      }
    }
    for (let i = 0; i < (hero ? 152 : detail ? 47 : 18); i++) {
      const k = Math.floor(sides * rand()),
        j = Math.floor((0.032 + 0.944 * rand()) * steps);
      const [a, b, c] = ring(k, j / steps);
      if ((nearby(a, c)?.d ?? 49) < 5 || (well && abs(a - lift.x) < 13)) continue;
      if (rand() > 0.37 && noise(a / 10, b / 25 + c / 73) < 0.15) continue;
      const H = 1.45 + rand() * (hero ? 4 : 7);
      if ((pier && i % 2 === 0) || (hero && i % 19 === 0))
        forest.tree(a, b - 0.25, c, H * 1.07, true, 'rock');
      forest.clump(
        a,
        b + 0.14 * H,
        c,
        H * 1.33,
        H * (detail === 2 ? 0.45 : 0.69),
        H * 1.14,
        rand() < 0.35,
        0.84,
      );
    }
  }
  // The freestanding shaft rises 150 m over its weathered rock pedestal.
  column(0, 0, 34, 35, -76, 'foot', 2, 0.25);
  column(0, 0, 17.8, 15.7, 74, 'pillar', 2, -0.29);
  column(-14, 1, 6, 9, -21, 'foot', 1, -0.21);
  column(8, -10, 7, 6, 18, 'foot', 1, 0.28);
  g.flush('乾坤柱 · 层理与基座', tint);
  // Split cliffs on either side of the narrow, surviving natural rock beam.
  for (const dir of [-1, 1]) {
    column(arch.x + dir * 36, arch.z, 25, 21, arch.y - 0.37, 'pier', 2, 0.06);
  }
  g.flush('天下第一桥 · 岩墩', tint);
  for (const side of [-1, 1]) {
    column(lift.x + side * 37, lift.z - 8, 19, 33, lift.high - 6 - rand() * 17, 'lift', 2, 0);
    column(lift.x + side * 68, lift.z - 26, 32, 25, lift.high + 3 - rand() * 21, 'lift', 2, 0.13);
    column(lift.x + side * 57, lift.z + 23, 19, 28, lift.high - 66 - rand() * 38, 'lift', 1, 0.27);
    obstacles.push([
      lift.x + side * 39 - 21,
      lift.z - 39,
      lift.x + side * 39 + 21,
      lift.z + 21,
      lift.high,
    ]);
  }
  g.flush('百龙天梯 · 崖壁', tint);
  const landmarks = [
    [-83, 31, 23, 26, -36],
    [-106, 39, 17, 18, -81],
    [-97, 61, 12, 13, -123],
    [-155, 143, 19, 22, -67],
    [88, 23, 19, 21, -22],
    [104, 41, 15, 12, -51],
    [138, 45, 17, 28, -105],
    [175, 91, 31, 20, -44],
    [217, 118, 16, 13, -20],
    [234, 144, 16, 17, -52],
    [192, -9, 16, 27, -55],
    [345, 4, 22, 26, -35],
    [306, 168, 28, 21, -74],
    [365, 151, 17, 18, -41],
    [-221, 76, 27, 41, -69],
    [-256, 108, 18, 21, -93],
    [-126, 17, 14, 21, -112],
    [-71, 41, 15, 16, -121],
    [-210, 123, 28, 19, -173],
    [66, 42, 14, 18, -98],
    [137, 67, 15, 16, -76],
    [117, 29, 23, 11, -126],
    [176, 115, 16, 14, -125],
    [359, 139, 22, 24, -153],
    [-147, 164, 14, 13, -149],
    [-352, 22, 19, 27, -84],
    [-568, -65, 28, 25, -36],
    [633, 60, 24, 29, -57],
    [646, 83, 27, 24, -83],
    [316, 880, 23, 17, -168],
    [285, 869, 15, 16, -142],
    [887, 547, 28, 16, -239],
    [902, 547, 19, 14, -207],
    [2069, -386, 21, 24, -217],
    [2109, -413, 12, 19, -193],
    [2148, -396, 16, 19, -225],
    [2187, -412, 19, 24, -214],
    [2222, -400, 12, 15, -247],
    [2252, -390, 21, 27, -265],
  ];
  for (const [x, z, a, b, top] of landmarks)
    column(x, z, a, b, top, 'group', hypot(x, z) < 470 ? 2 : 1);
  g.flush('袁家界 · 千峰', tint);
  // Clusters rather than a regular lattice of spires. A high DEM sample
  // already represents the rim; only the adjoining escarpments get shafts.
  for (let block = 0; block < 12; block++) {
    for (let k = 0; k < 31; k++) {
      const x = rand() * 4400 - 1320,
        z = rand() * 2670 - 1230;
      const y = height(x, z);
      if (y > -112 || reserve(x, z, 60)) continue;
      const roof = Math.min(57, y + 77 + rand() * 308);
      for (let j = 0; j < 1 + rand() * 4; j++) {
        const a = 11 + rand() * 30,
          b = a * (0.65 + 0.68 * rand()),
          r = Math.max(a, b);
        const X = x + (rand() - 0.5) * 178,
          Z = z + (rand() - 0.5) * 139;
        if (reserve(X, Z, 2.42 * r)) continue;
        const h = height(X, Z);
        if (h > roof - 59 || towers.some((q) => hypot(X - q.x, Z - q.z) < 0.51 * (r + q.radius)))
          continue;
        const top = Math.max(h + 44, roof - rand() * 137);
        const near = hypot(X, Z) < 820 || hypot(X - lift.x, Z - lift.z) < 400;
        const heading = rand() * TAU;
        column(X, Z, a, b, top, 'normal', near ? 1 : 0, heading);
        if (rand() < 0.46) {
          const side = rand() < 0.5 ? -1 : 1;
          const u = X + side * a * 0.94 * cos(heading),
            v = Z - side * a * 0.94 * sin(heading);
          if (!reserve(u, v, r * 1.73)) {
            column(
              u,
              v,
              a * 0.57,
              b * (0.5 + rand() * 0.43),
              top - (top - h) * (0.23 + 0.43 * rand()),
              'normal',
              0,
              heading + 0.22,
            );
          }
        }
      }
    }
    g.flush('武陵源 · 峰丛 ' + (block + 1), tint);
  }
  return towers;
}
