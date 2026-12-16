/**
 * playMeow — a tiny WebAudio cartoon cat.
 * Two syllables of "mee-ow" synthesized from scratch:
 * sawtooth vocal folds + sine octave harmonic, formant-ish
 * lowpass sweep, pitch glide up-then-down, gentle vibrato.
 * Returns true when the meow was actually scheduled
 * (false = autoplay policy blocked it / unsupported).
 */

let ctx: AudioContext | null = null;

type Syllable = {
  start: number;
  f0: number;
  fPeak: number;
  fEnd: number;
  dur: number;
  vol: number;
};

function meowSyllable(ac: AudioContext, s: Syllable) {
  const { start, f0, fPeak, fEnd, dur, vol } = s;

  const master = ac.createGain();
  master.connect(ac.destination);
  master.gain.setValueAtTime(0.0001, start);
  master.gain.exponentialRampToValueAtTime(vol, start + 0.055);
  master.gain.setValueAtTime(vol, start + dur * 0.52);
  master.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  // formant-ish filter — opens on the "ee", closes on the "ow"
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 5;
  filter.frequency.setValueAtTime(950, start);
  filter.frequency.linearRampToValueAtTime(2300, start + dur * 0.34);
  filter.frequency.linearRampToValueAtTime(720, start + dur);
  filter.connect(master);

  const bend = (o: OscillatorNode, mult: number) => {
    o.frequency.setValueAtTime(f0 * mult, start);
    o.frequency.exponentialRampToValueAtTime(fPeak * mult, start + dur * 0.32);
    o.frequency.exponentialRampToValueAtTime(fEnd * mult, start + dur * 0.94);
  };

  // vocal folds
  const saw = ac.createOscillator();
  saw.type = "sawtooth";
  bend(saw, 1);

  const sine = ac.createOscillator();
  sine.type = "sine";
  bend(sine, 2);
  const sineGain = ac.createGain();
  sineGain.gain.value = 0.45;
  sine.connect(sineGain);
  sineGain.connect(filter);
  saw.connect(filter);

  // happy vibrato
  const lfo = ac.createOscillator();
  lfo.frequency.value = 6.4;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = 13;
  lfo.connect(lfoGain);
  lfoGain.connect(saw.frequency);
  lfoGain.connect(sine.frequency);

  [saw, sine, lfo].forEach((o) => {
    o.start(start);
    o.stop(start + dur + 0.06);
  });
}

export function playMeow(volume = 0.26, when = 0): boolean {
  try {
    if (typeof window === "undefined") return false;
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;

    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    if (ctx.state === "suspended") return false;

    const t = ctx.currentTime + 0.04 + when;
    meowSyllable(ctx, { start: t, f0: 470, fPeak: 940, fEnd: 400, dur: 0.4, vol: volume });
    meowSyllable(ctx, { start: t + 0.52, f0: 540, fPeak: 1080, fEnd: 470, dur: 0.46, vol: volume * 0.92 });
    return true;
  } catch {
    return false;
  }
}

/**
 * playPurr — the low rumbling "brrrr" of a content cat.
 * Looping noise → lowpass ~260Hz, amplitude-modulated by a ~26Hz
 * tremolo (the purr rhythm), plus a warm 52Hz sine body.
 */
export function playPurr(volume = 0.16, when = 0, duration = 1.35): boolean {
  try {
    if (typeof window === "undefined") return false;
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;

    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    if (ctx.state === "suspended") return false;

    const t = ctx.currentTime + 0.04 + when;

    // looping noise buffer
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const ch = noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 265;
    filter.Q.value = 0.8;

    // purr tremolo — 26Hz amplitude modulation
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.18);
    gain.gain.setValueAtTime(volume, t + duration * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 26;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = volume * 0.55;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    // warm body tone
    const body = ctx.createOscillator();
    body.type = "sine";
    body.frequency.value = 52;
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, t);
    bodyGain.gain.exponentialRampToValueAtTime(volume * 0.5, t + 0.2);
    bodyGain.gain.setValueAtTime(volume * 0.5, t + duration * 0.7);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);

    src.start(t);
    body.start(t);
    lfo.start(t);
    const end = t + duration + 0.05;
    src.stop(end);
    body.stop(end);
    lfo.stop(end);
    return true;
  } catch {
    return false;
  }
}
