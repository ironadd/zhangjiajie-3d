import * as T from 'three';
import { noise, seedRandom, clamp, smooth } from './height.js';
import { valley, channel, halfWidth, streamEnd, place } from './plan.js';

// The longitudinal texture coordinate follows the stream even when the
// channel bends. Mineral gravel, moss and highlights are procedural.
function rippleMap() {
  const size = 384,
    out = new Uint8Array(size * size * 4),
    rand = seedRandom(980);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = i / size,
        v = j / size,
        p = (j * size + i) * 4;
      function wave(a, b) {
        return (
          noise(a * u, b * v) * (1 - u) * (1 - v) +
          noise(a * (u - 1), b * v) * u * (1 - v) +
          noise(a * u, b * (v - 1)) * (1 - u) * v +
          noise(a * (u - 1), b * (v - 1)) * u * v
        );
      }
      const a = wave(19, 88),
        b = wave(11, 13),
        c = wave(62, 63);
      const tone = 23 * a + 27 * b + 15 * c + rand() * 10 + 56 * Math.max(0, c - 0.4);
      for (let k = 0; k < 3; k++) out[p + k] = clamp([64, 119, 109][k] + tone, 0, 250);
      out[p + 3] = 255;
    }
  const map = new T.DataTexture(out, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
export function creek(g, m, forest) {
  const time = { value: 0 },
    rand = seedRandom(333);
  const water = new T.MeshStandardMaterial({
    name: '金鞭溪 · 水纹',
    map: rippleMap(),
    roughness: 0.26,
    metalness: 0.19,
    side: T.DoubleSide,
  });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.riverTime = time;
    shader.fragmentShader =
      'uniform float riverTime;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          'vec2 downstream=vMapUv-vec2(0.,.076*riverTime);' +
            'vec3 ripples=texture2D(map,downstream).rgb;' +
            'vec3 crest=texture2D(map,downstream*vec2(1.63,2.3)+vec2(.26,riverTime*.057)).rgb;' +
            'diffuseColor.rgb*=mix(texture2D(map,vMapUv).rgb,ripples,.45)+vec3(.44,.55,.52)*smoothstep(.48,.76,crest.g+ripples.g);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal=normalize(normal+mat3(viewMatrix)*vec3(ripples.g-.2,0.,crest.g-.2)*.54);',
        );
  };
  const end = valley.path.findIndex((p) => p.s >= streamEnd);
  const point = (p, v) => {
    const [x, , z] = place(p, channel(p.s) + halfWidth(p.s) * v);
    return [
      x,
      p.grade - 1.51 + 0.034 * noise(x * 1.4, z * 0.83) + 0.021 * Math.sin(p.s * 1.67 + v * 6),
      z,
    ];
  };
  const grass = new T.MeshStandardMaterial({
    name: '溪岸 · 莎草',
    side: T.DoubleSide,
    color: 0x667d35,
  });
  const pebble = m.edge.clone();
  pebble.roughness = 0.4;
  pebble.name = '溪岸 · 卵石';
  for (let k = 0; k < end; k += 410) {
    const rows = Math.min(end - k, 410);
    g.sheet(
      water,
      9,
      rows,
      (u, v, i, j) =>
        point(valley.path[k + j], (u * 2 - 1) * (1 + 3.3 / halfWidth(valley.path[k + j].s))),
      1.25,
      rows * 0.127,
    );
    for (let j = 0; j < rows; j++) {
      const p = valley.path[k + j];
      if (Math.abs(p.s - valley.at.fork.s) < 3.1) continue;
      const edge = rand() > 0.23,
        s = rand() > 0.5 ? 1 : -1;
      const lateral = edge ? s * (0.77 + 0.46 * rand()) : rand() * 1.52 - 0.76;
      const [x, y, z] = point(p, lateral);
      const b = (edge ? 0.34 : 0.17) + rand() ** 3 * (edge ? 1.14 : 0.72);
      const hasMoss = edge && rand() < 0.48;
      g.oval(
        hasMoss ? m.moss : pebble,
        x,
        y - 0.21 * b,
        z,
        1.28 * b,
        0.64 * b,
        b,
        rand() * 0.62 - 0.31,
        6,
        3,
      );
      if (edge && rand() < 0.34) {
        forest.clump(x, y + 0.31 * b, z, b * 1.62, 0.64 * b, 1.3 * b, false, 1.36);
        for (let j = 0; j < 11; j++) {
          const a = j * 2.39996,
            d = 0.26 + rand() * 0.52,
            h = 0.4 + rand() * 0.62;
          g.quad(
            grass,
            [x - 0.055, y, z],
            [x + 0.06, y, z],
            [x + d * Math.cos(a), y + h, z + d * Math.sin(a)],
            [x - 0.04 + d * 0.57 * Math.cos(a), y + h * 0.74, z + d * 0.58 * Math.sin(a)],
          );
        }
      }
    }
    g.flush('金鞭溪 · 水岸 ' + (k / 410 + 1));
  }
  return (seconds) => {
    time.value = seconds;
  };
}
