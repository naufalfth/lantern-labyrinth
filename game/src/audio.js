// Synthesised WebAudio sounds — no audio files. Starts on first user gesture.
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  const ac = ensure();
  if (!ac || muted) return;
  const start = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.001, start + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

export const sound = {
  unlock() { ensure(); },
  toggleMute() { muted = !muted; return muted; },
  get muted() { return muted; },
  pickup() { tone(880, 0.12, 'sine', 0.1); tone(1320, 0.1, 'sine', 0.06, 0.05); },
  shard() { tone(523, 0.16, 'triangle', 0.14); tone(784, 0.2, 'triangle', 0.12, 0.08); tone(1046, 0.3, 'triangle', 0.1, 0.16); },
  gate() { tone(196, 0.4, 'sawtooth', 0.07, 0, 392); tone(587, 0.35, 'triangle', 0.1, 0.18); },
  portal() { tone(300, 0.3, 'sine', 0.12, 0, 1200); },
  hurt() { tone(220, 0.25, 'square', 0.12, 0, 90); },
  clear() { tone(523, 0.15, 'triangle', 0.13); tone(659, 0.15, 'triangle', 0.13, 0.12); tone(784, 0.15, 'triangle', 0.13, 0.24); tone(1046, 0.35, 'triangle', 0.14, 0.36); },
  over(win) {
    if (win) { this.clear(); tone(1318, 0.5, 'triangle', 0.12, 0.55); }
    else { tone(392, 0.3, 'triangle', 0.12); tone(311, 0.3, 'triangle', 0.12, 0.25); tone(233, 0.55, 'triangle', 0.12, 0.5); }
  },
};
