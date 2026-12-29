// Run "node tools/export.mjs [path/to/scene.glb]" from the project directory.
// The export keeps the site's metre coordinates, +Y up and north towards -Z.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createCanvas, ImageData, loadImage } from '@napi-rs/canvas';
import { level, tile, createHeight, seedRandom, noise, smooth, clamp } from '../src/height.js';
import { buildLandmarks } from '../src/landmarks.js';
import { addFlora } from '../src/flora.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const asset = (file) => readFile(resolve(root, 'public', file));
const { name } = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const file = resolve(process.argv[2] ?? resolve(root, 'exports', name + '.glb'));
if (!file.toLowerCase().endsWith('.glb')) throw new Error('Expected an output path ending in .glb');

// Minimal DOM adapters for the procedural inscriptions, foliage and Three's
// binary GLTFExporter. The system font set determines the plaque lettering.
globalThis.document = { createElement: () => createCanvas(1, 1) };
globalThis.ImageData = ImageData;
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const dem = await asset('terrain.bin');
const { height, raw } = createHeight(
  dem.buffer.slice(dem.byteOffset, dem.byteOffset + dem.byteLength),
);
const scene = new T.Scene();
scene.name = '张家界 · 武陵源';
const { views } = buildLandmarks({
  scene,
  height,
  random: seedRandom(1000),
  sunDir: new T.Vector3(0, 1, 0),
  skyColor: new T.Color(0xc9deed),
});
for (const view of views) {
  const camera = new T.PerspectiveCamera(51, 16 / 9, 0.2, 60000);
  camera.name = view.name;
  camera.position.fromArray(view.eye);
  camera.lookAt(...view.target);
  scene.add(camera);
}
addFlora(scene, height);

const toSRGB = Uint8Array.from({ length: 256 }, (_, i) =>
  Math.round(
    255 *
      T.ColorManagement.fromWorkingColorSpace(new T.Color().setScalar(i / 255), T.SRGBColorSpace).r,
  ),
);
const channel = (value) => Math.round(255 * clamp(value));
function texture(data, width, height, alpha = false) {
  const map = new T.DataTexture(data, width, height);
  map.colorSpace = T.SRGBColorSpace;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.userData.mimeType = alpha ? 'image/png' : 'image/jpeg';
  return map;
}

// Bake linear procedural colour maps to glTF sRGB. Explicitly reverse the
// canvas rows, since GLTFExporter writes raw DataTexture rows without a flip.
const baked = new Map();
function baseColorMap(source) {
  if (baked.has(source)) return baked.get(source);
  const { width, height } = source.image;
  const src = source.isDataTexture
    ? source.image.data
    : source.image.getContext('2d').getImageData(0, 0, width, height).data;
  const data = new Uint8Array(src.length);
  for (let y = 0; y < height; y++) {
    const row = (source.flipY ? height - y - 1 : y) * width * 4;
    data.set(src.subarray(row, row + width * 4), y * width * 4);
  }
  if (source.colorSpace !== T.SRGBColorSpace) {
    for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] = toSRGB[data[i]];
  }
  const map = texture(data, width, height, source.isCanvasTexture);
  map.wrapS = source.wrapS;
  map.wrapT = source.wrapT;
  baked.set(source, map);
  return map;
}

// glTF core supports tangent-space normals. Convert repeating height maps
// with wrapped central differences, keeping a single image per finish.
const normals = new Map();
function normalMap(source) {
  if (normals.has(source)) return normals.get(source);
  const { data, width, height } = source.image;
  const out = new Uint8Array(data.length);
  const value = (x, y) => data[4 * (((y + height) % height) * width + ((x + width) % width))];
  const n = new T.Vector3();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const k = 4 * (y * width + x);
      n.set(value(x - 1, y) - value(x + 1, y), value(x, y - 1) - value(x, y + 1), 82).normalize();
      out[k] = channel(0.5 + 0.5 * n.x);
      out[k + 1] = channel(0.5 + 0.5 * n.y);
      out[k + 2] = channel(0.5 + 0.5 * n.z);
      out[k + 3] = 255;
    }
  const map = new T.DataTexture(out, width, height);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  normals.set(source, map);
  return map;
}

// Bake each timber, railing and boulder into ordinary indexed triangles.
// This preserves per-instance tints in importers without EXT_mesh_gpu_instancing.
function expand(mesh) {
  const { geometry, material } = mesh;
  const { position, normal, color, uv } = geometry.attributes;
  const count = position.count;
  const step = Math.floor(65534 / count);
  const indices = geometry.index?.array ?? Array.from({ length: count }, (_, i) => i);
  const object = new T.Group();
  object.name = mesh.name;
  object.applyMatrix4(mesh.matrix);
  const transform = new T.Matrix4(),
    normalMatrix = new T.Matrix3();
  const v = new T.Vector3(),
    c = new T.Color(),
    tint = new T.Color();
  const ids = [];
  for (let i = 0; i < mesh.count; i++) {
    if (mesh.userData.flora) {
      // The GLB keeps the nearest stands of the summit forest.
      mesh.getMatrixAt(i, transform);
      const d = Math.hypot(transform.elements[12], transform.elements[14]);
      if (d > 3065) continue;
    }
    ids.push(i);
  }
  if (!ids.length) return;
  material.vertexColors = true;
  for (let start = 0; start < ids.length; start += step) {
    const size = Math.min(step, ids.length - start);
    const p = new Float32Array(size * count * 3),
      n = new Float32Array(p.length);
    const u = material.map && new Float32Array(size * count * 2);
    const rgba = new Uint8Array(size * count * 4);
    const index = new Uint16Array(size * indices.length);
    for (let i = 0; i < size; i++) {
      mesh.getMatrixAt(ids[start + i], transform);
      if (mesh.instanceColor) mesh.getColorAt(ids[start + i], tint);
      normalMatrix.getNormalMatrix(transform);
      for (let j = 0; j < count; j++) {
        const k = i * count + j;
        v.fromBufferAttribute(position, j)
          .applyMatrix4(transform)
          .toArray(p, k * 3);
        v.fromBufferAttribute(normal, j)
          .applyNormalMatrix(normalMatrix)
          .toArray(n, k * 3);
        if (color) c.fromBufferAttribute(color, j).multiply(tint);
        else c.copy(tint);
        rgba[4 * k] = channel(c.r);
        rgba[4 * k + 1] = channel(c.g);
        rgba[4 * k + 2] = channel(c.b);
        rgba[4 * k + 3] = 255;
      }
      if (u) u.set(uv.array, 2 * i * count);
      for (let j = 0; j < indices.length; j++)
        index[i * indices.length + j] = indices[j] + i * count;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    g.setAttribute('normal', new T.BufferAttribute(n, 3));
    g.setAttribute('color', new T.BufferAttribute(rgba, 4, true));
    if (u) g.setAttribute('uv', new T.BufferAttribute(u, 2));
    g.setIndex(new T.BufferAttribute(index, 1));
    object.add(new T.Mesh(g, material));
  }
  mesh.parent.add(object);
}

const meshes = [];
scene.traverse((o) => {
  if (o.isMesh) meshes.push(o);
});
for (const mesh of meshes) {
  if (mesh.isInstancedMesh) {
    expand(mesh);
    mesh.removeFromParent();
  }
}

// All samples use the same locally adjusted DEM as the interactive scene.
const spacing = level;

// Reuse the site's seamless rock map. Bake the large-scale colour changes,
// slope and ambient occlusion into the mesh. Detail remains a repeating map.
async function terrain() {
  const image = await loadImage(await asset('stone.png'));
  const { width, height: rows } = image;
  const ctx = createCanvas(width, rows).getContext('2d');
  ctx.drawImage(image, 0, 0);
  const stone = ctx.getImageData(0, 0, width, rows).data;
  const detail = new Uint8Array(stone.length);
  for (let k = 0; k < stone.length; k += 4) {
    const v =
      toSRGB[channel(0.07 + (0.17 * stone[k] + 0.78 * stone[k + 1] + 0.19 * stone[k + 2]) / 255)];
    detail[k] = detail[k + 1] = detail[k + 2] = v;
    detail[k + 3] = 255;
  }
  const map = texture(detail, width, rows);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  const mat = new T.MeshStandardMaterial({
    name: '山体 · 岩层与植被',
    map,
    vertexColors: true,
    roughness: 0.94,
  });
  function sample(x, z, scale, k) {
    const u = Math.floor(((((x / scale) % 1) + 1) % 1) * width);
    const v = Math.floor(((((-z / scale) % 1) + 1) % 1) * rows);
    return stone[4 * (u + v * width) + k] / 255;
  }
  const group = new T.Group();
  group.name = '地形';
  scene.add(group);
  const extent = 3072;
  const ids = new Map();
  const p = [],
    n = [],
    uv = [],
    rgba = [],
    index = [];
  const norm = new T.Vector3(),
    color = new T.Color();
  const rock = new T.Color(),
    forest = new T.Color(),
    meadow = new T.Color();
  const sand = new T.Color(0.337, 0.247, 0.174),
    leaf = new T.Color(0.079, 0.141, 0.05);
  const grass = new T.Color(0.27, 0.225, 0.098);
  function vertex(x, z) {
    const key = (z + extent) * (2 * extent + 1) + x + extent;
    if (ids.has(key)) return ids.get(key);
    const id = ids.size;
    ids.set(key, id);
    const h = height(x, z);
    const d = 2;
    norm
      .set(height(x - d, z) - height(x + d, z), 2 * d, height(x, z - d) - height(x, z + d))
      .normalize();
    const steep = 1 - smooth(0.32, 0.835, norm.y);
    const field = sample(x, z, 1470, 0);
    const abrasion = 0.62 * field + 0.38 * sample(x, z, 91, 0);
    const grade = sample(x, z, 91, 1);
    let bare = smooth(0.51, 0.94, steep + (0.5 - abrasion) * 1.4 + (0.5 - grade) * 0.44);
    rock.setRGB(0.081, 0.077, 0.071).lerp(sand, clamp(grade * 0.92 + 0.14));
    forest.setRGB(0.016, 0.043, 0.025).lerp(leaf, smooth(0.16, 0.83, abrasion));
    meadow.setRGB(0.063, 0.085, 0.027).lerp(grass, smooth(0.18, 0.79, abrasion));
    bare = Math.max(bare, smooth(-220, 110, h + field * 94 + grade * 65) * (0.052 + 0.49 * steep));
    const cover = smooth(
      0.21,
      0.84,
      0.43 * field + 0.48 * sample(x, z, 91, 0) + 0.23 * sample(x, z, 11, 1),
    );
    bare *= 1 - 0.59 * cover;
    color
      .copy(forest)
      .multiplyScalar(0.84)
      .lerp(rock, bare)
      .lerp(meadow, 0.15 * abrasion * (1 - steep));
    const average = (raw(x - 77, z) + raw(x + 77, z) + raw(x, z - 77) + raw(x, z + 77)) * 0.25;
    const ao = clamp(1 - (average - h) / 100, 0.46, 1);
    color.multiplyScalar(ao * (1.14 + 0.41 * noise(x / 42, z / 39) + 0.22 * noise(x / 24, z / 18)));
    p.push(x, h, z);
    n.push(norm.x, norm.y, norm.z);
    uv.push((x + h * 0.31) / 53, (-z + h * 0.71) / 53);
    rgba.push(channel(color.r), channel(color.g), channel(color.b), 255);
    return id;
  }
  function flush() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Uint8BufferAttribute(rgba, 4, true));
    g.setIndex(index);
    const chunk = new T.Mesh(g, mat);
    chunk.name = '地形 ' + (group.children.length + 1);
    group.add(chunk);
    p.length = n.length = uv.length = rgba.length = index.length = 0;
    ids.clear();
  }
  const limit = extent / tile;
  for (let j = -limit; j < limit; j++)
    for (let i = -limit; i < limit; i++) {
      if (ids.size > 60000) flush();
      const s = spacing(i, j),
        x0 = tile * i,
        z0 = tile * j;
      const west = spacing(i - 1, j),
        east = spacing(i + 1, j);
      const north = spacing(i, j - 1),
        south = spacing(i, j + 1);
      for (let z = z0; z < z0 + tile; z += s)
        for (let x = x0; x < x0 + tile; x += s) {
          const w = x === x0 ? Math.min(west, s) : s;
          const e = x + s === x0 + tile ? Math.min(east, s) : s;
          const a = z === z0 ? Math.min(north, s) : s;
          const b = z + s === z0 + tile ? Math.min(south, s) : s;
          if (Math.min(w, e, a, b) === s) {
            const nw = vertex(x, z),
              ne = vertex(x + s, z),
              sw = vertex(x, z + s),
              se = vertex(x + s, z + s);
            index.push(nw, sw, ne, ne, sw, se);
          } else {
            // Insert matching vertices on the coarse side of every resolution seam.
            const rim = [],
              centre = vertex(x + s / 2, z + s / 2);
            for (let k = 0; k < s; k += w) rim.push(vertex(x, z + k));
            for (let k = 0; k < s; k += b) rim.push(vertex(x + k, z + s));
            for (let k = 0; k < s; k += e) rim.push(vertex(x + s, z + s - k));
            for (let k = 0; k < s; k += a) rim.push(vertex(x + s - k, z));
            rim.forEach((v, k) => index.push(centre, v, rim[(k + 1) % rim.length]));
          }
        }
    }
  flush();
}

function finish(source) {
  const mat = source.isMeshLambertMaterial
    ? new T.MeshStandardMaterial({
        name: '坡地林木',
        vertexColors: true,
        side: T.DoubleSide,
        map: source.map,
        alphaTest: source.alphaTest,
        roughness: 0.96,
        emissive: source.map ? 0x0d180a : 0,
      })
    : source;
  if (mat.map && !mat.map.userData.mimeType) mat.map = baseColorMap(mat.map);
  if (mat.bumpMap?.isDataTexture) {
    mat.normalMap = normalMap(mat.bumpMap);
    mat.normalScale.setScalar(Math.min(0.65, 6 * mat.bumpScale));
  }
  mat.bumpMap = null;
  mat.bumpScale = 1;
  return mat;
}

await terrain();
const materials = new Map();
const axis = new T.Vector3();
let triangles = 0;
scene.traverse((o) => {
  if (!o.isMesh) return;
  if (!materials.has(o.material)) materials.set(o.material, finish(o.material));
  o.material = materials.get(o.material);
  const g = o.geometry;
  triangles += (g.index?.count ?? g.attributes.position.count) / 3;
  if (!o.material.map) g.deleteAttribute('uv');
  // Parametric profile endpoints may collapse to a pole.
  const normal = g.attributes.normal;
  for (let i = 0; i < normal.count; i++) {
    axis.fromBufferAttribute(normal, i).normalize();
    if (axis.lengthSq() < 0.5) axis.set(0, 1, 0);
    normal.setXYZ(i, axis.x, axis.y, axis.z);
  }
  if (o.material.normalMap) {
    if (!g.index) g.setIndex(Array.from({ length: normal.count }, (_, i) => i));
    g.computeTangents();
    const tangent = g.attributes.tangent;
    for (let i = 0; i < tangent.count; i++) {
      if (axis.fromBufferAttribute(tangent, i).lengthSq() > 0.99) continue;
      axis.fromBufferAttribute(normal, i);
      if (Math.abs(axis.y) > 0.99) axis.set(1, 0, 0);
      else axis.set(-axis.z, 0, axis.x).normalize();
      tangent.setXYZW(i, axis.x, axis.y, axis.z, 1);
    }
  }
});
scene.updateMatrixWorld(true);

const notices = await Promise.all(['LICENSE.txt', 'DATA.txt'].map(asset));
const exporter = new GLTFExporter();
exporter.register((writer) => ({
  beforeParse() {
    writer.json.asset.copyright = notices.join('\n\n');
  },
}));
const glb = await exporter.parseAsync(scene, { binary: true });
await mkdir(dirname(file), { recursive: true });
await writeFile(file, new Uint8Array(glb));
console.log(file, (glb.byteLength / 1e6).toFixed(2) + ' MB', triangles + ' triangles');
