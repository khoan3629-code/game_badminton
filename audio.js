// Âm thanh tổng hợp thời gian thực (Web Audio API): tiếng vợt, giày, cầu, khán giả
window.BadmintonAudio = (function () {
  let ctx = null;
  let master = null;
  let enabled = true;
  let noiseBuf = null;
  let ambience = null;

  function init() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = enabled ? 1 : 0;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function toggle() {
    enabled = !enabled;
    if (master) master.gain.value = enabled ? 1 : 0;
    return enabled;
  }

  function getNoise() {
    if (!noiseBuf) {
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  // Tiếng rì rầm nền của nhà thi đấu
  function startAmbience() {
    init();
    if (!ctx || ambience) return;
    const src = ctx.createBufferSource();
    src.buffer = getNoise(); src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0.04;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.3;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.014;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(); lfo.start();
    ambience = { src, g };
  }

  // Khán giả reo hò + vỗ tay
  function playCrowdCheer(intensity = 1) {
    if (!enabled) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 2.3;

    const src = ctx.createBufferSource();
    src.buffer = getNoise(); src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(650, now);
    bp.frequency.linearRampToValueAtTime(1050, now + 0.4);
    bp.frequency.linearRampToValueAtTime(760, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.3 * intensity, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(now, Math.random()); src.stop(now + dur + 0.05);

    const claps = Math.floor(45 * intensity);
    for (let i = 0; i < claps; i++) {
      const t0 = now + 0.1 + Math.random() * 1.8;
      const c = ctx.createBufferSource();
      c.buffer = getNoise();
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 1300 + Math.random() * 1300; f.Q.value = 1.4;
      const cg = ctx.createGain();
      const v = (0.04 + Math.random() * 0.06) * intensity * (1 - (t0 - now) / 2.3);
      cg.gain.setValueAtTime(Math.max(0.001, v), t0);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
      c.connect(f); f.connect(cg); cg.connect(master);
      c.start(t0, Math.random() * 1.5, 0.06);
    }
  }

  // Tiếng "Ồ!" của khán giả sau cú đập uy lực
  function playCrowdOoh() {
    if (!enabled) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = getNoise(); src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(380, now);
    bp.frequency.linearRampToValueAtTime(520, now + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(now, Math.random()); src.stop(now + 0.95);
  }

  function playHit(type = 'clear') {
    if (!enabled) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type === 'smash' ? 'sawtooth' : 'triangle';
    const startFreq = type === 'smash' ? 620 : type === 'drop' ? 380 : 480;
    const endFreq = type === 'smash' ? 110 : 140;
    const vol = type === 'smash' ? 0.42 : type === 'drop' ? 0.18 : 0.28;
    const dur = type === 'smash' ? 0.14 : 0.09;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(now); osc.stop(now + dur);

    const n = ctx.createBufferSource();
    n.buffer = getNoise();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = type === 'smash' ? 1800 : 1300;
    filter.Q.value = 1.4;
    const nGain = ctx.createGain();
    const nd = type === 'smash' ? 0.12 : 0.07;
    nGain.gain.setValueAtTime(type === 'smash' ? 0.45 : 0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + nd);
    n.connect(filter); filter.connect(nGain); nGain.connect(master);
    n.start(now, Math.random(), nd + 0.02);
  }

  function playShoeSqueak() {
    if (!enabled) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 2400 + Math.random() * 500;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base + 350, now + 0.035);
    osc.frequency.linearRampToValueAtTime(base - 200, now + 0.07);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain); gain.connect(master);
    osc.start(now); osc.stop(now + 0.08);
  }

  function playBounce(isNet = false) {
    if (!enabled) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isNet ? 210 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.08);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain); gain.connect(master);
    osc.start(now); osc.stop(now + 0.09);
  }

  function playScore(isPlayer1 = true) {
    if (!enabled) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isPlayer1 ? [523.25, 659.25, 783.99] : [440, 392, 349.23];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.12, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.22);
      osc.connect(gain); gain.connect(master);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.23);
    });
  }

  return { init, toggle, startAmbience, playCrowdCheer, playCrowdOoh, playHit, playShoeSqueak, playBounce, playScore };
})();
