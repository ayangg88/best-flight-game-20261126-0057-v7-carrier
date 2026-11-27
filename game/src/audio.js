// All sound is synthesized with WebAudio: an engine drone, rain hiss, the
// thud of a trap, thunder after lightning, and the LSO wave-off klaxon.
// Nothing is loaded from a file, so the game stays silent until the player
// first presses a key (browsers require a gesture before audio starts).

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let rainGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return false;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitched by throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 52;
    const engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sawtooth';
    engineOsc2.frequency.value = 54.5;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();

    // Rain: looped white noise through a band-pass, quiet and steady.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2400;
    rainFilter.Q.value = 0.4;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    noise.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    noise.start();
    return true;
  }

  /** Start audio after the player's first gesture; safe to call any time. */
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
  }

  function noiseBurst(seconds, frequency, gainValue, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  function tone(frequency, seconds, gainValue, type = 'sine', delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  return {
    unlock,
    /** Continuous engine/rain levels from the flight state, each frame. */
    update({ throttle, flying, raining }) {
      if (!ctx) return;
      const target = flying ? 0.05 + throttle * 0.10 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
      if (engineOsc) engineOsc.frequency.setTargetAtTime(46 + throttle * 55, ctx.currentTime, 0.2);
      rainGain.gain.setTargetAtTime(raining ? 0.035 : 0, ctx.currentTime, 0.4);
    },
    /** The arrestor wire catching: a low thud plus a metallic snap. */
    trap() {
      noiseBurst(0.25, 300, 0.9);
      tone(68, 0.3, 0.7, 'triangle');
      tone(1240, 0.08, 0.25, 'square');
    },
    /** A bolter: the engine spools up and the jet goes around. */
    bolter() {
      tone(220, 0.5, 0.3, 'sawtooth');
      tone(330, 0.5, 0.25, 'sawtooth', 0.12);
    },
    /** A crash: a heavy low boom. */
    crash() {
      noiseBurst(0.9, 160, 1.0);
      tone(42, 0.8, 0.8, 'sine');
    },
    /** Thunder, a beat after the lightning flash. */
    thunder() {
      noiseBurst(1.6, 120, 0.55, 0.4);
      noiseBurst(1.1, 90, 0.35, 0.9);
    },
    /** The LSO wave-off klaxon: two sharp blasts. */
    waveoff() {
      tone(880, 0.16, 0.35, 'square');
      tone(880, 0.16, 0.35, 'square', 0.22);
    },
    /** A short blip when a menu choice lands. */
    blip() {
      tone(660, 0.07, 0.2, 'sine');
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
