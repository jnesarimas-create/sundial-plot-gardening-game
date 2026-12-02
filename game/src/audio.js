// SUNDIAL PLOT — audio.js
// Procedural Web Audio effects: no audio files, no network. Everything is
// guarded so a missing or suspended AudioContext can never break the game.

export function createAudio() {
  let ctx = null;
  let unlocked = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slide) {
    const ac = ensure();
    if (!ac || ac.state === 'suspended') return;
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slide) osc.frequency.exponentialRampToValueAtTime(slide, ac.currentTime + dur);
      g.gain.setValueAtTime(gain || 0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      osc.connect(g); g.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch { /* audio must never break play */ }
  }

  function noise(dur, gain) {
    const ac = ensure();
    if (!ac || ac.state === 'suspended') return;
    try {
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain || 0.05, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      const f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 1200;
      src.connect(f); f.connect(g); g.connect(ac.destination);
      src.start();
    } catch { /* audio must never break play */ }
  }

  return {
    unlock() {
      if (unlocked) return;
      unlocked = true;
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    click() { tone(660, 0.06, 'triangle', 0.05); },
    plant() { tone(320, 0.12, 'sine', 0.07, 240); noise(0.08, 0.03); },
    pour() { noise(0.35, 0.06); tone(440, 0.2, 'sine', 0.03, 330); },
    pluck() { tone(520, 0.1, 'triangle', 0.08, 780); },
    pat() { noise(0.1, 0.04); tone(200, 0.1, 'sine', 0.05, 160); },
    coin() { tone(880, 0.09, 'square', 0.04); setTimeout(() => tone(1320, 0.12, 'square', 0.04), 70); },
    chime() { tone(523, 0.3, 'sine', 0.06); setTimeout(() => tone(784, 0.4, 'sine', 0.05), 120); },
  };
}
