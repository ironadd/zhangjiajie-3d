import { canopy as crown, crownMaterial } from './canopy.js';
import * as T from 'three';
import { noise, seedRandom } from './height.js';
import { levelAt } from './terrain.js';
import {
  nearby,
  sections,
  channel,
  halfWidth,
  streamEnd,
  arch,
  lift,
  place,
  valley,
} from './plan.js';
import { TAU } from './geometry.js';

// Generate dense clusters of leaves. No photograph is embedded in the canopy.
function leafMap(sprig = false) {
  if (typeof document === 'undefined') return null;
  const image = document.createElement('canvas');
  image.width = image.height = 512;
  const ctx = image.getContext('2d'),
    rand = seedRandom(sprig ? 136 : 261);
  const fans = sprig ? 41 : 96;
  for (let i = 0; i < fans; i++) {
    const a = i * 2.39996,
      r = Math.sqrt(rand());
    const u = 251 + 190 * r * Math.cos(a),
      v = 246 + 173 * r * Math.sin(a);
    const t = i / fans;
    if (i < 25) {
      ctx.beginPath();
      ctx.moveTo(256, 480);
      ctx.quadraticCurveTo(252, 350, u, v);
      ctx.lineWidth = 4.6 * (1 - t);
      ctx.strokeStyle = '#564733';
      ctx.stroke();
    }
    const radius = (31 + rand() * 52) * (1 - 0.23 * r);
    const hue = (sprig ? 131 : 78) + rand() * 29;
    for (let j = 0; j < 154; j++) {
      const angle = j * 2.39996,
        b = radius * Math.sqrt(rand());
      const dx = b * Math.cos(angle),
        dy = (sprig ? 0.54 : 1) * b * Math.sin(angle);
      const tone = 17 + 23 * t + 11 * rand() - dy * 0.18 + (v < 214 ? 5 : 0);
      ctx.fillStyle = 'hsl(' + hue + ', ' + (27 + rand() * 30) + '%, ' + tone + '%)';
      ctx.beginPath();
      ctx.ellipse(u + dx, v + dy, 4 + rand() * 9, 2 + rand() * 3, angle, 0, TAU);
      ctx.fill();
    }
  }
  const map = new T.CanvasTexture(image);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
// Three intersecting, slightly bowed sprays. Radial normals preserve the
// foliage's spherical lighting as the visitor moves around an outcrop.
function canopy() {
  const g = new T.BufferGeometry(),
    p = [],
    n = [],
    uv = [],
    index = [];
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3,
      c = Math.cos(a),
      s = Math.sin(a),
      b = p.length / 3;
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const u = i - 0.5,
          v = j - 0.5;
        const x = k === 2 ? u : c * u,
          y = k === 2 ? 0.09 + v * 0.33 : v,
          z = k === 2 ? v : s * u;
        p.push(x, y, z);
        n.push(...new T.Vector3(x, y + 0.23, z).normalize().toArray());
        uv.push(i, j);
      }
    index.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
const canopies = new WeakMap();
export function vegetation(scene, height, g, m, obstacles) {
  const rows = [];
  canopies.set(scene, rows);
  const rand = seedRandom(2203),
    twigs = seedRandom(6201);
  const foliage = leafMap(false);
  const sprays = new T.MeshStandardMaterial({
    name: '复叶 · 叶缘',
    color: 0x9aaf76,
    map: foliage,
    alphaTest: 0.59,
    roughness: 0.96,
    side: T.DoubleSide,
  });
  // A second canopy layer belongs to the individual branch tips. The
  // solid interiors and irregular leaf margins share the same attachment.
  function tuft(X, Y, Z, r, conifer) {
    const w = r * (1 + twigs() * 0.51),
      h = r * (conifer ? 0.39 : 0.86);
    clump(X, Y, Z, w * 1.36, h * 1.04, w * 1.26, conifer, 1.1 + twigs() * 0.51);
    for (let j = 0; j < 3; j++) {
      const angle = j * 2.097 + twigs() * 0.43,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const depth = h * 0.49 + twigs() * h * 0.27,
        L = w * (0.51 + twigs() * 0.41);
      const a = [X - L * c, Y - depth * 0.31, Z - L * s],
        b = [X + L * c, Y - depth * 0.31, Z + L * s];
      const up = (q) => [q[0] + s * L * 0.43, q[1] + depth, q[2] - c * L * 0.43];
      g.quad(sprays, a, b, up(b), up(a));
    }
  }

  function clump(x, y, z, w, h, d = w, conifer = false, tone = 1) {
    rows.push({ x, y, z, w, h, d, conifer, tone, angle: rand() * TAU });
  }
  function tree(x, y, z, H, conifer = false, rooted = false) {
    const detailed = rooted === 'rock' || rooted === 'shore';
    const w = H * (conifer ? 0.89 : 0.92),
      a = TAU * rand();
    const L = H * (0.05 + 0.13 * rand());
    const top = [x + L * Math.cos(a), y + H * 0.87, z + L * Math.sin(a)];
    const trunk = [
      [x, y - 0.55, z],
      [x - L * 0.3, y + 0.33 * H, z + L * 0.18],
      [x + 0.56 * L * Math.cos(a), y + 0.54 * H, z + 0.42 * L * Math.sin(a)],
      top,
    ];
    const b = H * (detailed ? 0.023 : 0.027);
    g.tube(m.pine, trunk, [b * 1.5, b, b * 0.77, b * 0.18], rooted ? 7 : 5);
    const count = detailed ? 9 : rooted ? 7 : 5;
    for (let j = 0; j < count; j++) {
      const u = j / (count - 1),
        direction = a + j * 2.39996 + rand() * 0.44;
      const radius = w * (0.27 + 0.13 * rand()) * (1 - 0.64 * u);
      const p = [
        x + radius * Math.cos(direction) + u * (top[0] - x),
        y + H * (0.54 + 0.33 * u),
        z + radius * Math.sin(direction) + u * (top[2] - z),
      ];
      const start = trunk[u < 0.4 ? 1 : 2];
      g.tube(
        m.pineLight,
        [
          start,
          [
            0.44 * start[0] + 0.56 * p[0],
            0.65 * start[1] + 0.35 * p[1],
            0.44 * start[2] + 0.56 * p[2],
          ],
          p,
        ],
        [b * 0.48, b * 0.32, 0.012],
        4,
      );
      if (detailed) {
        const r = H * (conifer ? 0.127 : 0.166);
        for (let k = 0; k < 4; k++) {
          const theta = direction + k * 1.571 + twigs() * 0.47;
          const tip = [
            p[0] + r * Math.cos(theta),
            p[1] + r * (0.18 + 0.6 * twigs()),
            p[2] + r * Math.sin(theta),
          ];
          const elbow = [
            p[0] + r * 0.53 * Math.cos(theta),
            p[1] + r * 0.08,
            p[2] + r * 0.37 * Math.sin(theta),
          ];
          g.tube(m.sap, [p, elbow, tip], [b * 0.24, b * 0.16, 0.011], 4);
          tuft(...tip, r * (0.87 + 0.62 * twigs()), conifer);
        }
      } else
        clump(
          ...p,
          w * (0.39 + rand() * 0.15),
          H * (conifer ? 0.16 : 0.31),
          w * 0.49,
          conifer,
          0.95 + 0.29 * u,
        );
    }
    if (rooted && rooted !== 'rock') {
      for (let j = 0; j < 5; j++) {
        const angle = a + j * 1.2566,
          c = Math.cos(angle),
          s = Math.sin(angle);
        const root = [[x, y + b * 1.8, z]];
        for (const d of [0.38, 0.9, 1.48]) {
          const X = x + d * c,
            Z = z + d * s,
            Y = levelAt(X, Z, height);
          root.push([X, Y + (d > 1 ? -0.13 : 0.038), Z]);
        }
        g.tube(m.pine, root, [b * 0.9, b * 0.49, b * 0.27, 0.025], 5);
      }
      obstacles.push([x - b, z - b, x + b, z + b, y + H * 0.65]);
    }
  }
  return {
    tree,
    clump,
    understory() {
      // Along the creek, preserve an open central corridor and plant both
      // banks in tiers. Roots follow individual terrain triangles.
      const bank = seedRandom(1131);
      for (const stop of ['meeting', 'pool', 'library', 'grove', 'fork', 'shoal', 'watergate']) {
        const first = valley.stops[stop];
        for (let i = Math.max(first - 23, 0); i < first + 64; i += 5 + Math.floor(bank() * 5)) {
          const p = valley.path[i];
          for (const side of [-1, 1]) {
            const offset =
              side < 0 ? -4.5 - bank() * 5.1 : channel(p.s) + halfWidth(p.s) + 2.36 + bank() * 2.81;
            const [x, , z] = place(p, offset);
            const n = nearby(x, z);
            if (n?.d < 4.32 || n?.zone !== 'stream' || Math.abs(p.s - valley.at.fork.s) < 6)
              continue;
            const y = levelAt(x, z, height);
            if (Math.abs(y - p.y) > 4.8) continue;
            tree(x, y, z, 5.4 + bank() * 6.7, false, 'shore');
            for (let j = 0; j < 4; j++) {
              const u = x + bank() * 2 - 1,
                v = z + bank() * 2 - 1;
              tuft(u, levelAt(u, v, height) + 0.29, v, 0.45 + bank() * 0.83, false);
            }
          }
        }
        g.flush('金鞭溪 · 湿生林');
      }
      // Build the detailed trunks only where the visitor can get close.
      for (const { path, zone } of sections) {
        for (let i = 1; i < path.length; i += 6 + Math.floor(20 * rand())) {
          const p = path[i],
            stream = zone === 'stream',
            side = stream && rand() < 0.46 ? 1 : -1;
          let d = 4.7 + 1.8 * rand();
          if (stream && side > 0 && p.s < streamEnd)
            d = channel(p.s) + halfWidth(p.s) + 2 + 2 * rand();
          if (!stream && rand() < 0.19) d = -d;
          const [x, , z] = place(p, d * side);
          if (
            stream &&
            ['meeting', 'pool', 'library', 'grove', 'fork', 'shoal', 'watergate'].some(
              (name) => Math.abs(p.s - valley.at[name].s) < 51,
            )
          )
            continue;
          if (
            (Math.abs(x - lift.x) < 46 && z < -571) ||
            x < arch.x + 96 ||
            (Math.abs(x) < 335 && z < 0 && z > -255 && side * d < 0)
          )
            continue;
          if ((nearby(x, z)?.d ?? 50) < 4.35) continue;
          const y = levelAt(x, z, height);
          if (Math.abs(y - p.y) > 5.5) continue;
          if (rand() < 0.66) tree(x, y, z, 4.5 + rand() * 7, !stream && rand() < 0.62, true);
          else clump(x, y + 2.6, z, 6, 6.4);
        }
        g.flush('林下 · 根系与枝干');
      }
    },
  };
}
export function addFlora(scene, height) {
  const rows = canopies.get(scene) ?? [],
    rand = seedRandom(1232);
  const leafSprays = canopy(),
    mat = crownMaterial();
  const materials = [false, true].map(
    (sprig) =>
      new T.MeshLambertMaterial({
        name: sprig ? '崖松' : '栎林',
        map: leafMap(sprig),
        side: T.DoubleSide,
        alphaTest: 0.48,
        emissive: 0x081204,
      }),
  );
  function plant(x, z, h, w) {
    if (
      (Math.abs(x - lift.x) < 29 && z < -580) ||
      (x < -308 && x > -494 && Math.abs(z - arch.z) < 73)
    )
      return;
    const p = nearby(x, z);
    if (
      p &&
      (p.d < Math.max(4.2, 0.65 * w + 1.9) ||
        (p.zone === 'stream' &&
          p.s < streamEnd &&
          Math.abs(p.lateral - channel(p.s)) < halfWidth(p.s) + 0.95))
    )
      return;
    if ((z < 0 && z > -147 && Math.abs(x) < 58) || Math.hypot(x, z) < 66) return;
    const y = levelAt(x, z, height);
    if (p?.zone === 'stream' && p.s < streamEnd && p.d < 30) {
      const nearStop = ['meeting', 'pool', 'library', 'grove', 'fork', 'shoal', 'watergate'].some(
        (name) => Math.abs(p.s - valley.at[name].s) < 64,
      );
      h *= nearStop ? 0.102 : 0.36;
      w *= nearStop ? 0.36 : 0.69;
    } else if (Math.hypot(x, z) < 340) {
      h *= 0.42;
      w *= 0.54;
    }
    rows.push({
      x,
      y: y + h * 0.28,
      z,
      w,
      h,
      d: w,
      conifer: rand() < 0.23,
      tone: 0.62 + 0.36 * rand(),
      angle: rand() * TAU,
    });
  }
  // Riparian strips, fern-like clumps, and the patchy dark crowns between towers.
  for (const { path, zone } of sections) {
    for (let j = 0; j < path.length; j += 2) {
      const p = path[j],
        stream = zone === 'stream' && p.s < streamEnd;
      for (const dir of [-1, 1]) {
        const dist =
          dir < 0 || !stream ? 5 + rand() * 21 : channel(p.s) + halfWidth(p.s) + rand() * 14 + 1;
        const [x, , z] = place(p, dir * dist);
        plant(x, z, 4 + rand() * 13, 4 + rand() * 9);
        if (
          (p.zone === 'branch' && p.s < 32) ||
          (p.zone === 'summit' && (p.s < 77 || p.x < -336)) ||
          (Math.abs(p.x - lift.x) < 22 && p.z < -575)
        )
          continue;
        const [u, , v] = place(p, dir * (2.2 + rand() * 0.9));
        if (nearby(u, v)?.d < 2.25) continue;
        const y = levelAt(u, v, height),
          h = 0.52 + 1.42 * rand();
        rows.push({
          x: u,
          z: v,
          y: y + h * 0.35,
          w: 1.82,
          h,
          d: 1.73,
          conifer: false,
          tone: 0.88 + rand() * 0.31,
          angle: rand() * TAU,
        });
      }
    }
  }
  for (let i = 0; i < 21600; i++) {
    const x = -1089 + rand() * 3980,
      z = -1340 + rand() * 2750;
    if (noise(x / 107, z / 83) + rand() * 0.6 < -0.16) continue;
    plant(x, z, 8 + rand() * 19, 11 + rand() * 18);
  }
  const visible = [],
    groups = new Map(),
    obj = new T.Object3D(),
    tint = new T.Color();
  for (const row of rows) {
    const p = nearby(row.x, row.z);
    if (
      p &&
      p.d < 0.71 * Math.max(row.w, row.d) + 1.22 &&
      row.y - 0.56 * row.h < p.y + 2.15 &&
      row.y + 0.59 * row.h > p.y + 0.11
    )
      continue;
    const key = [Math.floor(row.x / 480), Math.floor(row.z / 480), +row.conifer].join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  for (const cluster of groups.values()) {
    const m = materials[+cluster[0].conifer];
    const inst = new T.InstancedMesh(
      crown(cluster.length + 994, cluster[0].conifer),
      mat,
      cluster.length,
    );
    inst.name = m.name;
    inst.userData.flora = true;
    inst.receiveShadow = true;
    for (let i = 0; i < cluster.length; i++) {
      const { x, y, z, w, h, d, angle, tone } = cluster[i];
      obj.position.set(x, y, z);
      obj.rotation.y = angle;
      obj.scale.set(w, h, d);
      obj.updateMatrix();
      inst.setMatrixAt(i, obj.matrix);
      tint
        .setRGB(0.54 + rand() * 0.36, 0.67 + rand() * 0.22, 0.64 + rand() * 0.33)
        .multiplyScalar(tone);
      inst.setColorAt(i, tint);
    }
    scene.add(inst);
    // Close leaves soften the outer silhouette in WebGL. The packed GLB
    // preserves the solid crown beneath them, avoiding alpha sorting.
    if (typeof window !== 'undefined') {
      const leaves = new T.InstancedMesh(leafSprays, m, cluster.length);
      leaves.instanceMatrix = inst.instanceMatrix;
      leaves.instanceColor = inst.instanceColor;
      visible.push({ inst, leaves });
      leaves.name = m.name + ' · 叶簇';
      leaves.receiveShadow = true;
      scene.add(leaves);
    }
  }
  canopies.delete(scene);
  const season = (snow) => {
    mat.color.set(snow ? 0xadc2bb : 0x4b6a32);
    materials.forEach((m) => m.color.set(snow ? 0x909e98 : 0xffffff));
  };
  season.focus = (position, high) => {
    for (const { inst, leaves } of visible) {
      if (!inst.boundingSphere) inst.computeBoundingSphere();
      const d = position.distanceTo(inst.boundingSphere.center);
      inst.visible = d < (high ? 1120 : 685);
      leaves.visible = d < (high ? 2750 : 1920);
    }
  };
  return season;
}
