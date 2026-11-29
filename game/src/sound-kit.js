// Synthesised sound cues: each effect is a short oscillator sweep, so the game
// stays a handful of text files with no audio downloads. Browsers only start
// audio after a gesture, so every call is guarded and stays silent until the
// player has clicked.

export function createSoundKit() {
  let context = null;

  function audio() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
      return context;
    } catch {
      return null;
    }
  }

  // A sine-ish chirp from one pitch to another with a quick fade out.
  function chirp(from, to, seconds, shape, volume, delay = 0) {
    const ctx = audio();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = shape;
      osc.frequency.setValueAtTime(from, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.03);
    } catch {
      // A missing cue must never be the reason a run fails.
    }
  }

  return {
    unlock() {
      const ctx = audio();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    mine() {
      chirp(210, 68, 0.11, 'square', 0.075);
      chirp(120, 60, 0.14, 'triangle', 0.05, 0.01);
    },
    place() {
      chirp(260, 170, 0.07, 'triangle', 0.1);
    },
    pickup() {
      chirp(760, 780, 0.09, 'sine', 0.11);
      chirp(1140, 1160, 0.15, 'sine', 0.09, 0.07);
      chirp(1520, 1520, 0.18, 'sine', 0.05, 0.14);
    },
    flip() {
      chirp(280, 1040, 0.4, 'sine', 0.12);
      chirp(140, 62, 0.45, 'triangle', 0.055);
    },
    hurt() {
      chirp(220, 48, 0.34, 'sawtooth', 0.12);
    },
    deny() {
      chirp(160, 100, 0.13, 'square', 0.085);
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((note, i) => chirp(note, note, 0.24, 'triangle', 0.11, i * 0.12));
      chirp(1568, 1568, 0.5, 'sine', 0.06, 0.62);
    },
  };
}
