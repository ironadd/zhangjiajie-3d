// Local, opt-in environmental sound. The noise bed is generated once, then
// filtered, with slow independent swells for wind and the water in the gorge.
export function ambience() {
  const tools = document.getElementById('tools');
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'wind';
  button.title = '环境音';
  button.setAttribute('aria-label', '环境音');
  button.setAttribute('aria-pressed', 'false');
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path class="soundOff" d="M16 9l6 6m0-6l-6 6"/><path class="soundOn" d="M16 8q4 4 0 8m3-11q7 7 0 14"/></svg>';
  if (!window.AudioContext) return { update() {} };
  tools.prepend(button);
  let ctx,
    master,
    water,
    wind,
    enabled = false,
    previous = 0,
    lastStep = 0,
    buffer,
    lastName = '';
  const toggle = () => {
    button.setAttribute('aria-pressed', String(enabled));
    button.querySelector('.soundOff').style.display = enabled ? 'none' : 'block';
    button.querySelector('.soundOn').style.display = enabled ? 'block' : 'none';
  };
  toggle();
  function filtered(freq, q, g, rate) {
    const src = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      mix = ctx.createGain();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.loop = true;
    mix.gain.value = g;
    src.connect(f).connect(mix).connect(master);
    src.start();
    return mix;
  }
  function start() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);
    buffer = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 7), ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.54;
    }
    wind = filtered(310, 0.65, 0.41, 0.87);
    filtered(930, 1, 0.065, 0.92);
    water = filtered(1820, 0.47, 0.0001, 1.06);
    const swell = ctx.createOscillator(),
      mod = ctx.createGain();
    swell.frequency.value = 0.126;
    mod.gain.value = 0.071;
    swell.connect(mod).connect(wind.gain);
    swell.start();
  }
  function step() {
    const t = ctx.currentTime;
    if (t - lastStep < 0.235) return;
    lastStep = t;
    const src = ctx.createBufferSource(),
      g = ctx.createGain(),
      low = ctx.createBiquadFilter();
    low.frequency.value = 380 + Math.random() * 360;
    src.buffer = buffer;
    src.connect(low).connect(g).connect(master);
    g.gain.setValueAtTime(0.006, t);
    g.gain.exponentialRampToValueAtTime(0.73, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.119);
    src.start(t, Math.random() * 5);
    src.stop(t + 0.126);
  }
  button.onclick = async () => {
    try {
      if (!ctx) start();
      enabled = !enabled;
      if (enabled) await ctx.resume();
      master.gain.setTargetAtTime(enabled ? 0.41 : 0, ctx.currentTime, 0.095);
      if (!enabled)
        setTimeout(() => {
          if (!enabled) ctx.suspend();
        }, 500);
      toggle();
    } catch {
      enabled = false;
      toggle();
      button.title = '当前设备无法使用环境音';
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (enabled) {
      if (document.hidden) ctx.suspend();
      else ctx.resume();
    }
  });
  return {
    update(where, d) {
      if (!enabled) return;
      if (where !== lastName) {
        lastName = where;
        water.gain.setTargetAtTime(
          /溪|河|潭|浅滩|水绕/.test(where) ? 0.26 : 0.001,
          ctx.currentTime,
          0.68,
        );
        wind.gain.setTargetAtTime(
          /天梯|厅|林|井|崖顶/.test(where) ? 0.176 : 0.4,
          ctx.currentTime,
          0.72,
        );
      }
      const delta = Math.abs(d - previous);
      if (delta >= 0.77) {
        previous = d;
        if (delta < 2.2 && !/百龙天梯|出井/.test(where)) step();
      }
    },
  };
}
