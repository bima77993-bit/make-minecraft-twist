// Synthesised sound cues.
//
// Every effect is a short oscillator sweep shaped by a gain envelope, so the
// game stays a handful of text files with no audio downloads. Browsers only
// allow audio after a gesture, so the context is created lazily on the first
// click and every cue is guarded: a missing sound must never break a run.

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

  // One oscillator that glides from `from` to `to` Hz and fades out.
  function sweep(from, to, seconds, shape, volume, delay = 0) {
    const ctx = audio();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = shape;
      osc.frequency.setValueAtTime(Math.max(20, from), start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
      gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.03);
    } catch {
      // A missing cue is never a reason for a run to fail.
    }
  }

  return {
    unlock() {
      const ctx = audio();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    mine() {
      sweep(190, 62, 0.11, 'square', 0.07);
      sweep(110, 55, 0.14, 'triangle', 0.05, 0.01);
    },
    place() {
      sweep(240, 160, 0.08, 'triangle', 0.1);
      sweep(480, 420, 0.05, 'sine', 0.04, 0.01);
    },
    pickup() {
      sweep(720, 760, 0.09, 'sine', 0.1);
      sweep(1080, 1120, 0.14, 'sine', 0.08, 0.07);
      sweep(1560, 1560, 0.18, 'sine', 0.05, 0.14);
    },
    flip() {
      sweep(240, 980, 0.42, 'sine', 0.12);
      sweep(150, 58, 0.5, 'triangle', 0.06);
    },
    land() {
      sweep(140, 72, 0.12, 'triangle', 0.07);
      sweep(320, 260, 0.07, 'sine', 0.03, 0.01);
    },
    hurt() {
      sweep(200, 44, 0.36, 'sawtooth', 0.11);
    },
    deny() {
      sweep(170, 95, 0.14, 'square', 0.08);
    },
    // A dry, low creak while the warning tile blinks.
    crack() {
      sweep(96, 58, 0.26, 'square', 0.045);
      sweep(150, 90, 0.18, 'triangle', 0.04, 0.06);
    },
    // The column letting go: a low thud with a few falling chips.
    crumble() {
      sweep(120, 34, 0.46, 'sawtooth', 0.1);
      sweep(300, 70, 0.22, 'square', 0.05, 0.04);
      sweep(640, 180, 0.16, 'triangle', 0.035, 0.1);
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((note, index) => {
        sweep(note, note, 0.24, 'triangle', 0.1, index * 0.12);
      });
      sweep(1568, 1568, 0.55, 'sine', 0.06, 0.64);
    },
  };
}
