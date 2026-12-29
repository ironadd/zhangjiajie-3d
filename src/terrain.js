import * as T from 'three';
import { smooth, clamp, noise, extent, tile, level } from './height.js';

// Every tile is sampled in metres. Match the boundary of the coarser
// neighbour to remove cracks, retaining fine geometry only near the routes.
// Ground decorations on the same two triangles used for rendering.
export function levelAt(x, z, height) {
  const s = level(Math.floor(x / tile), Math.floor(z / tile));
  const X = Math.floor(x / s) * s,
    Z = Math.floor(z / s) * s;
  const u = (x - X) / s,
    v = (z - Z) / s;
  if (u + v <= 1) return height(X, Z) * (1 - u - v) + height(X + s, Z) * u + height(X, Z + s) * v;
  return (
    height(X + s, Z + s) * (u + v - 1) + height(X + s, Z) * (1 - v) + height(X, Z + s) * (1 - u)
  );
}

function rockMaterial(stone, season, shade, lightMask) {
  stone.wrapS = stone.wrapT = T.RepeatWrapping;
  stone.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uStone = { value: stone };
    shader.uniforms.uWinter = season;
    shader.uniforms.uHorizon = { value: shade };
    shader.uniforms.uMask = lightMask;
    shader.vertexShader =
      'varying vec3 terrainPoint; varying vec3 terrainNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nterrainPoint=position;terrainNormal=normal;',
      );
    shader.fragmentShader =
      `
      varying vec3 terrainPoint;
      varying vec3 terrainNormal;
      uniform sampler2D uStone;
      uniform float uWinter;
      uniform sampler2D uHorizon;
      uniform vec3 uMask;
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 p=terrainPoint;
      vec3 n=normalize(terrainNormal);
      vec2 ground=p.xz;
      vec2 wall=vec2(.79*p.x+.51*p.z, p.y*1.63 +p.x*.07+sin(p.z*.05)*2.);
      float steep=1.-smoothstep(.32,.835,n.y);
      vec3 field=texture2D(uStone,ground/1470.).rgb;
      vec3 soil=texture2D(uStone,ground/91.).rgb;
      vec3 bluff=texture2D(uStone,wall/142.).rgb;
      vec3 detail=texture2D(uStone,(ground+vec2(.5,1.)*p.y)/11.).rgb;
      vec3 grit=texture2D(uStone,ground/2.7).rgb;
      float value=mix(soil.g,bluff.g,steep);
      float abrasion=field.r*.62+soil.r*.38;
      float bare=smoothstep(.51,.94,steep+(.5-abrasion)*1.4+(.5-value)*.44);
      vec3 bedrock;
      vec3 needles=mix(vec3(.016,.043,.025),vec3(.079,.141,.05),smoothstep(.16,.83,abrasion));
      vec3 grass=mix(vec3(.036,.060,.017),vec3(.21,.20,.070),smoothstep(.18,.79,abrasion));
      vec3 base;
      float bluffLine = smoothstep(-220., 110., p.y + field.r*94. + 65.*bluff.g);
      bare=max(bare, bluffLine*(.052+.49*steep));
      // Canopy follows cracks and sheltered folds on the near cliffs.
      float cover=smoothstep(.21,.84,field.r*.43+soil.r*.48+detail.g*.23);
      bare*=1.-cover*.71;
      vec3 streak=texture2D(uStone,wall*vec2(.093,.012)).rgb;
      bedrock=mix(vec3(.095,.09,.085),vec3(.337,.247,.174),smoothstep(.13,.86,bluff.r*.46+value*.34+streak.g*.20));
      bedrock*=.72+.41*streak.r;
      base=mix(needles*.87,bedrock,bare);
      base=mix(base,grass,.15*soil.r*(1.-steep));
      base*=clamp(.21+value*.77+detail.g*.47+grit.b*.22+field.g*.20,.24,1.45);
      float snow=smoothstep(.39,.66,n.y*.92+field.r*.4+soil.g*.18+grit.r*.12-(1.-uWinter)*1.32);
      base=mix(base,vec3(.85,.90,.94)*(.77+detail.r*.37+field.r*.1),snow);
      // Cast distant ridgeline shadows beyond the local shadow camera.
      vec2 mapUV=ground/36864.*(768./769.)+.5;
      float sunlit=dot(texture2D(uHorizon,mapUV).rgb,uMask);
      diffuseColor.rgb*=base*mix(vec3(.51,.59,.70),vec3(1.),sunlit);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 bump=mat3(viewMatrix)*vec3(detail.r-.5,grit.g-.5,value-.54);
      normal=normalize(normal+bump*(.36+steep*.45)*(1.-snow*.74));
    `,
        );
  };
  return mat;
}
export function buildTerrain({ scene, height, raw, stone, season, shade, lightMask }) {
  const groups = new Map(),
    mat = rockMaterial(stone, season, shade, lightMask);
  mat.name = '山体 · 岩层与植被';
  const counts = { triangles: 0, tiles: 0 };
  for (let j = -extent / tile; j < extent / tile; j++)
    for (let i = -extent / tile; i < extent / tile; i++) {
      const step = level(i, j);
      const groupSize = step < 6 ? 3 : step < 32 ? 8 : 24;
      const key = [groupSize, Math.floor(i / groupSize), Math.floor(j / groupSize)].join('/');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ i, j, step });
    }
  for (const [key, list] of groups) {
    let n = 0,
      t = 0;
    for (const { step } of list) {
      n += (tile / step + 1) ** 2;
      t += 6 * (tile / step) ** 2;
    }
    const pos = new Float32Array(3 * n),
      colors = new Uint8Array(3 * n);
    const index = n < 65536 ? new Uint16Array(t) : new Uint32Array(t);
    let at = 0,
      idx = 0,
      finest = 128;
    for (const { i, j, step } of list) {
      const start = at,
        m = tile / step,
        stride = m + 1;
      const west = level(i - 1, j),
        east = level(i + 1, j),
        north = level(i, j - 1),
        south = level(i, j + 1);
      finest = Math.min(step, finest);
      for (let b = 0; b <= m; b++)
        for (let a = 0; a <= m; a++) {
          const x = i * tile + a * step,
            z = j * tile + b * step;
          const dx = a === 0 ? west : a === m ? east : 0,
            dz = b === 0 ? north : b === m ? south : 0;
          let h;
          if (dx > step && z % dx !== 0) {
            const zz = Math.floor(z / dx) * dx,
              u = (z - zz) / dx;
            h = height(x, zz) * (1 - u) + height(x, zz + dx) * u;
          } else if (dz > step && x % dz !== 0) {
            const xx = Math.floor(x / dz) * dz,
              u = (x - xx) / dz;
            h = height(xx, z) * (1 - u) + height(xx + dz, z) * u;
          } else h = height(x, z);
          const offset = at * 3;
          pos[offset] = x;
          pos[offset + 1] = h;
          pos[offset + 2] = z;
          // Concave ground retains less skylight. Large-scale ambient shade is
          // independent of the small moving shadows near the visitor.
          let ao = 1;
          if (step <= 32) {
            const avg = (raw(x - 77, z) + raw(x + 77, z) + raw(x, z - 77) + raw(x, z + 77)) * 0.25;
            ao = clamp(1 - (avg - h) / 100, 0.46, 1);
          }
          const lum = clamp(ao * (0.93 + noise(x / 116, z / 116) * 0.105));
          colors[offset] = colors[offset + 1] = colors[offset + 2] = lum * 255;
          if (a < m && b < m) {
            index[idx++] = at;
            index[idx++] = at + stride;
            index[idx++] = at + 1;
            index[idx++] = at + 1;
            index[idx++] = at + stride;
            index[idx++] = at + stride + 1;
          }
          at++;
        }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(colors, 3, true));
    g.setIndex(new T.BufferAttribute(index, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, mat);
    mesh.name = '地形 ' + key;
    mesh.castShadow = finest <= 12;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.userData.terrain = true;
    mesh.userData.spacing = finest;
    scene.add(mesh);
    counts.tiles++;
    counts.triangles += idx / 3;
  }
  return counts;
}
