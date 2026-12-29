import * as T from 'three';
import { clamp, noise, smooth, seedRandom } from './height.js';

// Tile a periodic field across the split faces. Bark has narrow vertical
// fissures while sandstone has longer dark drainage marks and quartz grains.
function grain(kind) {
  const n = kind === 'rock' ? 768 : 256;
  const random = seedRandom(11367 + kind.length);
  const pixels = new Uint8Array(n * n * 4);
  function tile(u, v, x, y) {
    const a = u * x,
      b = v * y;
    return (
      ((1 - u) * noise(a, b) + u * noise(a - x, b)) * (1 - v) +
      ((1 - u) * noise(a, b - y) + u * noise(a - x, b - y)) * v
    );
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n;
      const low = tile(u, v, 5, 4),
        mid = tile(u, v, 14, 12),
        fine = tile(u, v, 49, 58);
      const speck = random() - 0.5;
      let tone,
        heat = 0,
        lichen = 0;
      if (kind === 'rock') {
        const distortion = low * 0.033 + mid * 0.008 + fine * 0.004;
        const p = (u + distortion + 1) % 1;
        const layer = tile(p, v, 33, 4);
        const seams =
          smooth(0.92, 0.995, 1 - Math.abs(tile(p, v, 8, 3))) * smooth(0.12, 0.64, mid + 0.32);
        const joint = Math.abs(
          tile((u + 0.08 * mid + 1) % 1, (v + 1 + 0.014 * low + 0.005 * fine) % 1, 2, 6),
        );
        const groove = Math.abs(tile(p, v, 14, 2));
        const cross = (1 - smooth(0.003, 0.052, joint)) * smooth(-0.36, 0.29, low);
        const wet = (1 - smooth(0.006, 0.164, groove)) * smooth(-0.36, 0.27, mid);
        // Unequal sediment beds and dark rain runnels cross the warm face.
        const t = (v + 1 + 0.006 * low + 0.0016 * fine) % 1;
        const bed = tile(u, t, 4, 38),
          band = tile(u, t, 3, 122);
        const seam = (1 - smooth(0.01, 0.15, Math.abs(bed))) * smooth(-0.4, 0.04, mid);
        const grain = tile(p, v, 157, 142);
        lichen = smooth(0.34, 0.74, -mid + 0.41 * layer + 0.52 * fine);
        tone =
          151 +
          29 * low +
          28 * mid +
          26 * fine +
          48 * speck +
          22 * layer +
          31 * grain +
          25 * bed +
          24 * band -
          37 * seams -
          59 * cross -
          33 * wet -
          54 * seam -
          48 * lichen;
        heat = 14 + 8 * low + 6 * bed - 9 * wet;
      } else if (kind === 'bark') {
        const x0 = (u + low * 0.031 + mid * 0.012 + 1) % 1;
        const ridge = Math.abs(tile(x0, v, 18, 4));
        tone = 67 + 61 * smooth(0, 0.39, ridge) + fine * 26 + mid * 22 + 40 * speck;
        tone -= 39 * (1 - smooth(0.006, 0.084, Math.abs(tile(x0, v, 5, 11))));
        heat = 10 + low * 10;
      } else if (kind === 'wood') {
        tone = 168 + tile(u, (v + 1 + mid * 0.05) % 1, 4, 85) * 26 + speck * 18 + low * 16;
        heat = 14;
      } else {
        tone = 187 + low * 16 + mid * 8 + fine * 25 + speck * 33;
      }
      const at = (y * n + x) * 4;
      for (let k = 0; k < 3; k++)
        pixels[at + k] = clamp(
          tone + heat * (1 - k) + lichen * (k === 1 ? 12 : k === 2 ? -17 : -8),
          0,
          255,
        );
      pixels[at + 3] = 255;
    }
  const tex = new T.DataTexture(pixels, n, n);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function finishes() {
  const stone = grain('rock'),
    bark = grain('bark'),
    wood = grain('wood'),
    floor = grain('floor');
  function surface(name, color, map = null, bumpScale = 0.017, roughness = 0.88, metalness = 0) {
    return new T.MeshStandardMaterial({
      name,
      color,
      map,
      bumpMap: map,
      bumpScale,
      roughness,
      metalness,
      side: T.DoubleSide,
    });
  }
  const rock = surface('石英砂岩', 0xf6e7d6, stone, 0.14);
  const edge = surface('节理面', 0xbfb5aa, stone, 0.115);
  const weathered = surface('风化岩', 0xe6cbb4, stone, 0.16);
  const paving = [0xb0aaa2, 0xb6b2ab, 0xc3bdb5, 0xaaa59d].map((c, i) =>
    surface('石板 ' + i, c, floor),
  );
  const stoneRail = surface('石栏', 0xd4d0c7, floor);
  const base = surface('条石', 0x858180, stone);
  const timber = surface('栗色木构', 0x85553a, wood);
  const lacquer = surface('朱漆', 0xa03f25, wood);
  const shade = surface('帘影', 0x65706b, null, 0, 0.31, 0.23);
  const brass = surface('黄铜', 0xbf8c51, null, 0, 0.34, 0.65);
  const shrub = surface('常绿灌木', 0x485830, stone, 0.026);
  const glass = surface('玻璃', 0x36515c, null, 0, 0.22, 0.37);
  const frame = surface('窗棂', 0x493830, wood);
  const plaster = surface('白墙', 0xe2dfd5);
  const tile = surface('黛瓦', 0x484a49, floor, 0.027);
  const cap = surface('脊瓦', 0x6c6d6c, floor, 0.025);
  const iron = surface('锻铁', 0x393832, null, 0, 0.51, 0.37);
  const pine = surface('苍松树皮', 0xb89d87, bark, 0.07);
  const pineLight = surface('老枝', 0xbca58a, bark, 0.037);
  const sap = surface('小枝', 0x473526);
  const prop = surface('钢索', 0x566249, null, 0, 0.67, 0.25);
  const moss = surface('石苔', 0x657336, stone, 0.01);
  const cord = surface('护栏绳', 0x765635);
  function lettering(text, style = 'rock', vertical = false) {
    if (typeof document === 'undefined') return style === 'rock' ? lacquer : frame;
    const image = document.createElement('canvas');
    const plaque = style === 'plaque';
    image.width = (vertical ? 1 : text.length) * 208 + 64;
    image.height = (vertical ? text.length : 1) * 208 + 64;
    const ctx = image.getContext('2d');
    if (plaque) {
      ctx.fillStyle = '#2b2521';
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#af8a4b';
      ctx.strokeRect(9, 9, image.width - 18, image.height - 18);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 190px KaiTi,STKaiti,"Noto Serif CJK SC",serif';
    const inks = plaque ? ['#080604', '#ffe1a1', '#e4b46a'] : ['#e4d4b6', '#3c261d', '#aa211c'];
    inks.forEach((ink, k) => {
      ctx.fillStyle = ink;
      [...text].forEach((s, i) =>
        ctx.fillText(
          s,
          136 + (vertical ? 0 : i * 208),
          144 + (vertical ? i * 208 : 0) + [4, -4, 0][k],
        ),
      );
    });
    const map = new T.CanvasTexture(image);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return new T.MeshStandardMaterial({
      name: text,
      map,
      alphaTest: plaque ? 0 : 0.37,
      roughness: 0.78,
    });
  }
  return {
    shade,
    brass,
    shrub,
    rock,
    edge,
    weathered,
    paving,
    stoneRail,
    base,
    timber,
    lacquer,
    glass,
    frame,
    plaster,
    tile,
    cap,
    iron,
    pine,
    pineLight,
    sap,
    prop,
    moss,
    cord,
    lettering,
  };
}
