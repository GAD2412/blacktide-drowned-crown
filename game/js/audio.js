// Sound, synthesised with the Web Audio API: surf and wind beds that swell with speed,
// creaking timbers, the boom and rumble of a broadside, splashes, splintering hits, the
// bosun's bell and a short horn phrase for victory and defeat. Starts on the first click.

export function createAudio() {
  let ctx = null;
  let master, surf, wind, surfFilter, windFilter, noise;

  function noiseBuffer(sec = 2) {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02; // brown-ish
      d[i] = last * 3.5 + w * 0.15;
    }
    return b;
  }
  function loop(filterType, freq, gain) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(master);
    src.start();
    return [g, f];
  }

  const api = {
    get ready() {
      return !!ctx;
    },
    start() {
      if (ctx) return;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.8 * (api.volume ?? 1);
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
      noise = noiseBuffer(3);
      [surf, surfFilter] = loop('lowpass', 520, 0.32);
      [wind, windFilter] = loop('bandpass', 900, 0.05);
    },
    /** Per-frame bed levels from speed and wind. */
    ambience(speed, windStrength, t, fog) {
      if (!ctx) return;
      const now = ctx.currentTime;
      surf.gain.setTargetAtTime(0.22 + 0.04 * Math.sin(t * 0.7) + speed * 0.02, now, 0.3);
      surfFilter.frequency.setTargetAtTime(380 + speed * 50 + 120 * Math.sin(t * 0.43), now, 0.4);
      wind.gain.setTargetAtTime(0.03 + windStrength * 0.04 + fog * 0.05, now, 0.5);
      windFilter.frequency.setTargetAtTime(700 + 400 * Math.sin(t * 0.31) + fog * -300, now, 0.6);
      if (Math.random() < 0.004) api.creak();
    },
    cannon(dist = 0, delay = 0) {
      if (!ctx) return;
      const t = ctx.currentTime + delay + dist / 340;
      const att = Math.max(0.08, 1 - dist / 700);
      // the crack
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(2400, t);
      f.frequency.exponentialRampToValueAtTime(140, t + 0.9);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1.3 * att, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
      src.connect(f).connect(g).connect(master);
      src.start(t, Math.random() * 2, 1.7);
      // the body thump
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(32, t + 0.5);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.9 * att, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      o.connect(og).connect(master);
      o.start(t);
      o.stop(t + 0.8);
    },
    splash(dist = 0) {
      if (!ctx) return;
      const t = ctx.currentTime + dist / 340;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 900;
      const g = ctx.createGain();
      const a = Math.max(0.05, 0.5 - dist / 600);
      g.gain.setValueAtTime(a, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      src.connect(f).connect(g).connect(master);
      src.start(t, Math.random() * 2, 0.7);
    },
    hit(dist = 0) {
      if (!ctx) return;
      const t = ctx.currentTime + dist / 340;
      const a = Math.max(0.1, 1 - dist / 600);
      for (let k = 0; k < 3; k++) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.setValueAtTime(180 + Math.random() * 260, t + k * 0.02);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18 * a, t + k * 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + k * 0.02 + 0.12);
        o.connect(g).connect(master);
        o.start(t + k * 0.02);
        o.stop(t + 0.3);
      }
      api.cannon(dist + 200, 0);
    },
    creak() {
      if (!ctx) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(70 + Math.random() * 40, t);
      o.frequency.linearRampToValueAtTime(55 + Math.random() * 30, t + 0.7);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 600;
      f.Q.value = 6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.2);
      g.gain.linearRampToValueAtTime(0, t + 0.8);
      o.connect(f).connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.9);
    },
    bell(n = 1) {
      if (!ctx) return;
      for (let k = 0; k < n; k++) {
        const t = ctx.currentTime + k * 0.32;
        for (const [fr, a] of [[880, 0.12], [2210, 0.05], [1320, 0.04]]) {
          const o = ctx.createOscillator();
          o.frequency.value = fr;
          const g = ctx.createGain();
          g.gain.setValueAtTime(a, t);
          g.gain.exponentialRampToValueAtTime(0.0008, t + 1.4);
          o.connect(g).connect(master);
          o.start(t);
          o.stop(t + 1.5);
        }
      }
    },
    /** A short horn phrase: rising for a victory, falling for a defeat. */
    phrase(win) {
      if (!ctx) return;
      const notes = win ? [293.7, 370, 440, 587.3] : [440, 392, 349.2, 293.7];
      notes.forEach((fr, i) => {
        const t = ctx.currentTime + i * 0.28;
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = fr;
        const o2 = ctx.createOscillator();
        o2.type = 'sawtooth';
        o2.frequency.value = fr * 1.003;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1400;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.05);
        g.gain.setTargetAtTime(0.0001, t + (i === notes.length - 1 ? 0.9 : 0.24), 0.12);
        o.connect(f);
        o2.connect(f);
        f.connect(g).connect(master);
        o.start(t);
        o2.start(t);
        o.stop(t + 2);
        o2.stop(t + 2);
      });
    },
    setVolume(v) {
      api.volume = v;
      if (master) master.gain.value = 0.8 * v;
    },
    /**
     * Battle drums: a low frame drum and a snare-like rattle on a slow 6/8, louder as the guns
     * come near (intensity 0..1). The boss adds a drone a fifth below. Scheduled a bar ahead.
     */
    drums(intensity, boss, enabled) {
      if (!ctx) return;
      const now = ctx.currentTime;
      if (!api._drum) {
        api._drum = { next: now + 0.1, beat: 0, level: 0 };
        const dg = ctx.createGain();
        dg.gain.value = 0;
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 55;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 220;
        o.connect(f).connect(dg).connect(master);
        o.start();
        api._drone = dg;
      }
      const d = api._drum;
      d.level += ((enabled ? intensity : 0) - d.level) * 0.02;
      api._drone.gain.setTargetAtTime(boss && enabled ? 0.05 * d.level : 0, now, 0.8);
      if (d.level < 0.03) {
        d.next = Math.max(d.next, now + 0.05);
        return;
      }
      const beatLen = 60 / (96 + 30 * d.level) / 2;
      while (d.next < now + 0.25) {
        const t = d.next;
        const step = d.beat % 6;
        if (step === 0 || step === 3 || (step === 5 && d.level > 0.6)) {
          const o = ctx.createOscillator();
          o.frequency.setValueAtTime(step === 0 ? 92 : 70, t);
          o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.32 * d.level, t);
          g.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
          o.connect(g).connect(master);
          o.start(t);
          o.stop(t + 0.4);
        }
        if (step === 2 || step === 4) {
          const src = ctx.createBufferSource();
          src.buffer = noise;
          const f = ctx.createBiquadFilter();
          f.type = 'highpass';
          f.frequency.value = 1800;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.18 * d.level, t);
          g.gain.exponentialRampToValueAtTime(0.0005, t + 0.12);
          src.connect(f).connect(g).connect(master);
          src.start(t, Math.random() * 2);
          src.stop(t + 0.15);
        }
        d.beat++;
        d.next += beatLen;
      }
    },
    /** A gull's cry: two falling chirps. */
    gull(dist = 100) {
      if (!ctx) return;
      const att = Math.max(0.02, 0.09 * (1 - dist / 400));
      for (let k = 0; k < 2; k++) {
        const t = ctx.currentTime + k * 0.22;
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(1900 - k * 150, t);
        o.frequency.exponentialRampToValueAtTime(1100, t + 0.18);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(att, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + 0.22);
      }
    },
    /** A rising fanfare for a promotion or a feat. */
    fanfare() {
      api.bell(2);
      api.phrase(true);
    },
    click() {
      if (!ctx) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.frequency.value = 1500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.06);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.08);
    },
  };
  return api;
}
