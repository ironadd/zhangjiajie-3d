import * as T from 'three';

// A periodic weather map and a small volume of billow noise are shared by all
// lighting presets. Keep the random stream independent of the rest of the world.
function cloudNoise() {
  let seed = 83172;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const byte = (x) => Math.max(0, Math.min(255, Math.round(255 * x)));
  const smooth = (t) => t * t * (3 - 2 * t);
  const n = 256;
  const field = new Float32Array(n * n);
  for (const [cells, weight] of [
    [5, 0.45],
    [11, 0.26],
    [21, 0.15],
    [43, 0.08],
    [85, 0.04],
    [161, 0.02],
  ]) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    for (let y = 0; y < n; y++) {
      const v = (y * cells) / n;
      const a = Math.floor(v) * cells;
      const b = (a + cells) % grid.length;
      const fy = smooth(v % 1);
      for (let x = 0; x < n; x++) {
        const u = (x * cells) / n;
        const i = Math.floor(u);
        const j = (i + 1) % cells;
        const fx = smooth(u % 1);
        const top = grid[a + i] * (1 - fx) + grid[a + j] * fx;
        const bottom = grid[b + i] * (1 - fx) + grid[b + j] * fx;
        field[x + y * n] += weight * (top + (bottom - top) * fy);
      }
    }
  }
  const weather = new T.DataTexture(
    Uint8Array.from(field, (v) => byte(0.5 + (v - 0.5) * 1.5)),
    n,
    n,
    T.RedFormat,
  );
  weather.wrapS = weather.wrapT = T.RepeatWrapping;
  weather.generateMipmaps = true;
  weather.minFilter = T.LinearMipmapLinearFilter;
  weather.magFilter = T.LinearFilter;
  weather.needsUpdate = true;

  // Splat the squared distance to each cellular feature into its neighbourhood.
  // Wrapping all three indices also joins features across texture boundaries.
  const size = 64;
  const mask = size - 1;
  const index = (x, y, z) => (x & mask) + size * ((y & mask) + size * (z & mask));
  const d = new Float32Array(size ** 3).fill(1);
  const spacing = size / 5;
  for (let i = 0; i < 125; i++) {
    const cx = ((i % 5) + random()) * spacing;
    const cy = ((Math.floor(i / 5) % 5) + random()) * spacing;
    const cz = (Math.floor(i / 25) + random()) * spacing;
    for (let z = Math.ceil(cz - spacing); z < cz + spacing; z++) {
      const dz = ((z - cz) / spacing) ** 2;
      for (let y = Math.ceil(cy - spacing); y < cy + spacing; y++) {
        const dyz = dz + ((y - cy) / spacing) ** 2;
        if (dyz >= 1) continue;
        for (let x = Math.ceil(cx - spacing); x < cx + spacing; x++) {
          const k = index(x, y, z);
          d[k] = Math.min(d[k], dyz + ((x - cx) / spacing) ** 2);
        }
      }
    }
  }
  const data = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]);
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const k = index(x, y, z);
        const distance =
          0.52 * d[k] +
          0.27 * d[index(2 * z, -2 * x, 2 * y)] +
          0.14 * d[index(-4 * y, 4 * z, 4 * x)] +
          0.07 * d[index(8 * x, 8 * y, -8 * z)];
        data[k] = byte(0.5 + (0.51 - distance) * 1.55);
      }
    }
  }
  const billows = new T.Data3DTexture(data, size, size, size);
  billows.format = T.RedFormat;
  billows.minFilter = billows.magFilter = T.LinearFilter;
  billows.wrapS = billows.wrapT = billows.wrapR = T.RepeatWrapping;
  billows.needsUpdate = true;
  return { weather, billows };
}

const vertexShader = /* glsl */ `
  varying vec3 vRay;
  varying vec2 vUv;
  varying vec2 vDepth;
  void main() {
    vec4 eye = inverse(projectionMatrix) * vec4(position.xy, -1., 1.);
    vRay = (eye.xyz / -eye.z) * mat3(viewMatrix);
    vUv = .5 * position.xy + .5;
    vDepth = vec2(.5 - .5 * projectionMatrix[2].z, .5 * projectionMatrix[3].z);
    gl_Position = vec4(position.xy, 1., 1.);
  }
`;

const atmosphere = /* glsl */ `
  varying vec3 vRay;
  uniform sampler2D weather;
  uniform vec3 sun;
  uniform vec3 horizon;
  uniform float warmth;
  uniform float night;
  uniform float dusk;
  uniform float coverage;
  uniform float time;
  float grain(vec2 pixel) {
    return fract(52.982 * fract(dot(pixel, vec2(.06711056, .00583715))));
  }
  vec3 sunlight() {
    return mix(vec3(1., .94, .83), vec3(1., .401 - .10 * dusk, .037 - .016 * dusk), warmth);
  }
`;

const skyShader =
  atmosphere +
  /* glsl */ `
  // Sample two differently sheared sheets at infinity for fine cirrus.
  float cirrus(vec3 rd) {
    vec2 p = mat2(.87, -.49, .49, .87) * rd.xz * inversesqrt(rd.y * rd.y + .005);
    p += .00076 * time * vec2(-1., .32);
    float belt = texture(weather, p * .087).r;
    p.y += .16 * belt + .10 * texture(weather, vec2(p.x*.19,p.y*.16)).r;
    float wisp = texture(weather, p * vec2(.147, .56)).r;
    float fibres = texture(weather, p * vec2(.74, 1.96)).r;
    float veil = smoothstep(.465, .795, .41 * belt + .33 * wisp + .26 * fibres);
    return veil * (.21 + .34 * wisp) * smoothstep(.012, .18, rd.y);
  }
  void main() {
    vec3 rd = normalize(vRay);
    float h = max(0., rd.y);
    float mu = dot(rd, sun);
    float side = smoothstep(-.18, .98, mu);
    float angle = length(rd - sun);
    float aa = clamp(fwidth(angle), .00025, .004);
    float radius = mix(.006, .0115, warmth);
    float disc = 1. - smoothstep(radius - aa, radius + aa, angle);

    vec3 day = vec3(.018, .096, .303) * (.91 + .31 * mu * mu)
      + vec3(.38, .46, .52) * exp(-5.7 * h);
    vec3 evening = vec3(.018, .049, .137)
      + vec3(.046, .093, .123) * exp(-2.27 * h)
      + mix(vec3(.19, .055, .028), vec3(.85, .267, .011), side)
        * exp(-6.6 * h) * (1. + .23 * dusk);
    vec3 sky = mix(day, evening, warmth);
    vec3 light = sunlight();
    float haze = .13 * exp(-2.95 * angle) + .52 * exp(-10. * angle)
      + .91 * exp(-35. * angle) + 1.8 * exp(-111. * angle);
    sky += light * haze * (1. + .5 * warmth);

    float veil = cirrus(rd) * sqrt(coverage);
    vec3 cloud = mix(vec3(1.12, 1.16, 1.24),
      mix(vec3(.44, .33, .34), vec3(1.4, .56, .24), side), warmth);
    sky = mix(sky, cloud + light * haze, veil);
    sky += disc * mix(vec3(14., 12., 9.), vec3(10., 5.2, 1.3), warmth) * (1. - veil);
    if(night>.5) {
       vec2 coord=rd.xz/max(.001,1.+rd.y)*248.;
       vec2 cell=floor(coord);
       float pick=grain(cell);
       float star=smoothstep(.978,1.,pick)*(1.-smoothstep(.01,.17,length(fract(coord)-.5)));
       vec3 zodiac=vec3(.0028,.006,.016)+vec3(.012,.016,.031)*exp(-5.*h);
       vec3 pearl=vec3(.71,.82,1.);
       float halo=.19*exp(-11.*angle)+.58*exp(-66.*angle);
       float moon=1.-smoothstep(.010-aa,.010+aa,angle);
       sky=zodiac+pearl*((star+halo+moon*2.6)*(1.-veil)+.045*veil);
    }
    gl_FragColor = vec4(sky, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Three applies scene fog after converting the surface to output space.
    vec3 mist = linearToOutputTexel(vec4(horizon, 1.)).rgb;
    float air = smoothstep(-.007, .095, rd.y);
    air = mix(air, 1., exp(-7. * angle) * smoothstep(0., .016, rd.y));
    gl_FragColor.rgb = mix(mist, gl_FragColor.rgb, air) + (grain(gl_FragCoord.xy) - .5) / 255.;
  }
`;

const volumeShader =
  atmosphere +
  /* glsl */ `
  uniform highp sampler3D billows;
  uniform vec3 layer; // base, thickness, maximum ray length, in metres
  layout(location = 0) out vec4 radiance;
  layout(location = 1) out vec4 depths;

  // q is measured in cloud layer thicknesses, with the base at q.y == 0.
  float density(vec3 q, bool detail) {
    vec2 uv = q.xz * .061;
    float moisture = textureLod(weather, uv, 0.).r;
    vec3 p = q * vec3(.35, .41, .32);
    p.x += .07 * q.y;
    float lobes = textureLod(billows, p, 0.).r;
    if (detail) {
      float fray = textureLod(billows, p.yzx * 4.14 + vec3(.0, .0017 * time, .0), 0.).r;
      lobes += .34 * (fray - .5)
             + .17 * (textureLod(billows, p.zxy * 14.76, 0.).r - .5);
    }
    float field = .49 * moisture + .51 * lobes;
    float height = q.y - .355;
    float shape = field - height * height * 1.29;
    float threshold = .615 - .27 * coverage;
    return smoothstep(threshold - .055, threshold + .15, shape)
      * smoothstep(0., .153, q.y) * (1. - smoothstep(.87, 1., q.y));
  }

  vec2 packDistance(float x) {
    float low = fract(255. * x);
    return vec2(x - low / 255., low);
  }
  void main() {
    radiance = vec4(0.);
    depths = vec4(0.);
    vec3 rd = normalize(vRay);
    float dy = abs(rd.y) < 1e-5 ? 1e-5 : rd.y;
    float bottom = (layer.x - cameraPosition.y) / dy;
    float top = (layer.x + layer.y - cameraPosition.y) / dy;
    float start = max(0., min(bottom, top));
    float stop = min(layer.z, max(bottom, top));
    if (start >= stop) return;

    float jitter = grain(gl_FragCoord.xy);
    vec3 origin = (cameraPosition - vec3(0., layer.x, 0.)) / layer.y;
    origin.xz -= vec2(.0074, -.0021) * time;
    vec3 light = sunlight();
    vec3 ambient = mix(vec3(.149, .232, .368), vec3(.078, .103, .174), warmth);
    float forward = pow(max(dot(rd, sun), 0.), 6.);
    vec3 rgb = vec3(0.);
    float transmittance = 1.;
    vec2 moments = vec2(0.);
    // More steps near the viewer resolve the first bright wisps at grazing angles.
    float curve = .78 * smoothstep(1., 8., (stop - start) / layer.y);
    float a = start;
    for (int i = 0; i < STEPS; i++) {
      float u = float(i + 1) / float(STEPS);
      float b = mix(start, stop, mix(u, u*u, curve));
      float dist = mix(a, b, .16 + .68 * fract(jitter + u * 16.37));
      float stepSize = (b - a) / layer.y;
      a = b;
      vec3 q = origin + rd * (dist / layer.y);
      // Keep the creek, lower station and the first few metres around the
      // cabin readable in a bank of fog. Distant ridges retain full coverage.
      float rho = density(q, true)*smoothstep(85.,285.,dist);
      vec2 site=cameraPosition.xz+rd.xz*dist;
      rho*=.23+.77*smoothstep(68.,410.,length(site-vec2(2327.,-665.)));
      if (rho < .004) continue;
      float shade = 2.4 * density(q + .153 * sun, false)
                  + 2.9 * density(q + .47 * sun, false);
      float direct = exp2(-shade - .58 * rho);
      float edge = (1. - rho) * (1. - rho);
      vec3 illumination = ambient * (.53 + .83 * q.y)
        + light * (direct * (.98 + .72 * forward) + edge * (.025 + .13 * forward));
      illumination*=mix(vec3(1.),vec3(.017,.032,.061),night);
      float air = dist / layer.z;
      illumination = mix(illumination, horizon, smoothstep(.04, .96, air));
      float extinction = rho * (3. + 10. * coverage) * stepSize;
      float weight = transmittance * (1. - exp2(-extinction));
      moments += vec2(air, air * air) * weight;
      rgb += illumination * weight;
      transmittance -= weight;
      if (transmittance < .012) break;
    }
    float opacity = 1. - transmittance;
    if (opacity < .002) return;
    moments /= opacity;
    float spread = sqrt(max(0., moments.y - moments.x * moments.x));
    // Two filterable RGBA8 targets work without floating-point colour extensions.
    // Premultiply by opacity so bilinear filtering preserves the edge colours.
    float fade = 1. - smoothstep(.77, .99, moments.x);
    radiance = vec4(sqrt(.25 * rgb / opacity), 1.) * (opacity * fade);
    depths = vec4(packDistance(moments.x * opacity * fade), packDistance(spread * opacity * fade));
  }
`;

const compositeShader = /* glsl */ `
  varying vec3 vRay;
  varying vec2 vUv;
  varying vec2 vDepth;
  uniform sampler2D cloudLight;
  uniform sampler2D cloudDepth;
  uniform vec3 layer;
  uniform float coverage;
  // A small filter suppresses the ray jitter, especially at the horizon.
  vec4 filtered(sampler2D tex) {
    vec2 a = vec2(.66) / vec2(textureSize(tex, 0));
    vec2 b = vec2(a.x, -a.y);
    return .25 * (texture(tex, vUv - a) + texture(tex, vUv + a)
                 + texture(tex, vUv - b) + texture(tex, vUv + b));
  }
  void main() {
    vec4 c = filtered(cloudLight);
    if (c.a < .006) discard;
    vec4 z = filtered(cloudDepth);
    vec2 moments = (z.xz + z.yw / 255.) / c.a;
    // Distribute the depth test over the scattering interval so clouds meet
    // terrain softly. An opaque foreground ridge still wins at full resolution.
    float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float f = moments.x + (noise - .5) * min(2.6 * moments.y, .52 * moments.x);
    float viewZ = layer.z * f / length(vRay);
    gl_FragDepth = clamp(vDepth.x + vDepth.y / max(viewZ, .001), 0., 1.);
    vec3 encoded = c.rgb / c.a;
    gl_FragColor = vec4(4. * encoded * encoded, c.a * smoothstep(.0, .18, coverage));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Call update after moving the perspective camera and before rendering the scene.
 * The cloud pass uses the same projection and conventional depth as the main pass.
 */
export function createSky({ scene, sunDir, skyColor, renderer }) {
  const { weather, billows } = cloudNoise();
  const mobile = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  const volume = new T.WebGLRenderTarget(1, 1, { count: 2, depthBuffer: false });
  const uniforms = {
    weather: { value: weather },
    billows: { value: billows },
    sun: { value: sunDir },
    horizon: { value: skyColor },
    time: { value: 0 },
    coverage: { value: 0.67 },
    warmth: { value: 0 },
    night: { value: 0 },
    dusk: { value: 0 },
    layer: { value: new T.Vector3(-409, 287, 12900) },
    cloudLight: { value: volume.textures[0] },
    cloudDepth: { value: volume.textures[1] },
  };
  const quad = new T.PlaneGeometry(2, 2);
  const offscreen = new T.Scene();
  function pass(parent, name, fragmentShader, options, order = 0) {
    const material = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthWrite: false,
      ...options,
    });
    const mesh = new T.Mesh(quad, material);
    mesh.name = name;
    mesh.raycast = () => {};
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    parent.add(mesh);
    return mesh;
  }
  const sky = pass(scene, 'Atmosphere', skyShader, {}, 1000);
  const clouds = pass(offscreen, 'Cloud volume', volumeShader, {
    depthTest: false,
    toneMapped: false,
    glslVersion: T.GLSL3,
    defines: { STEPS: mobile ? 24 : 42 },
  });
  const composite = pass(scene, 'Clouds', compositeShader, { transparent: true }, 5);
  const size = new T.Vector2();
  function update(seconds, camera, { mode = 'day', clouds = 0.67, highQuality = true } = {}) {
    uniforms.time.value = seconds;
    uniforms.night.value = Number(mode === 'night');
    uniforms.warmth.value = 1 - T.MathUtils.smoothstep(sunDir.y, 0.12, 0.44);
    uniforms.dusk.value = mode === 'sunset' ? 1 : 0;
    uniforms.coverage.value = T.MathUtils.clamp(clouds, 0, 1);
    composite.visible = uniforms.coverage.value > 0;
    if (!composite.visible) return;
    renderer.getDrawingBufferSize(size);
    const scale = Math.min(
      highQuality ? 0.67 : 0.44,
      (mobile ? 528 : highQuality ? 864 : 594) / Math.max(size.x, size.y),
    );
    volume.setSize(
      Math.max(1, Math.round(size.x * scale)),
      Math.max(1, Math.round(size.y * scale)),
    );
    const target = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mip = renderer.getActiveMipmapLevel();
    try {
      renderer.setRenderTarget(volume);
      renderer.render(offscreen, camera);
    } finally {
      renderer.setRenderTarget(target, face, mip);
    }
  }
  function dispose() {
    for (const mesh of [sky, clouds, composite]) {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
    quad.dispose();
    weather.dispose();
    billows.dispose();
    volume.dispose();
  }
  return { update, dispose };
}
