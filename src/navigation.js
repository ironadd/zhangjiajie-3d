import { Vector3, MathUtils } from 'three';
import { clamp, smooth } from './height.js';

export function navigation({ height, walk, obstacles = [], walkwayHeight }) {
  const track = walk.map((p) => new Vector3(...p)),
    along = [0];
  for (let i = 1; i < track.length; i++)
    along.push(along[i - 1] + track[i].distanceTo(track[i - 1]));
  const length = along.at(-1);
  function footing(distance, out = new Vector3()) {
    const d = clamp(distance, 0, length);
    let lo = 0,
      hi = track.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (along[m] <= d) lo = m;
      else hi = m;
    }
    return out.lerpVectors(
      track[lo],
      track[hi],
      (d - along[lo]) / Math.max(1e-6, along[hi] - along[lo]),
    );
  }
  const cells = new Map();
  const id = (a, b) => a + 4096 * b;
  for (const item of obstacles) {
    const [x0, z0, x1, z1] = item;
    for (let i = Math.floor((x0 - 0.42) / 16); i <= Math.floor((x1 + 0.42) / 16); i++)
      for (let j = Math.floor((z0 - 0.42) / 16); j <= Math.floor((z1 + 0.42) / 16); j++) {
        const k = id(i, j);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(item);
      }
  }
  function clearance(x, z) {
    const platform = walkwayHeight?.(x, z);
    let y = platform ?? height(x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) < 3100) {
      for (const [x0, z0, x1, z1, top] of cells.get(id(Math.floor(x / 16), Math.floor(z / 16))) ||
        []) {
        if (x > x0 - 0.42 && x < x1 + 0.42 && z > z0 - 0.42 && z < z1 + 0.42) y = Math.max(y, top);
      }
    }
    return y + (platform == null ? 1.7 : 1.15);
  }
  function raise(p) {
    p.y = Math.max(p.y, clearance(p.x, p.z));
    return p;
  }
  function fly(from, to) {
    const distance = from.distanceTo(to),
      count = Math.min(2048, Math.max(90, Math.ceil(distance / 0.8)));
    const y = new Float32Array(count + 1),
      sample = new Vector3();
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      sample.lerpVectors(from, to, t);
      y[i] = Math.max(
        sample.y + Math.sin(t * Math.PI) * Math.min(368, distance * 0.22),
        clearance(sample.x, sample.z) + Math.sin(t * Math.PI) * 10,
      );
    }
    // Spread climbs and descents over a longer interval before smoothing.
    const slope = Math.max((distance / count) * 0.75, 0.24);
    for (let i = 1; i < count; i++) y[i] = Math.max(y[i], y[i - 1] - slope);
    for (let i = count - 1; i > 0; i--) y[i] = Math.max(y[i], y[i + 1] - slope);
    const start = y[1],
      end = y[count - 1];
    return (t, out) => {
      const u = smooth(0.08, 0.92, t),
        k = Math.min(count - 1, Math.floor(u * count));
      out.lerpVectors(from, to, u);
      out.y = MathUtils.lerp(y[k], y[k + 1], u * count - k);
      if (t < 0.2)
        out.y = Math.max(
          out.y,
          MathUtils.lerp(from.y, start, smooth(0, 0.085, t)) * (1 - smooth(0.085, 0.2, t)) +
            smooth(0.085, 0.2, t) * out.y,
        );
      if (t > 0.8)
        out.y = Math.max(
          out.y,
          MathUtils.lerp(to.y, end, smooth(0, 0.085, 1 - t)) * (1 - smooth(0.085, 0.2, 1 - t)) +
            smooth(0.085, 0.2, 1 - t) * out.y,
        );
      return raise(out);
    };
  }
  return { length, footing, raise, fly, clearance };
}
