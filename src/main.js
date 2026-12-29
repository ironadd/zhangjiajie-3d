import * as T from 'three';
import { createHeight, seedRandom } from './height.js';
import { buildTerrain } from './terrain.js';
import { buildLandmarks } from './landmarks.js';
import { createSky } from './sky.js';
import { addFlora } from './flora.js';
import { explore } from './explore.js';

const $ = (id) => document.getElementById(id);
const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 680;

function lighting(scene, renderer, skyColor, sunDir) {
  const sun = new T.DirectionalLight(0xffe6c1, 3);
  const hemi = new T.HemisphereLight(0xcae4fc, 0x746d61, 1.35);
  const fill = new T.DirectionalLight(0xa3c6ec, 0.5);
  fill.position.set(-0.43, 0.63, -0.87);
  const shadowExtent = mobile ? 107 : 151;
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -shadowExtent,
    right: shadowExtent,
    top: shadowExtent,
    bottom: -shadowExtent,
    near: 5,
    far: 2700,
  });
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.000045;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target, hemi, fill);
  scene.fog = new T.FogExp2(0xadc7d3, 0.00018);
  const image = new Uint16Array(256 * 128 * 4);
  // Linear HDR illumination for reflected sky, bright sun and lower hemisphere.
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 256; x++) {
      const u = x / 256,
        v = y / 128,
        o = 4 * (y * 256 + x),
        c = new T.Color();
      const ridge = 0.48 + 0.018 * Math.sin(u * 36) + 0.027 * Math.sin(u * 13);
      if (v < ridge) c.set(0.16, 0.14, 0.115);
      else
        c.set(0.3, 0.52, 0.88).lerp(
          new T.Color(1.83, 1.72, 1.43),
          Math.exp(-Math.abs(v - 0.5) * 7),
        );
      c.multiplyScalar(0.85 + Math.sin(43 * u + v * 12) * 0.14);
      c.addScalar(16 * Math.exp(-((u - 0.65) ** 2 + (v - 0.7) ** 2) * 520));
      image[o] = T.DataUtils.toHalfFloat(c.r);
      image[o + 1] = T.DataUtils.toHalfFloat(c.g);
      image[o + 2] = T.DataUtils.toHalfFloat(c.b);
      image[o + 3] = T.DataUtils.toHalfFloat(1);
    }
  const env = new T.DataTexture(image, 256, 128, T.RGBAFormat, T.HalfFloatType);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  scene.environment = env;
  let last = '';
  return (mode, camera) => {
    const focus = camera.getWorldDirection(new T.Vector3()).multiplyScalar(49).add(camera.position);
    const watched = focus.toArray().map((x) => Math.round(x / 67) * 67);
    const key = mode + watched.join(',');
    if (last === key) return;
    last = key;
    const day = mode === 'day',
      eve = mode === 'sunset',
      night = mode === 'night';
    const [x, y, z] = night
      ? [0.62, 0.49, 0.84]
      : day
        ? [-0.61, 0.75, 0.65]
        : eve
          ? [-0.95, 0.14, 0.26]
          : [0.73, 0.135, 0.67];
    sunDir.set(x, y, z).normalize();
    sun.target.position.fromArray(watched);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 1280);
    sun.intensity = day ? 2.74 : eve ? 2.76 : 3.67;
    sun.color.set(day ? 0xffefd5 : eve ? 0xff9f63 : 0xffbb76);
    hemi.color.set(day ? 0xcde2ff : eve ? 0xcaaccc : 0xffceb1);
    hemi.intensity = day ? 1.02 : 0.78;
    fill.intensity = day ? 0.34 : 0.23;
    skyColor.set(day ? 0xc9deed : eve ? 0xec9c8b : 0xffc886);
    scene.environmentIntensity = day ? 0.44 : 0.26;
    if (night) {
      sun.intensity = 0.38;
      sun.color.set(0x93bdff);
      hemi.color.set(0x7997d5);
      hemi.intensity = 0.23;
      fill.intensity = 0.07;
      scene.environmentIntensity = 0.048;
      skyColor.set(0x203555);
    }
    scene.fog.color.copy(skyColor);
    scene.fog.density = 0.00039 * (day ? 1 : 1.24);
    renderer.toneMappingExposure = day ? 1 : 1.02;
    renderer.shadowMap.needsUpdate = true;
  };
}

async function start() {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  $('scene').append(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(53, innerWidth / innerHeight, 0.2, 60000);
  const sunDir = new T.Vector3(0, 1, 0),
    skyColor = new T.Color(),
    season = { value: 0 };
  const lightMask = { value: new T.Vector3() };
  const options = { mode: 'day', clouds: Number($('clouds').value) / 100 };
  const random = seedRandom(1000);
  const [data, stone, shade] = await Promise.all([
    fetch('./terrain.bin').then((r) => {
      if (!r.ok) throw Error('地形载入失败');
      return r.arrayBuffer();
    }),
    new T.TextureLoader().loadAsync('./stone.png'),
    new T.TextureLoader().loadAsync('./shade.png'),
  ]);
  shade.flipY = false;
  const { height, raw } = createHeight(data);
  const illuminate = lighting(scene, renderer, skyColor, sunDir);
  $('status').textContent = '正在生成岩壁与山脊…';
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const stats = buildTerrain({ scene, height, raw, stone, season, shade, lightMask });
  $('status').textContent = '正在生成砂岩峰林与百龙天梯…';
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const site = buildLandmarks({ scene, height, random, sunDir, skyColor, season });
  const flora = addFlora(scene, height);
  const sky = createSky({ scene, sunDir, skyColor, renderer });
  let frame = 0,
    prev = 0,
    seconds = 0,
    controller,
    first = true;
  const animate = $('animate'),
    quality = $('quality');
  quality.checked = !mobile;
  animate.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function request() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function size() {
    const limit = quality.checked ? (mobile ? 1.45 : 1.6) : mobile ? 0.9 : 1;
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        limit,
        Math.sqrt((quality.checked ? 2900000 : 1340000) / (innerWidth * innerHeight)),
      ),
    );
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.95 ? 66 : 51;
    camera.updateProjectionMatrix();
    request();
  }
  function draw(now) {
    frame = 0;
    const dt = Math.min(0.19, Math.max(0.001, (now - prev) / 1000));
    prev = now;
    if (animate.checked) seconds += dt;
    const moving = controller.update(dt);
    illuminate(options.mode, camera);
    flora.focus(camera.position, quality.checked);
    lightMask.value.set(
      Number(options.mode === 'day' || options.mode === 'night'),
      Number(options.mode === 'sunrise'),
      Number(options.mode === 'sunset'),
    );
    camera.updateMatrixWorld();
    site.update?.(seconds, camera, options);
    // The offscreen cloud pass can consume the one-shot shadow flag.
    const shadows = renderer.shadowMap.needsUpdate;
    options.highQuality = quality.checked;
    sky.update(seconds, camera, options);
    renderer.shadowMap.needsUpdate = shadows;
    renderer.render(scene, camera);
    if (first) {
      first = false;
      // Environment convolution on the first render uses internal render targets.
      renderer.shadowMap.needsUpdate = true;
      request();
      $('loading').style.opacity = 0;
      setTimeout(() => ($('loading').hidden = true), 580);
      console.info(
        'Mountain scene ready',
        stats,
        renderer.info.render.calls,
        renderer.info.render.triangles,
      );
    }
    if (animate.checked || moving) request();
  }
  size();
  controller = explore({ site, height, camera, renderer, invalidate: request });
  for (const b of document.querySelectorAll('[data-mode]'))
    b.onclick = () => {
      options.mode = b.dataset.mode;
      $('phase').textContent = b.textContent;
      document
        .querySelectorAll('[data-mode]')
        .forEach((el) => el.classList.toggle('active', b === el));
      request();
    };
  $('light').onclick = () => {
    $('weather').hidden = !$('weather').hidden;
    $('light').setAttribute('aria-expanded', String(!$('weather').hidden));
  };
  $('clouds').oninput = (e) => {
    options.clouds = Number(e.target.value) / 100;
    $('amount').textContent = e.target.value + '%';
    request();
  };
  $('snow').onchange = (e) => {
    season.value = Number(e.target.checked);
    flora(e.target.checked);
    request();
  };
  quality.onchange = size;
  animate.onchange = request;
  $('about').onclick = () => {
    $('weather').hidden = true;
    $('guide').showModal();
  };
  $('close').onclick = () => $('guide').close();
  addEventListener('resize', () => {
    size();
    controller.resize();
  });
  document.addEventListener('visibilitychange', request);
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    report(new Error('图形设备连接中断，请重新加载。'));
  });
}
function report(error) {
  console.error(error);
  $('loading').hidden = false;
  $('loading').style.opacity = 1;
  $('status').textContent = error.message || '请用支持 WebGL 2 的浏览器打开';
  $('retry').hidden = false;
  $('retry').onclick = () => location.reload();
}
start().catch(report);
