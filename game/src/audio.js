// Tiny WebAudio synth: no audio files, no network — a few oscillator blips
// for steps, strikes, pickups and the bell. Silent until the first keypress
// creates the context, and safe when audio is unavailable.
export function createAudio() {
  let ctx = null;
  let muted = false;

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

  function blip(freq, dur, type, gain) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      if (ac.state === 'suspended') ac.resume();
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type || 'square';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.04, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      // Audio is decoration: never let it break the game.
    }
  }

  return {
    step() { blip(220, 0.05, 'triangle', 0.02); },
    strike() { blip(140, 0.09, 'sawtooth', 0.05); },
    hurt() { blip(90, 0.16, 'sawtooth', 0.06); },
    pickup() { blip(660, 0.08, 'sine', 0.05); blip(880, 0.1, 'sine', 0.04); },
    bell() { blip(520, 0.5, 'sine', 0.06); blip(780, 0.4, 'sine', 0.03); },
    toggleMute() { muted = !muted; return muted; },
  };
}
