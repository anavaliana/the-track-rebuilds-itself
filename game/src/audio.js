// Procedural WebAudio: engine pitch follows speed, and every game event
// gets a little synthesized voice. No audio files, nothing to download.
// Created lazily on the first user gesture, as browsers require.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.2, filterFreq = 1200, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    engine(speedRatio, racing) {
      if (!ctx || !engineOsc) return;
      const target = racing ? 55 + speedRatio * 165 : 0;
      engineOsc.frequency.setTargetAtTime(Math.max(40, target), ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.05 + speedRatio * 0.05 : 0, ctx.currentTime, 0.1);
    },
    play(eventType) {
      if (!ctx) return;
      switch (eventType) {
        case 'countdown-beep': tone(440, 0.16, 'square', 0.18); break;
        case 'go': tone(880, 0.45, 'square', 0.22); break;
        case 'false-start': tone(180, 0.5, 'sawtooth', 0.2, 90); break;
        case 'pickup': tone(660, 0.09, 'square', 0.14); tone(990, 0.12, 'square', 0.14, null, 0.07); break;
        case 'item-ready': tone(1175, 0.14, 'triangle', 0.18); break;
        case 'boost': case 'drift-boost': case 'ramp':
          noise(0.5, 0.22, 700); tone(220, 0.45, 'sawtooth', 0.1, 660); break;
        case 'hit': case 'bump': noise(0.22, 0.28, 300); tone(120, 0.25, 'square', 0.16, 60); break;
        case 'shield-block': tone(1568, 0.2, 'sine', 0.2, 2093); break;
        case 'storm': noise(0.4, 0.3, 2600); tone(1600, 0.35, 'sawtooth', 0.12, 200); break;
        case 'swap': tone(520, 0.3, 'sine', 0.18, 1040); break;
        case 'meteor-land': noise(0.5, 0.3, 180); break;
        case 'lap': tone(784, 0.14, 'square', 0.16); tone(1047, 0.2, 'square', 0.16, null, 0.12); break;
        case 'achievement':
          [784, 988, 1319].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, null, i * 0.09));
          break;
        case 'finished':
          [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'square', 0.17, null, i * 0.16));
          break;
        default: break;
      }
    },
  };
}
