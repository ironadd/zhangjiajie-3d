import * as T from 'three';
// A solid cluster of lobed crowns for ray tracing. In path tracers, distant
// alpha cards accumulate opacity at their crossing planes.
export function canopy(seed, conifer = false) {
  const g = new T.BufferGeometry(),
    p = [],
    rgba = [],
    indices = [];
  const r = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function lobe(x, y, z, w, h, n) {
    const base = p.length / 3;
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.32 * j + r() * 0.16) * Math.PI * 2) / n;
        const d = w * (0.67 + r() * 0.49) * [0.61, 1, conifer ? 0.45 : 0.71][j];
        const light = [0.23, 0.75, 1.22][j] * (0.64 + 0.52 * r());
        rgba.push(light * 1.03, light, light * 0.81);
        p.push(
          x + d * Math.sin(t),
          y + h * ([-0.41, -0.09, 0.29][j] + 0.23 * (r() - 0.5)),
          z + d * Math.cos(t),
        );
        if (j > 0) {
          const a = base + (j - 1) * n + i,
            b = base + (j - 1) * n + ((i + 1) % n);
          indices.push(a, b, a + n, b, b + n, a + n);
        }
      }
    const top = p.length / 3;
    p.push(x + w * 0.085, y + h * 0.5, z, x, y - h * 0.55, z);
    rgba.push(1.41, 1.39, 1.03, 0.2, 0.22, 0.17);
    for (let i = 0; i < n; i++)
      indices.push(
        base + n * 2 + i,
        base + n * 2 + ((i + 1) % n),
        top,
        base + ((i + 1) % n),
        base + i,
        top + 1,
      );
  }
  lobe(0, -0.036, 0, conifer ? 0.354 : 0.359, 1, 6);
  if (!conifer)
    for (let i = 0; i < 2; i++)
      lobe(
        0.218 * Math.cos(2.73 * i),
        -0.16 + 0.28 * r(),
        0.218 * Math.sin(2.73 * i),
        0.228,
        0.69,
        3,
      );
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgba, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export function crownMaterial() {
  return new T.MeshStandardMaterial({
    name: '林冠',
    color: 0x4b6a32,
    vertexColors: true,
    roughness: 0.91,
  });
}
