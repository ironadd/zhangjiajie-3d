import { sideStep, distanceAlong, waypoints } from './itinerary.js';
import { trailGuide } from './route-guide.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, smooth } from './height.js';
import { navigation } from './navigation.js';
const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function explore({ site, height, camera, renderer, invalidate }) {
  let nav = navigation({ ...site, height });
  const { views } = site;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.095;
  controls.minDistance = 2;
  controls.maxDistance = 10500;
  controls.maxPolarAngle = Math.PI * 0.71;
  controls.screenSpacePanning = false;
  controls.zoomSpeed = 1.1;
  const buttons = [];
  const keys = new Set(),
    look = new T.Vector3(),
    dir = new T.Vector3(),
    eye = new T.Vector3();
  let index = 0,
    walking = false,
    auto = false,
    flight,
    advance = 0,
    distance = 0,
    yaw = 0,
    pitch = 0,
    press = 0,
    drag = null;
  const label = (n) => String(n + 1).padStart(2, '0');
  function altitude() {
    const current = 1000 + camera.position.y;
    $('alt').textContent = '视点 ' + Math.round(current).toLocaleString('en-US') + ' m';
  }
  function tour(on) {
    auto = on;
    $('tour').querySelector('span').textContent = on ? '停止' : '巡游';
    $('tour')
      .querySelector('path')
      .setAttribute('d', on ? 'M6 6H18V18H6Z' : 'm8 5 11 7-11 7Z');
    $('tour').setAttribute('aria-pressed', String(on));
    advance = 0;
    if (on) {
      go(index + 1, true);
      invalidate();
    }
  }
  function quit() {
    going = false;
    guide.close();
    site.ride(null);
    walking = false;
    press = 0;
    keys.clear();
    drag = null;
    $('ui').classList.remove('walking');
    $('dock').hidden = false;
    $('hike').hidden = true;
    controls.enabled = true;
  }
  function go(n, automatic = false, instant = false) {
    if (walking) quit();
    if (!automatic) tour(false);
    index = (n + views.length) % views.length;
    const view = views[index];
    const point = new T.Vector3(...view.eye),
      aim = new T.Vector3(...view.target);
    if (camera.aspect < 0.95 && !view.fixed) {
      point
        .sub(aim)
        .multiplyScalar(Math.min(1.65, Math.pow(0.95 / camera.aspect, 0.73)))
        .add(aim);
    }
    nav.raise(point);
    const start = camera.position.clone(),
      startAim = controls.target.clone();
    const duration =
      instant || reduced ? 0 : Math.min(3.95, 1.52 + Math.sqrt(point.distanceTo(start)) * 0.03);
    if (!duration) {
      flight = null;
      camera.position.copy(point);
      controls.target.copy(aim);
      camera.lookAt(aim);
      if (auto) advance = 6;
    } else {
      flight = { move: nav.fly(start, point), startAim, aim, duration, time: 0 };
    }
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', index === i);
      if (index === i) buttons[i].setAttribute('aria-current', 'location');
      else buttons[i].removeAttribute('aria-current');
    }
    buttons[index].scrollIntoView({
      behavior: instant || reduced ? 'instant' : 'smooth',
      inline: 'center',
      block: 'nearest',
    });
    history.replaceState(null, '', '#' + view.id);
    $('stop').textContent = view.name;
    $('num').textContent = label(index);
    $('description').textContent = view.desc;
    $('weather').hidden = true;
    $('light').setAttribute('aria-expanded', 'false');
    invalidate();
  }
  for (const [i, v] of views.entries()) {
    const b = document.createElement('button');
    b.textContent = v.name;
    b.onclick = () => go(i);
    buttons.push(b);
    $('stops').append(b);
  }
  $('stops').addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        $('stops').scrollLeft += e.deltaY;
        e.preventDefault();
      }
    },
    { passive: false },
  );
  const trails = site.trails;
  let going = false;
  const guide = trailGuide(
    trails,
    selectTrail,
    (f) => {
      going = false;
      if (Math.abs(f * nav.length - distance) > 4) {
        yaw = 0;
        pitch = 0;
        lateral = 0;
      }
      distance = f * nav.length;
      hike();
      invalidate();
    },
    () => {
      if (distance >= nav.length - 0.02) {
        distance = 0;
        yaw = pitch = 0;
      }
      going = !going;
      invalidate();
    },
  );
  let lateral = 0;
  // A link opens a paused walk at the same metre. Limit history writes even
  // while the profile is being scrubbed continuously on a touch screen.
  let routeNumber = 0,
    savedMetre = -1,
    writeAt = 0;
  function savePosition() {
    const metre = Math.round(distance);
    if (savedMetre === metre) return;
    const now = performance.now();
    if (
      metre > 0 &&
      Math.abs(metre - savedMetre) < 5 &&
      now < writeAt &&
      (going || keys.size || press)
    )
      return;
    history.replaceState(null, '', '#' + views[index].id + '/walk/' + routeNumber + '/' + metre);
    savedMetre = metre;
    writeAt = now + 500;
  }
  function selectTrail(n, initial = 0) {
    routeNumber = n + 1;
    savedMetre = -1;
    writeAt = 0;
    lateral = 0;
    distance = 0;
    yaw = pitch = 0;
    going = false;
    nav = navigation({ ...site, walk: trails[n].walk, height });
    // Links use whole metres. Restore the exact station before updating
    // the map, even if its displayed distance rounded down.
    const station = initial > 0 && waypoints(trails[n]).find(
      (point) => Math.round(point.t * nav.length) === initial,
    );
    distance = station ? station.t * nav.length : Math.min(nav.length, Math.max(0, initial));
    if (initial >= Math.round(nav.length)) distance = nav.length;
    guide.set(n, nav);
    hike();
    invalidate();
  }
  function hike() {
    savePosition();
    const foot = nav.footing(distance, eye);
    guide.update(distance / nav.length, foot.y, going);
    camera.position.copy(foot);
    const route = trails[routeNumber - 1];
    const ride = route.entry != null && distance >= route.entry && distance <= route.exit;
    const approach =
      route.entry == null
        ? 0
        : smooth(route.entry - 2.7, route.entry, distance) *
          (1 - smooth(route.exit, route.exit + 2.7, distance));
    if (ride) lateral = 0;
    // The glass car and the visitor share the same vertical parameter.
    // Let the visitor turn to the valley only once the doors have cleared.
    site.ride(route.entry == null ? null : nav.footing(clamp(distance, route.entry, route.exit)).y);
    sideStep(nav, distance, lateral * (1 - approach), camera.position);
    camera.position.y += 1.68;
    nav.footing(Math.min(nav.length, distance + 2.4), look);
    if (distance > nav.length - 2.4) nav.footing(nav.length - 2.4, dir);
    else dir.copy(foot);
    const heading =
      approach > 0 ? Math.PI * (1 - approach) : Math.atan2(look.x - dir.x, look.z - dir.z);
    const grade = Math.atan2(look.y - dir.y, Math.hypot(look.x - dir.x, look.z - dir.z));
    const tilt = clamp(
      pitch +
        clamp(grade * 0.68, -0.29, 0.32) * (1 - approach) -
        0.19 * approach +
        0.05 +
        smooth(nav.length - 14, nav.length - 1, distance) * 0.25,
      -1.28,
      1.28,
    );
    dir.set(
      Math.sin(yaw + heading) * Math.cos(tilt),
      Math.sin(tilt),
      Math.cos(yaw + heading) * Math.cos(tilt),
    );
    controls.target.copy(camera.position).addScaledVector(dir, 8);
    camera.lookAt(controls.target);
    $('metres').textContent = ride
      ? '百龙天梯 · 已升 ' + Math.round(distance - route.entry) + ' / 326 m'
      : Math.round(distance) + ' / ' + Math.round(nav.length) + ' m';
    $('hike').querySelector('progress').value = distance / nav.length;
  }
  $('walk').onclick = () => beginWalk();
  $('ride').onclick = () => {
    beginWalk(3, trails[3].entry - 4.9);
    going = true;
    invalidate();
  };
  function beginWalk(route = -1, metres = 0) {
    tour(false);
    flight = null;
    walking = true;
    distance = 0;
    yaw = pitch = 0;
    controls.enabled = false;
    $('dock').hidden = true;
    $('hike').hidden = false;
    $('ui').classList.add('walking');
    if (route >= 0) selectTrail(route, metres);
    else {
      const view = views[index],
        trail = trails[view.route];
      // Enter at the photographed station when the eye is on the trail.
      // Overviews instead introduce their routes at the trailhead.
      const progress = view.fixed ? distanceAlong(trail.walk, view.eye) : 0;
      selectTrail(view.route, Math.min(trail.length - 6, progress * trail.length));
    }
    $('weather').hidden = true;
    $('light').setAttribute('aria-expanded', 'false');
  }
  $('leave').onclick = () => go(index, false, true);
  for (const [id, k] of [
    ['up', 1],
    ['down', -1],
  ]) {
    $(id).onpointerdown = (e) => {
      $(id).setPointerCapture(e.pointerId);
      press = k;
      invalidate();
    };
    $(id).onlostpointercapture = () => {
      press = 0;
    };
  }
  const surface = renderer.domElement;
  surface.addEventListener('pointerdown', (e) => {
    $('weather').hidden = true;
    $('light').setAttribute('aria-expanded', 'false');
    if (walking) {
      drag = [e.clientX, e.clientY];
      surface.setPointerCapture(e.pointerId);
    }
  });
  surface.addEventListener('pointermove', (e) => {
    if (!walking || !drag) return;
    yaw += (e.clientX - drag[0]) * 0.005;
    pitch = clamp(pitch + (e.clientY - drag[1]) * 0.005, -1.32, 1.18);
    drag = [e.clientX, e.clientY];
    invalidate();
  });
  surface.addEventListener('lostpointercapture', () => {
    drag = null;
  });
  $('tour').onclick = () => {
    if (auto) flight = null;
    tour(!auto);
    invalidate();
  };
  $('next').onclick = () => go(index + 1);
  $('prev').onclick = () => go(index - 1);
  const clean = (on) => {
    $('ui').hidden = on;
    $('restore').hidden = !on;
  };
  $('clean').onclick = () => clean(true);
  $('restore').onclick = () => clean(false);
  controls.addEventListener('start', () => {
    flight = null;
    tour(false);
  });
  controls.addEventListener('change', invalidate);
  function openLocation(instant = false) {
    const [id, mode, line, metre] = location.hash.slice(1).split('/');
    const i = views.findIndex((v) => v.id === id);
    const route = Number(line) - 1;
    const resume =
      i >= 0 && mode === 'walk' && Number.isInteger(route) && route >= 0 && route < trails.length;
    go(Math.max(0, i), false, instant || resume);
    if (resume) beginWalk(route, /^[0-9]{1,6}$/.test(metre) ? Number(metre) : 0);
  }
  addEventListener('hashchange', () => openLocation());
  addEventListener('blur', () => {
    keys.clear();
    press = 0;
    drag = null;
  });
  addEventListener('keydown', (e) => {
    if (
      $('guide').open ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      (['SELECT', 'INPUT'].includes(e.target.tagName) && e.key !== 'Escape')
    )
      return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      clean(false);
      $('weather').hidden = true;
      flight = null;
      tour(false);
      if (walking) go(index, false, true);
    }
    if (k === 'h') clean(!$('ui').hidden);
    if (!walking && ['arrowleft', 'arrowright'].includes(k))
      go(index + (k === 'arrowleft' ? -1 : 1));
    if (
      walking &&
      ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)
    ) {
      e.preventDefault();
      keys.add(k);
      invalidate();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  function update(dt) {
    if (walking) {
      const move =
        press ||
        +!!(keys.has('w') || keys.has('arrowup')) - +!!(keys.has('s') || keys.has('arrowdown'));
      yaw += ((keys.has('arrowleft') ? 1 : 0) - (keys.has('arrowright') ? 1 : 0)) * dt * 1.2;
      lateral = clamp(
        lateral + (Number(keys.has('d')) - Number(keys.has('a'))) * dt * 1.62,
        -0.68,
        0.68,
      );
      if (move) going = false;
      const route = trails[routeNumber - 1];
      const inCar = route.entry != null && distance >= route.entry && distance < route.exit;
      const speed = inCar ? 9.2 : 3.1;
      distance = clamp(
        distance + dt * (going ? speed : move * (keys.has('shift') ? speed * 2.7 : speed)),
        0,
        nav.length,
      );
      if (distance >= nav.length) going = false;
      hike();
    } else if (flight) {
      const f = flight,
        t = clamp((f.time += dt) / f.duration);
      f.move(t, camera.position);
      controls.target.lerpVectors(f.startAim, f.aim, smooth(0, 1, t));
      camera.lookAt(controls.target);
      if (t >= 1) {
        flight = null;
        advance = 6;
      }
    } else {
      controls.update(dt);
      controls.target.x = clamp(controls.target.x, -7900, 7900);
      controls.target.z = clamp(controls.target.z, -7900, 7900);
      nav.raise(camera.position);
      camera.lookAt(controls.target);
      if (auto && (advance -= dt) <= 0) go(index + 1, true);
    }
    const near = walking
      ? 0.09
      : clamp(0.004 * camera.position.distanceTo(controls.target), 0.13, 5);
    if (Math.abs(camera.near - near) > 0.01) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    altitude();
    return !!(auto || flight || (walking && (keys.size || press || going)));
  }
  openLocation(true);
  return {
    update,
    resize() {
      if (!walking && !auto && !flight) go(index, false, true);
    },
  };
}
