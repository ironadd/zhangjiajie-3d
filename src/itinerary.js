// Model-space distances, independent of the scene's geodetic base elevation.
export function distanceAlong(walk, target) {
  let best = Infinity,
    closest = 0,
    length = 0;
  for (let i = 1; i < walk.length; i++) {
    const [x, y, z] = walk[i - 1],
      [X, Y, Z] = walk[i],
      dx = X - x,
      dy = Y - y,
      dz = Z - z;
    const step = Math.hypot(dx, dy, dz);
    if (!step) continue;
    const a = target[0] - x,
      b = target[1] - y,
      c = target[2] - z;
    const t = Math.min(1, Math.max(0, (a * dx + b * dy + c * dz) / (step * step)));
    const d = (a - t * dx) ** 2 + (b - t * dy) ** 2 + (c - t * dz) ** 2;
    if (d < best) {
      closest = length + t * step;
      best = d;
    }
    length += step;
  }
  return length ? closest / length : 0;
}
export function waypoints(trail) {
  const result = (trail.stops ?? [])
    .map(([name, p]) => ({ name, t: Array.isArray(p) ? distanceAlong(trail.walk, p) : p }))
    .filter((s) => Number.isFinite(s.t) && s.t >= 0 && s.t <= 1)
    .sort((a, b) => a.t - b.t);
  if (!result.length || result[0].t > 0.0001) result.unshift({ name: trail.start ?? '起点', t: 0 });
  if (result.at(-1).t < 0.9999) result.push({ name: trail.end ?? '终点', t: 1 });
  return result;
}

// Offset from a centred tangent rather than the camera yaw so a look back
// never sends the walker across the path. Ease inwards at sharp corners.
export function sideStep(nav, d, side, point) {
  if (Math.abs(side) < 1e-5) return point;
  const a = nav.footing(d - 0.62),
    b = nav.footing(d + 0.62),
    dx = b.x - a.x,
    dz = b.z - a.z;
  const n = Math.hypot(dx, dz);
  if (n < 0.01) return point;
  const k =
    Math.min(1, n / Math.max(0.5, Math.min(nav.length, d + 0.62) - Math.max(0, d - 0.62))) ** 3;
  point.x -= (dz / n) * side * k;
  point.z += (dx / n) * side * k;
  return point;
}

export function trailMap(panel, travel) {
  const controls = document.createElement('div');
  controls.className = 'locator';
  controls.innerHTML =
    '<button type="button" aria-label="上一站">‹</button><select aria-label="沿途站点"></select><button type="button" aria-label="下一站">›</button><button type="button" class="plan-toggle" aria-expanded="false">路线图</button>';
  const chart = document.createElement('div');
  chart.className = 'trail-map';
  chart.hidden = true;
  chart.innerHTML =
    '<svg viewBox="0 0 288 124" aria-label="线路平面示意，北朝上" role="img"><path d="M0 31H288M0 62H288M0 93H288M72 0V124M144 0V124M216 0V124" stroke="#fffa" stroke-opacity=".12"/><path class="trail-shape" stroke="#edcc93" stroke-width="2.6" stroke-linejoin="round" fill="none"/><g></g><circle r="4.4" stroke="#244947" stroke-width="1.6" fill="#fff"/><text x="273" y="28" font-size="10" fill="white">北</text><path d="M278 3l-4 12 4-2 4 2Z" fill="#fff"/></svg><div class="route-data"></div>';
  panel.prepend(chart);
  panel.append(controls);
  const [prev, next, expand] = controls.querySelectorAll('button'),
    list = controls.querySelector('select');
  const dot = chart.querySelector('circle'),
    stats = chart.querySelector('.route-data');
  let points = [],
    nav,
    current = 0,
    project,
    t = 0;
  const go = (i) => {
    travel(points[i].t);
    list.blur();
  };
  list.onchange = () => go(list.selectedIndex);
  prev.onclick = () => go(Math.max(0, current - (t - points[current].t < 1 / nav.length ? 1 : 0)));
  next.onclick = () => go(Math.min(points.length - 1, current + 1));
  expand.onclick = () => {
    chart.hidden = !chart.hidden;
    expand.setAttribute('aria-expanded', String(!chart.hidden));
    expand.textContent = chart.hidden ? '路线图' : '收起';
  };
  function set(trail, n) {
    nav = n;
    points = waypoints(trail);
    const walk = trail.walk;
    const X = walk.map((p) => p[0]),
      Z = walk.map((p) => p[2]);
    const x0 = Math.min(...X),
      x1 = Math.max(...X),
      z0 = Math.min(...Z),
      z1 = Math.max(...Z);
    const scale = Math.min(235 / Math.max(1, x1 - x0), 104 / Math.max(1, z1 - z0));
    project = (x, z) => [134 + (x - (x0 + x1) * 0.5) * scale, 62 + (z - (z0 + z1) * 0.5) * scale];
    const route = walk
      .map(([x, , z]) =>
        project(x, z)
          .map((c) => c.toFixed(2))
          .join(','),
      )
      .join('L');
    chart.querySelector('.trail-shape').setAttribute('d', 'M' + route);
    const layer = chart.querySelector('g');
    layer.replaceChildren();
    list.replaceChildren(
      ...points.map(({ name, t }, i) => {
        const p = n.footing(t * n.length),
          [x, z] = project(p.x, p.z);
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        el.setAttribute('cx', x);
        el.setAttribute('cy', z);
        el.setAttribute('r', 2.6);
        el.setAttribute('fill', '#d9b57b');
        el.setAttribute('stroke', '#182832');
        layer.append(el);
        return new Option(i + 1 + ' · ' + name + '   ' + Math.round(t * n.length) + ' m', i);
      }),
    );
    current = -1;
    const climb = walk.slice(1).reduce((a, p, i) => a + Math.max(0, p[1] - walk[i][1]), 0);
    const lift = trail.entry == null ? 0 : 326;
    stats.textContent =
      '全程 ' +
      Math.round(n.length) +
      ' m　步行爬升 ' +
      Math.round(climb - lift) +
      ' m' +
      (lift ? '　天梯 326 m' : '');
  }
  function update(progress) {
    t = progress;
    let i = 0;
    while (i < points.length - 1 && points[i + 1].t <= t + 1e-6) i++;
    if (i !== current) {
      current = i;
      list.selectedIndex = i;
      next.disabled = i === points.length - 1;
    }
    prev.disabled = t < 1e-6;
    const p = nav.footing(t * nav.length),
      [x, z] = project(p.x, p.z);
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', z);
  }
  return { set, update };
}
