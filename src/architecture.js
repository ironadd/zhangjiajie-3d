import * as T from 'three';
import { sides } from './geometry.js';
import { arch, lift, sections, place, positions } from './plan.js';
import { seedRandom } from './height.js';
import { workshop } from './geometry.js';

const { sin, cos, abs, PI } = Math;
function plaque(g, m, name, x, y, z, w, h) {
  g.box(m.frame, x, y, z, w + 0.12, h + 0.11, 0.094);
  g.panel(m.lettering(name, 'plaque'), x, y, z + 0.049, w, h);
}
function roof(g, m, w, d, y, rise) {
  // Swept tiled eaves with raised corners, individual roll tiles and end caps.
  for (const side of sides) {
    const line = (u, v) => {
      const sweep = Math.pow(Math.abs(u * 2 - 1), 4);
      return [
        (u - 0.5) * w,
        y + rise * (1 - v) ** 1.55 + 0.31 * sweep * v ** 2,
        side * v * d * 0.5,
      ];
    };
    g.sheet(m.tile, 24, 7, (u, v) => line(side === 1 ? 1 - u : u, v), w, d * 0.5);
    const count = Math.round(w / 0.23);
    for (let i = 0; i <= count; i++) {
      const p = Array.from({ length: 6 }, (_, j) => line(i / count, j / 5));
      g.tube(i % 4 ? m.cap : m.tile, p, 0.051, 5);
    }
    g.tube(
      m.timber,
      Array.from({ length: 17 }, (_, i) => line(i / 16, 1)),
      0.106,
      7,
    );
    for (const x of sides)
      g.tube(
        m.cap,
        Array.from({ length: 8 }, (_, i) => line((x + 1) / 2, i / 7)),
        0.126,
      );
  }
  g.tube(
    m.cap,
    [
      [-w * 0.55, y + rise + 0.44, 0],
      [-w * 0.485, y + rise + 0.09, 0],
      [w * 0.485, y + rise + 0.09, 0],
      [w * 0.55, y + rise + 0.44, 0],
    ],
    0.155,
    9,
  );
}
function inn(g, m, name, w, d, H, lamps) {
  const W = w / 2,
    D = d / 2;
  for (const side of sides) {
    for (let j = 0; j <= 4; j++) {
      const x = (j / 4 - 0.5) * w;
      if (abs(x) < 1.9) continue;
      g.pillar(m.lacquer, x, H * 0.5, side * D, 0.15, 0.131, H);
      g.pillar(m.stoneRail, x, 0.19, side * D, 0.245, 0.203, 0.42);
      for (const dir of sides) {
        g.box(m.timber, x + dir * 0.24, H - 0.44, side * D, 0.82, 0.13, 0.15, dir * 0.72);
      }
    }
    g.box(m.timber, 0, H - 0.14, side * D, w + 0.8, 0.31, 0.29);
    g.box(m.timber, side * W, H - 0.14, 0, 0.28, 0.26, d + 0.65);
    g.box(m.timber, side * W, 0.55, 0, 0.43, 0.095, d - 0.3);
    g.box(m.lacquer, side * W, 0.24, 0, 0.24, 0.52, d - 0.4);
    g.box(m.timber, side * W, 1.04, 0, 0.14, 0.14, d);
    g.box(m.frame, side * W, H - 0.5, 0, 0.26, 0.39, d);
    for (let j = 0; j < d; j += 1.24)
      g.pillar(m.lacquer, side * W, 0.78, j - D, 0.049, 0.049, 0.52, 6);
    g.tube(
      m.iron,
      [
        [side * (W - 0.54), H - 0.1, D + 0.26],
        [side * (W - 0.54), H - 0.48, D + 0.26],
      ],
      0.022,
    );
    const x = side * (W - 0.54),
      z = D + 0.26;
    g.oval(lamps, x, H - 0.77, z, 0.246, 0.34, 0.246);
    for (const dir of sides) g.pillar(m.brass, x, H - 0.77 + 0.317 * dir, z, 0.144, 0.144, 0.071);
    g.pillar(m.lacquer, x, H - 1.23, z, 0.028, 0.068, 0.29);
  }
  if (w > 10) {
    for (const s of sides) {
      g.box(m.plaster, s * (W - 1), H * 0.46, 0, 2, H * 0.92, d);
      g.box(m.glass, s * (W - 1), 1.91, D + 0.05, 1.65, 1.4, 0.09);
      for (let i = 0; i < 6; i++) {
        g.box(m.frame, s * (W - 0.23 - 0.31 * i), 1.91, D + 0.12, 0.05, 1.52, 0.07);
      }
    }
  }
  roof(g, m, w + 1.84, d + 2.5, H + 0.03, 1.73);
  plaque(g, m, name, 0, H - 0.42, D + 0.22, Math.min(4.6, w * 0.49), 0.79);
}
export function boardwalk(g, m, lamps) {
  const rand = seedRandom(679);
  const knot = new T.MeshStandardMaterial({ name: '祈愿绸', color: 0xd52210, side: T.DoubleSide });
  for (const { path, zone, stops } of sections) {
    const summit = zone === 'summit',
      trail = zone === 'stream';
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1],
        q = path[i];
      const a = place(p, -p.w),
        b = place(p, p.w),
        c = place(q, q.w, p.y - q.y),
        d = place(q, -q.w, p.y - q.y);
      const deck = (zone === 'branch' && p.s < 29) || (summit && p.s < 57);
      const material = deck ? m.timber : m.paving[Math.floor(4 * rand())];
      g.quad(material, a, b, c, d, 2 * p.w, 0.82);
      if (p.y !== q.y) g.quad(m.base, d, c, place(q, q.w), place(q, -q.w), q.w * 2, 0.15);
      // Stone cheeks and an inset joint at the edge of each slab.
      for (const [A, B] of [
        [a, d],
        [c, b],
      ]) {
        const down = (v) => [v[0], v[1] - (deck ? 0.32 : 1.14), v[2]];
        g.quad(deck ? m.frame : m.base, A, B, down(B), down(A), 1, 1);
      }
      g.quad(
        deck ? m.sap : m.base,
        a,
        b,
        place(p, p.w, -0.006).map((k, j) => (j === 1 ? k : k + 0.017 * (c[j] - b[j]))),
        place(p, -p.w, -0.006).map((k, j) => (j === 1 ? k : k + 0.017 * (d[j] - a[j]))),
      );
    }
    for (const sign of sides) {
      let prev = null;
      for (let i = 0; i < path.length; i++) {
        const p = path[i],
          bridge = summit && abs(p.x - arch.x) < 43;
        const near =
          (trail && sign === 1 && abs(p.s - positions.fork.s) < 2.5) ||
          (zone === 'branch' && p.s < 2.5);
        if (near) {
          prev = null;
          continue;
        }
        const spacing = bridge ? 1.63 : trail ? 4.42 : 3.31;
        if (prev && p.s - prev.s < spacing && i < path.length - 1) continue;
        const coord = (q, y, off = 0) => place(q, sign * (q.w - 0.095 + off), y);
        const board = (summit && p.s < 61) || (trail && p.s > positions.hall.s);
        const post = board ? m.iron : m.timber;
        const v = coord(p, 1.12, 0.02 * rand());
        g.tube(post, [coord(p, -0.09), v], board ? 0.071 : 0.095, 6);
        if (prev) {
          for (const h of [0.51, 1.058])
            g.tube(post, [coord(prev, h), coord(p, h)], h > 0.6 ? 0.079 : 0.046, 6);
          if (bridge || (!trail && rand() < 0.27)) {
            g.tube(post, [coord(prev, 0.33), coord(p, 1.02)], 0.048, 5);
          }
          if (bridge) {
            // Gold padlocks and paired red ribbons along the old bridge.
            for (let j = 0; j < 9; j++) {
              const u = 0.06 + 0.102 * j,
                A = coord(prev, 0.93, -0.086),
                B = coord(p, 0.93, -0.086);
              const [x, y, z] = A.map((k, l) => k + (B[l] - k) * u);
              const roll = (rand() - 0.5) * 0.65;
              g.box(m.brass, x, y, z, 0.083, 0.12, 0.067, roll);
              g.tube(
                m.brass,
                [
                  [x - 0.031, y, z],
                  [x - 0.025, y + 0.125, z],
                  [x + 0.028, y + 0.125, z],
                  [x + 0.036, y, z],
                ],
                0.01,
                4,
              );
              for (const k of sides) {
                const xx = x + rand() * 0.12 - 0.05,
                  yy = y - 0.24 - rand() * 0.48,
                  zz = z + k * 0.046;
                g.quad(
                  k === 1 ? knot : m.lacquer,
                  [x - 0.027, y - 0.05, z],
                  [x + 0.023, y - 0.05, z],
                  [xx + 0.043, yy, zz],
                  [xx, yy, zz],
                );
              }
            }
          }
        }
        if (i % 4 === 1 && !board) {
          const [x, y, z] = coord(p, 1.15);
          g.oval(m.pineLight, x, y, z, 0.096, 0.059, 0.096, 0, 6, 3);
        }
        prev = p;
      }
    }
    for (const [id, index] of Object.entries(stops)) {
      const p = path[Math.max(0, index - 3)];
      if (
        ['door', 'walkway', 'station', 'cross', 'rest', 'hall', 'arch', 'fork', 'prayer'].includes(
          id,
        )
      )
        continue;
      const title = sections.find((w) => w.zone === zone).labels.find(([, i]) => i === index)?.[0];
      if (!title) continue;
      const forward = path[Math.min(index + 1, path.length - 1)];
      const [x, y, z] = place(p, -p.w - 0.26);
      const angle = Math.atan2(p.x - forward.x, p.z - forward.z) + 0.58;
      g.at(x, y, z, angle, () => {
        g.box(m.timber, 0, 0.32, 0, 0.104, 2.69, 0.114);
        plaque(g, m, title, 0, 1.52, 0.07, Math.min(1.31, title.length * 0.235), 0.36);
      });
    }
    g.flush(trail ? '金鞭溪 · 石板小径' : summit ? '袁家界 · 峰顶栈道' : '溪桥 · 林间支线');
  }
  for (const [id, name] of [
    ['prayer', '祈福台'],
    ['rest', '听溪亭'],
  ]) {
    const { x, y, z, angle } = positions[id];
    g.at(x, y, z, angle - PI / 2, () => {
      g.box(m.base, 0, -1.02, 0, 6.4, 1.99, 5.7);
      inn(g, m, name, 5.84, 4.7, 3.48, lamps);
    });
    g.flush(name);
  }
  // The bridge is a natural beam. Its two abutments are independent of it.
  const { x, y, z } = arch;
  g.at(x, y, z, 0, () => {
    const underside = (u, v) =>
      -4.03 -
      3.7 * Math.pow(abs(2 * u - 1), 4) +
      0.16 * sin(42 * u + 0.2 * v) +
      0.28 * sin(17 * u - 0.1 * v) +
      0.07 * sin(35 * v);
    const lip = (u, v, s) => [
      56 * u - 28,
      -0.17 + v * (underside(u, s) + 0.17),
      s * (2.37 + 0.25 * sin(u * 21 + s) + 0.25 * sin(59 * u + 0.1 * v) + 0.21 * sin(v * 18 + u)),
    ];
    for (const s of sides) {
      g.sheet(m.rock, 107, 14, (u, v) => lip(s === 1 ? 1 - u : u, v, s), 9, 1);
      g.sheet(
        m.weathered,
        107,
        4,
        (u, v) => {
          const p = lip(s === 1 ? 1 - u : u, 0, s);
          p[2] *= v;
          return p;
        },
        11,
        1,
      );
    }
    g.sheet(m.edge, 107, 8, (u, v) => [56 * u - 28, underside(u, v), 6 * v - 3], 11, 1);
  });
  // Truss footbridge over the tributary.
  const p = positions.cross;
  for (const d of sides) {
    g.box(m.frame, p.x + d * 1.12, p.y - 0.32, p.z + 2.3, 0.22, 0.41, 29);
    for (const s of [-8, 11]) g.box(m.base, p.x + d * 1.12, p.y - 2, p.z + s, 0.56, 3.36, 0.6);
  }
  g.flush('两桥 · 桥身');
}
export function elevator(scene, g, m, lamps) {
  const { x, z, low, high, opening } = lift;
  const steel = new T.MeshStandardMaterial({
    name: '天梯 · 钢梁',
    color: 0xa6b4b9,
    roughness: 0.43,
    metalness: 0.47,
  });
  const enamel = new T.MeshStandardMaterial({
    name: '天梯 · 轿厢',
    color: 0xb11b16,
    roughness: 0.3,
    metalness: 0.28,
  });
  const dark = m.iron;
  const d = high - opening,
    shaft = opening - low;
  const groups = [];
  g.at(x, 0, z, 0, () => {
    // Buttresses frame the lower portal. They shelter the shaft between
    // the two wings of the natural cliff without crossing the car rails.
    for (const s of sides) {
      g.sheet(
        m.weathered,
        17,
        36,
        (u, v) => [
          s * (2.56 + 35 * u + 1.31 * u * sin(14 * v)),
          low - 4 + v * (shaft + 4 - 5 * u + sin(11 * u) * 2),
          7.8 + 4.25 * sin(u * 8 + s) + u * 2.7 * sin(u * 32 + v * 0.94) + u * 3 * sin(21 * v + u),
        ],
        2.4,
        8.7,
      );
      g.box(m.edge, s * 3.17, low + 2.4, 6.6, 1.25, 4.9, 9);
    }
    g.sheet(
      m.rock,
      10,
      38,
      (u, v) => [
        5.54 - 11.08 * u,
        low + 4.65 + v * (shaft - 4.87),
        7.74 + (u - 0.5) * 8 + 0.57 * sin(39 * v) + 0.47 * sin(19 * u),
      ],
      1.14,
      8.7,
    );
    g.box(m.base, 0, low + 4.52, 7.4, 7.5, 0.65, 8.1);
    // A dark inner sleeve and lamps make the transition into daylight visible.
    for (const s of sides) {
      g.box(m.base, 11 * s, low + shaft * 0.5, 0, 1, shaft, 10);
      g.box(m.base, 6.27 * s, low + shaft * 0.5, 4, 8.6, shaft, 0.65);
      g.box(m.base, 6.27 * s, low + shaft * 0.5, -4, 8.6, shaft, 0.65);
    }
    g.box(m.tile, 0, low + shaft * 0.5 + 2, 4, 4.04, shaft - 4, 0.6);
    g.box(m.tile, 0, low + shaft * 0.5, -4, 4.04, shaft, 0.6);
    for (let i = 0; i < 20; i++) {
      for (const s of sides) {
        g.box(steel, 0, low + 6 + i * 7.5, s * 3.61, 5, 0.2, 0.25);
        g.box(lamps, 1.76 * s, low + 6.42 + i * 7.5, 3.37, 0.15, 0.51, 0.15);
      }
    }
    // Three separate rails per lane support the double-deck cars.
    for (const s of [-9.84, -3.28, 3.28, 9.84]) {
      for (const front of sides) {
        g.box(steel, s, low + 165, front * 3.18, 0.44, 334, 0.47);
        g.box(dark, s, low + 165, front * 2.93, 0.15, 334, 0.12);
      }
      for (let i = 0; i < 34; i++) {
        const a = opening + 5.25 * i;
        g.box(steel, s, a, 0, 0.21, 0.25, 6.44);
        g.tube(
          steel,
          [
            [s, a, -3],
            [s, a + 5.25, 3],
          ],
          0.14,
          5,
        );
        g.tube(
          steel,
          [
            [s, a, 3],
            [s, a + 5.25, -3],
          ],
          0.14,
          5,
        );
      }
    }
    for (let i = 0; i < 23; i++) {
      const y = opening + 7.85 * i;
      if (y < high - 0.45) g.box(steel, 0, y, -3.19, 20, 0.34, 0.32);
      for (const side of sides) {
        g.tube(
          steel,
          [
            [side * 9.8, y, -3.11],
            [side * 3.28, y + 7.85, -3.11],
          ],
          0.17,
          6,
        );
        g.tube(
          steel,
          [
            [side * 3.28, y, -3.11],
            [side * 9.8, y + 7.85, -3.11],
          ],
          0.17,
          6,
        );
        g.box(steel, 6.56 * side, y, 3.18, 6.57, 0.23, 0.33);
      }
    }
    for (const s of sides) g.box(m.base, s * 7.68, opening - 0.47, 0, 9, 0.77, 11);
    // Keep the central shaft open at the daylight threshold.
    for (const s of sides) g.box(steel, s * 7.8, opening + 0.27, 0, 9.7, 0.33, 11.5);
    g.box(m.glass, 0, high + 5.74, 0, 20.6, 2.7, 7.2);
    g.box(steel, 0, high + 7.16, 0, 21.1, 0.45, 7.5);
    plaque(g, m, '百龙天梯', 0, high + 5.67, 3.69, 8.92, 2.2);
    // Upper covered walkway and deck above the lower hall.
    g.box(m.base, 0, high - 0.34, -32.5, 5.7, 0.56, 60.8);
    for (const s of sides) {
      for (let j = 0; j < 13; j++) {
        const a = -3 - 4.36 * j;
        g.box(steel, 2.48 * s, high - 1.03, a, 0.23, 8.1, 0.24);
        g.tube(
          steel,
          [
            [2.48 * s, high - 4.77, a],
            [2.48 * s, high - 0.48, a - 4.36],
          ],
          0.14,
          5,
        );
      }
      g.box(steel, 2.48 * s, high - 4.97, -31.5, 0.26, 0.41, 56.7);
    }
    g.box(m.glass, 0, high + 3.11, -31.3, 5.95, 0.22, 57);
    g.box(steel, 0, high + 3.27, -31.3, 6.16, 0.18, 57);
    g.at(0, low, 60, 0, () => {
      g.box(m.base, 0, -0.64, 0, 24.65, 1.17, 19);
      inn(g, m, '百龙天梯', 19, 12, 5.4, lamps);
    });
    g.box(m.base, 0, low - 0.74, 23, 15, 1.33, 45);
  });
  g.flush('百龙天梯 · 井道与上站');
  for (const lane of [-1, 0, 1]) {
    const group = new T.Group();
    group.name = '天梯 · ' + ['西', '中央', '东'][lane + 1] + '厢';
    scene.add(group);
    groups.push(group);
    group.position.set(x + 6.56 * lane, lane === 0 ? low : lane < 0 ? high - 69 : opening + 26, z);
    const car = workshop(group);
    for (const dy of [-3.66, 0]) {
      car.box(steel, 0, dy - 0.119, 0, 5.31, 0.218, 4.59);
      for (const s of sides) {
        car.box(m.glass, 2.56 * s, dy + 1.56, 0, 0.08, 3.23, 4.41);
        car.box(enamel, 2.56 * s, dy + 0.43, 0, 0.18, 0.85, 4.47);
        for (const a of sides) {
          car.box(steel, 2.56 * s, dy + 1.56, 2.16 * a, 0.16, 3.28, 0.15);
          car.box(enamel, s * 2.21, dy + 0.43, 2.19 * a, 0.89, 0.82, 0.14);
          car.box(steel, s * 1.81, dy + 1.57, 2.19 * a, 0.09, 3.26, 0.17);
        }
        car.box(enamel, 0, dy + 3.16, s * 2.19, 5.29, 0.45, 0.2);
        car.box(lamps, 0, dy + 2.85, s * 2.15, 3.08, 0.059, 0.055);
        if (lane !== 0 || dy < 0) car.box(m.glass, 0, dy + 1.51, s * 2.13, 5.06, 2.98, 0.08);
      }
    }
    car.box(enamel, 0, 3.48, 0, 5.31, 0.41, 4.53);
    car.flush(group.name);
  }
  return {
    ride(y) {
      groups[1].position.y = y ?? low;
    },
    move(t) {
      groups[0].position.y = low + 163 + 163 * sin(t * 0.048 + 0.61);
      groups[2].position.y = low + 163 + 163 * sin(t * 0.047 - 0.37);
    },
  };
}
