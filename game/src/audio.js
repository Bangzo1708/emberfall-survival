// EMBERFALL — tiny synthesised sounds. No audio files: every effect is a short
// WebAudio oscillator, created only after the first user gesture.
export function createAudio() {
  let ctx = null;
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
  function tone(freq, dur, type, gain, slideTo) {
    const ac = ensure();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur + 0.02);
    } catch {
      // Sound is garnish; a failure never stops the game.
    }
  }
  return {
    unlock() {
      ensure();
    },
    gather() {
      tone(520, 0.12, 'triangle', 0.12, 780);
    },
    build() {
      tone(180, 0.18, 'square', 0.1, 320);
      tone(360, 0.1, 'triangle', 0.08);
    },
    swing() {
      tone(300, 0.09, 'sawtooth', 0.05, 140);
    },
    hit() {
      tone(220, 0.15, 'sawtooth', 0.12, 90);
    },
    hurt() {
      tone(140, 0.25, 'sawtooth', 0.14, 70);
    },
    wraithDie() {
      tone(660, 0.3, 'sine', 0.12, 110);
    },
    eat() {
      tone(440, 0.1, 'triangle', 0.1, 660);
    },
    nightfall() {
      tone(98, 0.8, 'sine', 0.12, 65);
    },
    dawn() {
      tone(262, 0.4, 'sine', 0.1, 523);
    },
  };
}
