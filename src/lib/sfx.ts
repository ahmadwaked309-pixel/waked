import type { SfxCue } from '../types/show.ts';

let audioCtx: AudioContext | null = null;
let sfxMuted = false;
let activeRingStop: (() => void) | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || sfxMuted) return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function stopPhoneRing(): void {
  if (activeRingStop) {
    const fn = activeRingStop;
    activeRingStop = null;
    fn();
  }
}

export function startPhoneRing(durationSec = 5): () => void {
  stopPhoneRing();
  const ctx = getCtx();
  if (!ctx) return () => {};

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(1, now);
  master.connect(ctx.destination);

  const oscillators: OscillatorNode[] = [];
  // Four crisp dual-tone ring bursts spanning the full 5 seconds
  const burstStarts: number[] = [];
  for (let cycle = 0; cycle * 1.4 < durationSec - 0.15; cycle += 1) {
    const base = cycle * 1.4;
    if (base + 0.15 <= durationSec) burstStarts.push(base);
    if (base + 0.55 <= durationSec) burstStarts.push(base + 0.4);
  }

  for (const offset of burstStarts) {
    const burstLen = Math.min(0.3, Math.max(0.12, durationSec - offset));
    for (const freq of [440, 480]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.095, now + offset + 0.015);
      gain.gain.setValueAtTime(0.095, now + offset + Math.max(0.02, burstLen - 0.04));
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + burstLen);
      osc.connect(gain).connect(master);
      osc.start(now + offset);
      osc.stop(now + offset + burstLen + 0.02);
      oscillators.push(osc);
    }
  }

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(Math.max(0.001, master.gain.value), t);
      master.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
      for (const osc of oscillators) {
        try {
          osc.stop(t + 0.03);
        } catch {
          // Oscillator already finished
        }
      }
    } catch {
      // Ignore closed AudioContext errors
    }
  };

  activeRingStop = stop;
  return stop;
}

export function setSfxMuted(muted: boolean): void {
  sfxMuted = muted;
  if (muted) stopPhoneRing();
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function playSfx(cue: SfxCue): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  switch (cue) {
    case 'question': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.28);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
      break;
    }

    case 'crash': {
      // Thud + spilled ceramic clatter ("طاخ!")
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(160, now);
      thud.frequency.exponentialRampToValueAtTime(38, now + 0.22);
      thudGain.gain.setValueAtTime(0.32, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      thud.connect(thudGain).connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.28);

      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.45);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900, now);
      filter.Q.setValueAtTime(0.9, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      noise.connect(filter).connect(nGain).connect(ctx.destination);
      noise.start(now);
      break;
    }

    case 'record_scratch': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(1200, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.28);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
      break;
    }

    case 'drum': {
      // Distant festive Levantine zaffe darbuka pattern (dum-tak-tak-dum)
      const hits = [
        { t: 0, freq: 115, dur: 0.18, vol: 0.24 },
        { t: 0.18, freq: 240, dur: 0.09, vol: 0.13 },
        { t: 0.32, freq: 255, dur: 0.09, vol: 0.13 },
        { t: 0.48, freq: 115, dur: 0.2, vol: 0.24 },
        { t: 0.68, freq: 240, dur: 0.1, vol: 0.14 },
      ];
      for (const h of hits) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(h.freq * 1.4, now + h.t);
        osc.frequency.exponentialRampToValueAtTime(h.freq * 0.65, now + h.t + h.dur);
        gain.gain.setValueAtTime(h.vol, now + h.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + h.t + h.dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + h.t);
        osc.stop(now + h.t + h.dur + 0.02);
      }
      break;
    }

    case 'boom': {
      // Dramatic Scandal Button buzzer + deep boom
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.55);
      subGain.gain.setValueAtTime(0.38, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      sub.connect(subGain).connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.65);

      const buzz1 = ctx.createOscillator();
      const buzz2 = ctx.createOscillator();
      const bGain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, now);
      buzz1.type = 'sawtooth';
      buzz2.type = 'square';
      buzz1.frequency.setValueAtTime(165, now);
      buzz2.frequency.setValueAtTime(154, now);
      bGain.gain.setValueAtTime(0.14, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      buzz1.connect(lp);
      buzz2.connect(lp);
      lp.connect(bGain).connect(ctx.destination);
      buzz1.start(now);
      buzz2.start(now);
      buzz1.stop(now + 0.5);
      buzz2.stop(now + 0.5);
      break;
    }

    case 'horn': {
      const notes = [311.13, 392, 466.16];
      for (const freq of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, now);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(lp).connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.45);
      }
      break;
    }

    case 'applause': {
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 1.35);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1350, now);
      bp.Q.setValueAtTime(0.65, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.22);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.85);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      noise.connect(bp).connect(gain).connect(ctx.destination);
      noise.start(now);
      break;
    }

    case 'ring': {
      // Classic dual-burst phone ring
      for (const start of [0, 0.36]) {
        for (const freq of [440, 480]) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + start);
          gain.gain.setValueAtTime(0.09, now + start);
          gain.gain.setValueAtTime(0.09, now + start + 0.24);
          gain.gain.exponentialRampToValueAtTime(0.001, now + start + 0.28);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + start);
          osc.stop(now + start + 0.3);
        }
      }
      break;
    }

    case 'reveal': {
      const freqs = [523.25, 659.25, 783.99];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.06);
        gain.gain.setValueAtTime(0.13, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.34);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.36);
      });
      break;
    }

    case 'point': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.07);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
      break;
    }

    case 'tick': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(720, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
      break;
    }

    case 'fanfare': {
      const melody = [
        { f: 440, t: 0, d: 0.14 },
        { f: 554.37, t: 0.13, d: 0.14 },
        { f: 659.25, t: 0.26, d: 0.16 },
        { f: 880, t: 0.42, d: 0.45 },
      ];
      for (const n of melody) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.14, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.03);
      }
      break;
    }
  }
}
