// ============================================================
// PHINE-ERP — WONDER AUDIO engine
// A tiny WebAudio synthesizer for the Focus Café soundscapes,
// the quest chimes, capsule pops and the café timer bell.
// No audio files — everything is generated, so nothing loads.
// ============================================================

"use client";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// ---------------- one-shot chimes ----------------

function tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = ac.currentTime + delay;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function chimeQuest(): void {
  tone(660, 0.16, "sine", 0.16);
  tone(880, 0.22, "sine", 0.14, 0.09);
  tone(1100, 0.3, "sine", 0.1, 0.18);
}

export function chimeCoin(): void {
  tone(1180, 0.1, "triangle", 0.14);
  tone(1560, 0.14, "triangle", 0.1, 0.06);
}

export function chimePop(): void {
  tone(520, 0.06, "sine", 0.18);
  tone(300, 0.09, "sine", 0.12, 0.02);
}

export function chimeBell(): void {
  // gentle café chime — triad
  tone(784, 0.9, "sine", 0.12);
  tone(988, 0.9, "sine", 0.09, 0.02);
  tone(1175, 1.2, "sine", 0.08, 0.04);
}

export function chimeCrack(): void {
  tone(190, 0.08, "square", 0.12);
  tone(340, 0.1, "triangle", 0.08, 0.03);
  tone(520, 0.12, "sine", 0.06, 0.07);
}

export function chimeHeart(): void {
  tone(990, 0.12, "sine", 0.08);
  tone(1320, 0.16, "sine", 0.05, 0.06);
}

export function chimeWhoosh(): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = "sine";
  const t0 = ac.currentTime;
  osc.frequency.setValueAtTime(320, t0);
  osc.frequency.exponentialRampToValueAtTime(1100, t0 + 0.5);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.1, t0 + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + 0.6);
}

// ---------------- looping soundscapes ----------------

export type Soundscape = "rain" | "cafe" | "vinyl" | "thunder";

interface Channel {
  source: AudioBufferSourceNode | null;
  gain: GainNode | null;
  extra: AudioNode[];
}

const channels: Record<string, Channel> = {};

function noiseBuffer(ac: AudioContext, kind: "white" | "brown"): AudioBuffer {
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") data[i] = w * 0.5;
    else {
      last = (last + 0.02 * w) / 1.02;
      data[i] = last * 3.5;
    }
  }
  return buf;
}

function stopChannel(key: string): void {
  const ch = channels[key];
  if (!ch) return;
  try { ch.source?.stop(); } catch { /* already stopped */ }
  ch.gain?.disconnect();
  ch.extra.forEach((n) => n.disconnect());
  delete channels[key];
}

export function setSoundscape(key: Soundscape, volume: number): void {
  const ac = audio();
  if (!ac) return;
  if (volume <= 0) {
    stopChannel(key);
    return;
  }
  let ch = channels[key];
  if (ch && ch.gain) {
    ch.gain.gain.setTargetAtTime(volume * 0.32, ac.currentTime, 0.2);
    return;
  }
  stopChannel(key);
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, key === "thunder" ? "brown" : key === "rain" ? "white" : "brown");
  src.loop = true;
  const gain = ac.createGain();
  gain.gain.value = 0;
  const extra: AudioNode[] = [];
  if (key === "rain") {
    const hp = ac.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 900;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 6500;
    src.connect(hp).connect(lp).connect(gain);
    extra.push(hp, lp);
  } else if (key === "cafe") {
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 480;
    src.connect(lp).connect(gain);
    extra.push(lp);
    // warm bubble of murmur: slow LFO on the gain
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.value = 0.35;
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
    extra.push(lfo, lfoGain);
  } else if (key === "vinyl") {
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2400;
    bp.Q.value = 0.7;
    src.connect(bp).connect(gain);
    extra.push(bp);
  } else {
    src.connect(gain);
  }
  gain.connect(ac.destination);
  src.start();
  gain.gain.setTargetAtTime(volume * 0.32, ac.currentTime, 0.4);
  channels[key] = { source: src, gain, extra };
}

export function stopAllSoundscapes(): void {
  (["rain", "cafe", "vinyl", "thunder"] as Soundscape[]).forEach((k) => stopChannel(k));
}
