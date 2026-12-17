/* Synthesised sound effects (no files). SC.sfx('hit'), SC.sfxT('hit') = throttled. */
(function () {
  let ctx = null;
  const vol = () => (SC.store.abMute === '1' ? 0 : (+(SC.store.abVol || 60)) / 100);
  const tone = (f, d, type, v, slide) => {
    if (!vol()) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime((v || 0.2) * vol(), t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* audio unavailable */ }
  };
  const seq = (fs, gap, d, type, v) => fs.forEach((f, i) => setTimeout(() => tone(f, d, type, v), i * gap));
  const P = {
    click: () => tone(660, 0.06, 'triangle', 0.15),
    buy: () => seq([880, 1320], 60, 0.09, 'square', 0.08),
    sell: () => tone(520, 0.15, 'triangle', 0.15, 260),
    merge: () => seq([523, 659, 784, 1046], 60, 0.12, 'triangle', 0.15),
    hit: () => tone(180, 0.07, 'sawtooth', 0.06, 90),
    crit: () => tone(320, 0.14, 'square', 0.1, 120),
    heal: () => tone(700, 0.12, 'sine', 0.06, 1000),
    death: () => tone(240, 0.3, 'sawtooth', 0.08, 60),
    win: () => seq([523, 659, 784, 1046, 1318], 90, 0.18, 'triangle', 0.18),
    lose: () => seq([392, 330, 262, 196], 120, 0.22, 'sawtooth', 0.08),
    ready: () => tone(440, 0.12, 'square', 0.08, 880),
  };
  SC.sfx = (k) => P[k] && P[k]();
  let last = 0;
  SC.sfxT = (k) => { const n = performance.now(); if (n - last > 45) { last = n; SC.sfx(k); } };
})();
