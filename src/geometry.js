import * as THREE from 'three';

export const TAU = 2 * Math.PI;
export const sides = [-1, 1];
const { cos, sin } = Math;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Static pieces share a buffer per surface finish in each part of the summit.
// Dimensions are metres. The local front of every carving and bay is +Z.
export function workshop(scene) {
  let frame = new THREE.Matrix4();
  const batches = new Map(),
    cache = new Map();
  const matrix = new THREE.Matrix4(),
    normals = new THREE.Matrix3();
  const p = v3(),
    n = v3();
  function at(x, y, z, angle, callback, scale = 1) {
    const outer = frame;
    frame = outer.clone().multiply(new THREE.Matrix4().makeRotationY(angle).setPosition(x, y, z));
    if (scale !== 1) frame.scale(v3(scale, scale, scale));
    callback();
    frame = outer;
  }
  function add(material, geometry, x = 0, y = 0, z = 0, dx = 1, dy = 1, dz = 1, roll = 0) {
    if (!batches.has(material)) batches.set(material, { pos: [], norm: [], uv: [], index: [] });
    const b = batches.get(material),
      offset = b.pos.length / 3;
    matrix
      .makeRotationZ(roll)
      .scale(p.set(dx, dy, dz))
      .setPosition(x, y, z)
      .premultiply(frame);
    normals.getNormalMatrix(matrix);
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normal, i).applyMatrix3(normals).normalize();
      b.pos.push(p.x, p.y, p.z);
      b.norm.push(n.x, n.y, n.z);
      b.uv.push(uv.getX(i), uv.getY(i));
    }
    for (const idx of geometry.index.array) b.index.push(idx + offset);
  }
  // Fast world-space quadrilaterals for the path. Adjacent treads share
  // exact boundary coordinates, while the nosings retain their hard normals.
  const sideA = v3(),
    sideB = v3();
  function quad(material, a, b, c, d, u = 1, v = 1) {
    if (!batches.has(material)) batches.set(material, { pos: [], norm: [], uv: [], index: [] });
    const batch = batches.get(material),
      offset = batch.pos.length / 3;
    sideA.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    sideB.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    n.crossVectors(sideA, sideB).normalize();
    batch.pos.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) batch.norm.push(n.x, n.y, n.z);
    batch.uv.push(0, 0, u, 0, u, v, 0, v);
    batch.index.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  }
  function flush(zone, paint) {
    for (const [material, b] of batches) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.index);
      geo.computeBoundingSphere();
      if (paint) paint(geo, material);
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = zone + ' · ' + material.name;
      mesh.userData.landmark = true;
      // A number of roof, needle and ledge surfaces are single-sided sheets.
      material.shadowSide = THREE.DoubleSide;
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
    batches.clear();
  }
  const cube = new THREE.BoxGeometry();
  const plane = new THREE.PlaneGeometry();
  function box(mat, x, y, z, w, h, d, roll = 0) {
    add(mat, cube, x, y, z, w, h, d, roll);
  }
  function panel(mat, x, y, z, w, h) {
    add(mat, plane, x, y, z, w, h, 1);
  }
  function oval(mat, x, y, z, w, h, d, roll = 0, a = 10, b = 7) {
    const key = 'ball' + a + '-' + b;
    if (!cache.has(key)) cache.set(key, new THREE.SphereGeometry(1, a, b));
    add(mat, cache.get(key), x, y, z, w, h, d, roll);
  }
  function pillar(mat, x, y, z, rb, rt, h, count = 12) {
    const key = count + '-' + rt / rb;
    if (!cache.has(key)) cache.set(key, new THREE.CylinderGeometry(rt / rb, 1, 1, count));
    add(mat, cache.get(key), x, y, z, rb, h, rb);
  }
  // Parametric sheet, wound along dU × dV. Extra UV scale keeps stone slabs
  // the same physical size on different landings.
  function sheet(mat, a, b, surface, uScale = 1, vScale = 1) {
    const pos = [],
      uv = [],
      indices = [];
    for (let j = 0; j <= b; j++) {
      for (let i = 0; i <= a; i++) {
        pos.push(...surface(i / a, j / b, i, j));
        uv.push((i / a) * uScale, (j / b) * vScale);
        if (i && j) {
          const d = j * (a + 1) + i;
          indices.push(d - a - 2, d - a - 1, d, d - a - 2, d, d - 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    // Share normals across the UV seams on closed branches and rock surfaces.
    const normal = g.attributes.normal;
    for (let j = 0; j <= b; j++) {
      const left = j * (a + 1),
        right = left + a;
      p.fromBufferAttribute(g.attributes.position, left);
      if (p.distanceToSquared(n.fromBufferAttribute(g.attributes.position, right)) > 1e-10)
        continue;
      n.fromBufferAttribute(normal, left).add(p.fromBufferAttribute(normal, right)).normalize();
      normal.setXYZ(left, n.x, n.y, n.z);
      normal.setXYZ(right, n.x, n.y, n.z);
    }
    add(mat, g);
  }
  // Profile entries are [radius, elevation, optional depth radius].
  function turn(mat, profile, count = 32, offset = 0) {
    sheet(mat, count, profile.length - 1, (u, v, i, j) => {
      const [r, y, depth = r] = profile[j],
        a = TAU * u + offset;
      return [r * sin(a), y, depth * cos(a)];
    });
  }
  function tube(mat, path, radius, count = 6, subdivisions = 1) {
    const steps = (path.length - 1) * subdivisions;
    const pts = path.map((pt) => v3(...pt));
    const curve = subdivisions > 1 ? new THREE.CatmullRomCurve3(pts) : null;
    const centers = curve ? curve.getPoints(steps) : pts;
    const axes = [];
    let t = v3(),
      a;
    for (let j = 0; j <= steps; j++) {
      t.subVectors(centers[Math.min(j + 1, steps)], centers[Math.max(0, j - 1)]).normalize();
      if (!a) a = Math.abs(t.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0);
      const b = v3().crossVectors(t, a).normalize();
      a = v3().crossVectors(b, t).normalize();
      const k = Math.min(pts.length - 2, Math.floor(j / subdivisions));
      const r =
        typeof radius === 'number'
          ? radius
          : THREE.MathUtils.lerp(radius[k], radius[k + 1], j / subdivisions - k);
      axes.push([a.clone().multiplyScalar(r), b.multiplyScalar(r)]);
    }
    sheet(mat, count, steps, (u, v, i, j) =>
      centers[j]
        .clone()
        .addScaledVector(axes[j][0], cos(TAU * u))
        .addScaledVector(axes[j][1], sin(TAU * u))
        .toArray(),
    );
  }
  return { at, flush, quad, box, panel, oval, pillar, sheet, turn, tube, add };
}
