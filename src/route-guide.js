import './itinerary.css';
import { trailMap } from './itinerary.js';
import { ambience } from './ambience.js';
// Distance-based profile with an independent distance axis for each trail.
// The dot follows the actual camera route. No map projection or network service.
export function trailGuide(trails, select, travel, toggle) {
  const panel = document.createElement('section');
  panel.id = 'journey';
  panel.hidden = true;
  panel.innerHTML = `
   <div class="route-bar"><select aria-label="徒步线路"></select><button type="button" id="play-walk">自动前行</button></div>
   <div class="profile">
     <svg viewBox="0 0 290 53" preserveAspectRatio="none" aria-hidden="true">
       <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
       <stop stop-color="#f6e2b6" stop-opacity=".48"/><stop offset="1" stop-color="#f6e2b6" stop-opacity=".03"/></linearGradient></defs>
       <path fill="url(#fade)"/><path stroke="#f6e2b6" stroke-width="1.4" fill="none"/>
       <line x1="3" x2="3" y1="2" y2="50" stroke="#fff8"/><circle r="3.45" fill="white"/>
     </svg>
     <input aria-label="徒步位置" min="0" max="1000" step="1" type="range">
   </div>
   <div class="journey-labels"><span></span><span></span></div>`;
  document.getElementById('ui').append(panel);
  const q = (key) => panel.querySelector(key);
  const list = q('select'),
    play = q('button'),
    seek = q('input'),
    cursor = q('circle'),
    line = q('line');
  trails.forEach((t, i) => list.append(new Option(t.name, i)));
  list.disabled = trails.length === 1;
  list.onchange = () => {
    select(Number(list.value));
    list.blur();
  };
  seek.oninput = () => travel(Number(seek.value) / 1000);
  seek.onchange = () => seek.blur();
  play.onclick = () => {
    toggle();
    play.blur();
  };
  const paths = panel.querySelectorAll('path'),
    tags = panel.querySelectorAll('span');
  let yAt,
    meters = 0,
    region = '';
  const map = trailMap(panel, travel),
    sound = ambience();
  return {
    set(index, nav) {
      const trail = trails[index];
      meters = nav.length;
      region = trail.stops;
      map.set(trail, nav);
      list.value = index;
      const h = Array.from({ length: 181 }, (_, i) => nav.footing((nav.length * i) / 180).y);
      const lo = Math.min(...h),
        hi = Math.max(...h);
      yAt = (y) => Math.min(49, Math.max(4, 46 - (39 * (y - lo)) / Math.max(hi - lo, 0.1)));
      const d = h
        .map((y, i) => (i ? 'L' : 'M') + (4 + (282 * i) / 180).toFixed(2) + ' ' + yAt(y).toFixed(2))
        .join('');
      paths[0].setAttribute('d', d + 'V53H4Z');
      paths[1].setAttribute('d', d);
      tags[0].textContent = trail.start;
      tags[1].textContent = trail.end;
      panel.hidden = false;
    },
    update(t, y, running) {
      map.update(t);
      const stop = region.findLast(([, fraction]) => fraction <= t);
      sound.update(stop?.[0] ?? '', t * meters);
      const x = 4 + t * 282;
      cursor.setAttribute('cx', x);
      cursor.setAttribute('cy', yAt(y));
      line.setAttribute('x1', x);
      line.setAttribute('x2', x);
      seek.value = Math.round(t * 1000);
      seek.setAttribute('aria-valuetext', Math.round(t * 100) + '%');
      const label = running ? '暂停前行' : t >= 0.99999 ? '重新出发' : '自动前行';
      if (play.textContent !== label) play.textContent = label;
      play.setAttribute('aria-pressed', String(running));
    },
    close() {
      sound.update('', 0);
      panel.hidden = true;
    },
  };
}
