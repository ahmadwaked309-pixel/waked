import type { Emotion, Speaker, VoiceMode } from '../types/show.ts';
import { prepareMakrSpeech } from './makrPhonetics.ts';

export interface SpeakPayload {
  speaker: Speaker;
  text: string;
  emotion?: Emotion;
  volumeBoost?: number;
}

const blobUrlCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();
const REQUEST_TIMEOUT_MS = 18_000;
const PREFETCH_COOLDOWN_MS = 45_000;
const PCM_SAMPLE_RATE = 24_000;

let prefetchCooldownUntil = 0;
let currentAudio: HTMLAudioElement | null = null;
let currentAbort: AbortController | null = null;
let playbackCtx: AudioContext | null = null;
let activeSources: AudioBufferSourceNode[] = [];
let streamPaused = false;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeToken = 0;
let lastSynthCancelAt = 0;
let deviceSpeakTimer: number | null = null;
let deviceWatchdogTimer: number | null = null;
let preferredDeviceTier: 0 | 1 | 2 = 0;

function prepareGeminiText(raw: string): string {
  return prepareMakrSpeech(raw, { softQaf: false, keepTags: true });
}

function cacheKey(payload: SpeakPayload): string {
  return `${payload.speaker}|${payload.emotion ?? 'warm'}|${prepareGeminiText(payload.text)}`;
}

function getPlaybackCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!playbackCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      playbackCtx = new Ctor({ sampleRate: PCM_SAMPLE_RATE });
    } catch {
      playbackCtx = new Ctor();
    }
    // Play a 1-sample silent buffer once while inside a user gesture to unlock iOS/Safari audio
    try {
      const silent = playbackCtx.createBuffer(1, 1, PCM_SAMPLE_RATE);
      const src = playbackCtx.createBufferSource();
      src.buffer = silent;
      src.connect(playbackCtx.destination);
      src.start(0);
    } catch {
      // Ignore unlock probe failure
    }
  }
  if (playbackCtx.state === 'suspended') {
    void playbackCtx.resume().catch(() => {});
  }
  return playbackCtx;
}

async function ensureCtxRunning(ctx: AudioContext): Promise<boolean> {
  if (ctx.state === 'running') return true;
  if (ctx.state === 'closed') return false;
  try {
    await Promise.race([
      ctx.resume(),
      new Promise<void>((resolve) => window.setTimeout(resolve, 450)),
    ]);
  } catch {
    // Ignore
  }
  return (ctx.state as AudioContextState) === 'running';
}

function buildOutputChain(ctx: AudioContext, volumeBoost = 1): AudioNode {
  const boost = Math.max(0.2, Math.min(volumeBoost, 2.0));
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(boost, ctx.currentTime);
  if (boost > 1.05) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-6, ctx.currentTime);
    limiter.knee.setValueAtTime(10, ctx.currentTime);
    limiter.ratio.setValueAtTime(12, ctx.currentTime);
    limiter.attack.setValueAtTime(0.003, ctx.currentTime);
    limiter.release.setValueAtTime(0.14, ctx.currentTime);
    gain.connect(limiter).connect(ctx.destination);
    return gain;
  }
  gain.connect(ctx.destination);
  return gain;
}

function encodeWavBlob(pcmChunks: Uint8Array[]): Blob {
  let totalBytes = 0;
  for (const c of pcmChunks) totalBytes += c.byteLength;
  const buffer = new ArrayBuffer(44 + totalBytes);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, PCM_SAMPLE_RATE, true);
  view.setUint32(28, PCM_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalBytes, true);

  const out = new Uint8Array(buffer, 44);
  let offset = 0;
  for (const c of pcmChunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export function warmDeviceVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.getVoices();
  } catch {
    // Ignore
  }
}

export async function fetchTtsAudioUrl(
  payload: SpeakPayload,
  externalSignal?: AbortSignal,
): Promise<string> {
  const key = cacheKey(payload);
  const existing = blobUrlCache.get(key);
  if (existing) return existing;

  const inflight = inflightRequests.get(key);
  if (inflight) return inflight;

  const reqPromise = (async () => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(new Error('TIMEOUT')), REQUEST_TIMEOUT_MS);

    const onExternalAbort = () => controller.abort(externalSignal?.reason);
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          speaker: payload.speaker,
          text: prepareGeminiText(payload.text),
          emotion: payload.emotion ?? 'warm',
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let message = 'تعذّر تحميل صوت Gemini من الخادم.';
        let code = 'UPSTREAM_ERROR';
        try {
          const data = (await res.json()) as { error?: string; code?: string };
          if (data.error) message = data.error;
          if (data.code) code = data.code;
        } catch {
          // Keep default Arabic error
        }
        const err = new Error(message) as Error & { code?: string };
        err.code = code;
        if (code === 'QUOTA_EXCEEDED' || res.status === 429 || res.status === 504) {
          prefetchCooldownUntil = Date.now() + PREFETCH_COOLDOWN_MS;
        }
        throw err;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      blobUrlCache.set(key, url);
      return url;
    } catch (err) {
      if (externalSignal?.aborted) {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      if (controller.signal.aborted) {
        const timeoutErr = new Error('تأخّر رد صوت Gemini. شغّل صوت الجهاز الفوري أو اضغط «إعادة المحاولة».') as Error & {
          code?: string;
        };
        timeoutErr.code = 'TIMEOUT';
        throw timeoutErr;
      }
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  })();

  inflightRequests.set(key, reqPromise);
  try {
    return await reqPromise;
  } finally {
    inflightRequests.delete(key);
  }
}

export function prefetchTts(payload: SpeakPayload | undefined, mode: VoiceMode): void {
  if (!payload || mode !== 'gemini') return;
  if (Date.now() < prefetchCooldownUntil) return;
  const key = cacheKey(payload);
  if (blobUrlCache.has(key) || inflightRequests.has(key)) return;
  void fetchTtsAudioUrl(payload).catch(() => {
    // Prefetch errors stay silent; real errors surface when actively played.
  });
}

function stopScheduledSources(): void {
  for (const src of activeSources) {
    try {
      src.onended = null;
      src.stop();
      src.disconnect();
    } catch {
      // Already stopped
    }
  }
  activeSources = [];
  streamPaused = false;
  if (playbackCtx && playbackCtx.state === 'suspended') {
    void playbackCtx.resume().catch(() => {});
  }
}

function clearDeviceTimers(): void {
  if (deviceSpeakTimer !== null) {
    window.clearTimeout(deviceSpeakTimer);
    deviceSpeakTimer = null;
  }
  if (deviceWatchdogTimer !== null) {
    window.clearTimeout(deviceWatchdogTimer);
    deviceWatchdogTimer = null;
  }
}

export function stopAllSpeech(): void {
  activeToken += 1;
  clearDeviceTimers();
  if (currentAbort) {
    currentAbort.abort();
    currentAbort = null;
  }
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio.onplay = null;
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio = null;
  }
  stopScheduledSources();
  if (activeUtterance) {
    activeUtterance.onstart = null;
    activeUtterance.onend = null;
    activeUtterance.onerror = null;
    activeUtterance = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
        lastSynthCancelAt = Date.now();
      }
    } catch {
      // Ignore
    }
  }
}

export function pauseCurrentSpeech(): void {
  if (currentAudio && !currentAudio.paused) {
    currentAudio.pause();
  }
  if (activeSources.length > 0 && playbackCtx && playbackCtx.state === 'running') {
    streamPaused = true;
    void playbackCtx.suspend().catch(() => {});
  }
  if (activeUtterance && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.pause();
    } catch {
      // Ignore
    }
  }
}

export function resumeCurrentSpeech(): boolean {
  if (currentAudio && currentAudio.paused && currentAudio.src) {
    void currentAudio.play().catch(() => {});
    return true;
  }
  if (streamPaused && activeSources.length > 0 && playbackCtx) {
    streamPaused = false;
    void playbackCtx.resume().catch(() => {});
    return true;
  }
  if (activeUtterance && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        return true;
      }
    } catch {
      // Ignore
    }
  }
  return false;
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string, code?: string) => void;
}

async function playCachedUrl(
  url: string,
  token: number,
  callbacks: SpeakCallbacks,
  volumeBoost?: number,
): Promise<boolean> {
  if (token !== activeToken) return false;

  // Use Web Audio soft-limited gain chain when volume boost is requested (e.g. comic shout)
  if (volumeBoost && volumeBoost > 1.05) {
    const ctx = getPlaybackCtx();
    if (ctx && (await ensureCtxRunning(ctx))) {
      try {
        const ab = await (await fetch(url)).arrayBuffer();
        if (token !== activeToken) return false;
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        if (token !== activeToken) return false;
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.connect(buildOutputChain(ctx, volumeBoost));
        activeSources.push(src);
        return await new Promise<boolean>((resolve) => {
          src.onended = () => {
            activeSources = activeSources.filter((s) => s !== src);
            if (token !== activeToken) return;
            callbacks.onEnd?.();
            resolve(true);
          };
          src.start();
          callbacks.onStart?.();
        });
      } catch {
        // Fall through to standard HTMLAudioElement if decode fails
      }
    }
  }

  const audio = new Audio(url);
  audio.volume = 1;
  currentAudio = audio;

  return await new Promise<boolean>((resolve) => {
    audio.onplay = () => {
      if (token !== activeToken) return;
      callbacks.onStart?.();
    };
    audio.onended = () => {
      if (token !== activeToken) return;
      if (currentAudio === audio) currentAudio = null;
      callbacks.onEnd?.();
      resolve(true);
    };
    audio.onerror = () => {
      if (token !== activeToken) return;
      if (currentAudio === audio) currentAudio = null;
      callbacks.onError?.('تعذّر تشغيل ملف الصوت. اضغط «إعادة المحاولة».');
      resolve(false);
    };
    audio.play().catch(() => {
      if (token !== activeToken) return;
      callbacks.onError?.('المتصفح حظر التشغيل التلقائي — اضغط «تشغيل» أو «أعد الصوت» للاستماع.');
      resolve(false);
    });
  });
}

function waitForDeviceVoices(synth: SpeechSynthesis, maxMs = 850): Promise<SpeechSynthesisVoice[]> {
  const immediate = synth.getVoices();
  if (immediate.length > 0) return Promise.resolve(immediate);
  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener?.('voiceschanged', finish);
    window.setTimeout(finish, maxMs);
  });
}

function pickGenderVoice(pool: SpeechSynthesisVoice[], speaker: Speaker): SpeechSynthesisVoice | null {
  if (pool.length === 0) return null;
  if (speaker === 'hajj') {
    return (
      pool.find((v) => /male|rami|taim|laith|hamed|naayf|maged|majed|tarik|shakir|bassel|hamdan/i.test(v.name)) ?? pool[0]
    );
  }
  return (
    pool.find((v) => /female|layla|laila|sana|amany|zariyah|mariam|salma|fatima|hoda|rana/i.test(v.name)) ??
    pool[pool.length > 1 ? 1 : 0]
  );
}

interface DeviceAttempt {
  tier: 0 | 1 | 2;
  voice: SpeechSynthesisVoice | null;
  lang: string;
  text: string;
}

function normalizeLang(lang: string): string {
  return lang.replace(/_/g, '-').toLowerCase();
}

function buildDeviceAttempts(payload: SpeakPayload, voices: SpeechSynthesisVoice[]): DeviceAttempt[] {
  const arVoices = voices.filter(
    (v) => normalizeLang(v.lang).startsWith('ar') || /arabic|العربية/i.test(v.name),
  );
  const levantine = arVoices.filter((v) => /^ar-(ps|lb|jo|sy)\b/.test(normalizeLang(v.lang)));
  const gulfNeutral = arVoices.filter((v) => /^ar-(sa|ae|kw|qa|bh|om|iq|001|xa)\b/.test(normalizeLang(v.lang)));
  const egyptian = arVoices.filter((v) => /^ar-eg\b/.test(normalizeLang(v.lang)));
  const primaryPool =
    levantine.length > 0 ? levantine : gulfNeutral.length > 0 ? gulfNeutral : egyptian.length > 0 ? egyptian : arVoices;
  const bestVoice = pickGenderVoice(primaryPool, payload.speaker);

  const localAr = arVoices.filter((v) => v.localService && v.voiceURI !== bestVoice?.voiceURI);
  const altLocalPool = localAr.length > 0 ? localAr : arVoices.filter((v) => v.voiceURI !== bestVoice?.voiceURI);
  const localVoice = pickGenderVoice(altLocalPool, payload.speaker);

  const safeText = prepareMakrSpeech(payload.text, { softQaf: true, keepTags: false, deviceSafe: true });
  const plainMakrText = prepareMakrSpeech(payload.text, { softQaf: true, keepTags: false, stripDiacritics: true });
  const plainCleanText = prepareMakrSpeech(payload.text, { softQaf: false, keepTags: false, stripDiacritics: true });

  const all: DeviceAttempt[] = [
    {
      tier: 0,
      voice: bestVoice,
      lang: bestVoice?.lang || 'ar-SA',
      text: safeText || plainCleanText || payload.text.trim(),
    },
    {
      tier: 1,
      voice: localVoice ?? bestVoice,
      lang: (localVoice ?? bestVoice)?.lang || 'ar-SA',
      text: plainMakrText || plainCleanText || payload.text.trim(),
    },
    {
      tier: 2,
      voice: null,
      lang: 'ar-SA',
      text: plainCleanText || payload.text.trim(),
    },
  ];

  // Start from the tier that already succeeded on this device to avoid repeat latency
  const ordered = all.filter((a) => a.tier >= preferredDeviceTier);
  const deduped: DeviceAttempt[] = [];
  for (const item of ordered) {
    if (!item.text) continue;
    const dup = deduped.some((d) => d.voice?.voiceURI === item.voice?.voiceURI && d.lang === item.lang && d.text === item.text);
    if (!dup) deduped.push(item);
  }
  return deduped;
}

function runSingleDeviceAttempt(
  synth: SpeechSynthesis,
  attempt: DeviceAttempt,
  payload: SpeakPayload,
  token: number,
  onStarted: () => void,
): Promise<'ok' | 'silent' | 'canceled' | 'not_allowed'> {
  return new Promise<'ok' | 'silent' | 'canceled' | 'not_allowed'>((resolve) => {
    clearDeviceTimers();
    if (token !== activeToken) {
      resolve('canceled');
      return;
    }

    const utterance = new SpeechSynthesisUtterance(attempt.text);
    utterance.lang = attempt.lang;
    utterance.volume = 1;
    if (attempt.voice) {
      utterance.voice = attempt.voice;
    }

    if (payload.emotion === 'comic_shout') {
      utterance.pitch = payload.speaker === 'hajjeh' ? 1.32 : 1.04;
      utterance.rate = 0.78;
    } else if (payload.speaker === 'hajj') {
      utterance.pitch = 0.85;
      utterance.rate = 0.84;
    } else {
      utterance.pitch = 1.15;
      utterance.rate = 0.88;
    }

    const arabicLetters = (attempt.text.match(/[\u0621-\u064A]/g) ?? []).length;
    const minSpeakMs = arabicLetters >= 14 ? 380 : arabicLetters >= 5 ? 160 : 60;

    let started = false;
    let startedAt = 0;
    let launchedAt = 0;
    let finished = false;

    const finish = (status: 'ok' | 'silent' | 'canceled' | 'not_allowed') => {
      if (finished) return;
      finished = true;
      clearDeviceTimers();
      utterance.onstart = null;
      utterance.onend = null;
      utterance.onerror = null;
      if (activeUtterance === utterance) activeUtterance = null;
      resolve(status);
    };

    utterance.onstart = () => {
      if (token !== activeToken) {
        finish('canceled');
        return;
      }
      started = true;
      startedAt = Date.now();
      if (deviceWatchdogTimer !== null) {
        window.clearTimeout(deviceWatchdogTimer);
        deviceWatchdogTimer = null;
      }
      onStarted();
    };

    utterance.onend = () => {
      if (token !== activeToken) {
        finish('canceled');
        return;
      }
      if (started) {
        const elapsed = Date.now() - startedAt;
        finish(elapsed < minSpeakMs ? 'silent' : 'ok');
        return;
      }
      // Some mobile/Linux engines omit onstart even when speaking audibly; accept only if real time elapsed
      const sinceLaunch = launchedAt ? Date.now() - launchedAt : 0;
      const requiredWithoutStart = Math.max(minSpeakMs + 250, 650);
      finish(sinceLaunch >= requiredWithoutStart ? 'ok' : 'silent');
    };

    utterance.onerror = (ev) => {
      if (token !== activeToken) {
        finish('canceled');
        return;
      }
      if (ev.error === 'not-allowed') {
        finish('not_allowed');
        return;
      }
      if (ev.error === 'canceled' || ev.error === 'interrupted') {
        finish(started ? 'canceled' : 'silent');
        return;
      }
      finish('silent');
    };

    activeUtterance = utterance;

    const launch = () => {
      if (finished || token !== activeToken) return;
      launchedAt = Date.now();
      try {
        if (synth.paused) synth.resume();
        synth.speak(utterance);
      } catch {
        finish('silent');
        return;
      }
      // Guard against engines stalling silently without emitting onstart/onend/onerror
      deviceWatchdogTimer = window.setTimeout(() => {
        if (!started && !finished && token === activeToken) {
          if (synth.speaking) {
            // Engine is actively speaking without firing onstart; keep playback alive and sync mouth motion
            onStarted();
            return;
          }
          try {
            if (synth.pending) {
              synth.cancel();
              lastSynthCancelAt = Date.now();
            }
          } catch {
            // Ignore
          }
          finish('silent');
        }
      }, 3_200);
    };

    // Wait briefly only if synth.cancel() ran on the same tick (Chromium drop bug)
    const sinceCancel = Date.now() - lastSynthCancelAt;
    if (sinceCancel < 65) {
      deviceSpeakTimer = window.setTimeout(launch, 65 - sinceCancel);
    } else {
      launch();
    }
  });
}

async function speakWithDeviceVoice(
  payload: SpeakPayload,
  token: number,
  callbacks: SpeakCallbacks,
): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks.onError?.('صوت الجهاز غير مدعوم في هذا المتصفح.');
    return false;
  }

  const synth = window.speechSynthesis;
  // Avoid yielding an await when voices are already ready so the first speak() stays synchronous inside the user click (iOS Safari/Chrome)
  const immediateVoices = synth.getVoices();
  const voices = immediateVoices.length > 0 ? immediateVoices : await waitForDeviceVoices(synth);
  if (token !== activeToken) return false;

  const attempts = buildDeviceAttempts(payload, voices);
  if (attempts.length === 0) {
    callbacks.onError?.('لا يوجد نص للنطق.');
    return false;
  }

  let notifiedStart = false;
  for (const attempt of attempts) {
    if (token !== activeToken) return false;
    const result = await runSingleDeviceAttempt(synth, attempt, payload, token, () => {
      if (!notifiedStart && token === activeToken) {
        notifiedStart = true;
        callbacks.onStart?.();
      }
    });
    if (result === 'canceled' || token !== activeToken) return false;
    if (result === 'not_allowed') {
      callbacks.onError?.('المتصفح طلب ضغطة مباشرة لتشغيل الصوت — اضغط «تشغيل» أو «أعد الصوت».');
      return false;
    }
    if (result === 'ok') {
      preferredDeviceTier = attempt.tier;
      callbacks.onEnd?.();
      return true;
    }
    // Reset synth cleanly before trying a simpler fallback tier
    try {
      if (synth.speaking || synth.pending) {
        synth.cancel();
        lastSynthCancelAt = Date.now();
      }
    } catch {
      // Ignore
    }
  }

  if (token === activeToken) {
    preferredDeviceTier = 0;
    const hasArabicVoice = voices.some((v) => v.lang.toLowerCase().startsWith('ar'));
    callbacks.onError?.(
      hasArabicVoice
        ? 'المتصفح لم يُخرج الصوت (تأكّد أن الصوت مفتوح وجرّب الضغط على «تشغيل» أو «أعد الصوت»، أو افتح من Chrome/Edge).'
        : 'لا يوجد صوت عربي مثبّت في هذا المتصفح حالياً. افتح التطبيق في Edge أو Chrome بصوت عربي، أو فعّل مفتاح Gemini من Settings > Secrets.',
    );
  }
  return false;
}

export async function speakLine(
  payload: SpeakPayload,
  mode: VoiceMode,
  callbacks: SpeakCallbacks = {},
): Promise<boolean> {
  stopAllSpeech();
  const token = activeToken;

  if (mode === 'muted') {
    return false;
  }

  if (mode === 'device') {
    return speakWithDeviceVoice(payload, token, callbacks);
  }

  // Create/unlock the Web Audio context synchronously inside the user click before any await
  getPlaybackCtx();

  const key = cacheKey(payload);
  const cachedUrl = blobUrlCache.get(key);
  if (cachedUrl) {
    return playCachedUrl(cachedUrl, token, callbacks, payload.volumeBoost);
  }

  const abort = new AbortController();
  currentAbort = abort;

  // Always stream via /api/tts/stream (never wait for a full in-flight /api/tts prefetch WAV):
  // the server fans out any already-buffered PCM chunks at 0ms and promotes queued prefetches.
  const timeoutId = window.setTimeout(() => abort.abort(new Error('TIMEOUT')), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch('/api/tts/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        speaker: payload.speaker,
        text: prepareGeminiText(payload.text),
        emotion: payload.emotion ?? 'warm',
      }),
      signal: abort.signal,
    });

    if (token !== activeToken) return false;

    if (!res.ok) {
      let message = 'تعذّر تحميل صوت Gemini من الخادم.';
      let code = 'UPSTREAM_ERROR';
      try {
        const data = (await res.json()) as { error?: string; code?: string };
        if (data.error) message = data.error;
        if (data.code) code = data.code;
      } catch {
        // Keep default
      }
      if (code === 'QUOTA_EXCEEDED' || res.status === 429 || res.status === 504) {
        prefetchCooldownUntil = Date.now() + PREFETCH_COOLDOWN_MS;
      }
      callbacks.onError?.(message, code);
      return false;
    }

    const format = res.headers.get('X-TTS-Format');
    if (format === 'wav' || !res.body) {
      const blob = await res.blob();
      if (token !== activeToken) return false;
      const url = URL.createObjectURL(blob);
      blobUrlCache.set(key, url);
      return playCachedUrl(url, token, callbacks, payload.volumeBoost);
    }

    // Progressive 24kHz mono 16-bit LE PCM playback — starts speaking on the very first chunk
    const ctx = getPlaybackCtx();
    const canStreamWebAudio = Boolean(ctx && (await ensureCtxRunning(ctx)));
    if (!ctx || !canStreamWebAudio) {
      // Collect stream into a WAV Blob URL and play via HTMLAudioElement if Web Audio is suspended/blocked
      const reader = res.body.getReader();
      const collected: Uint8Array[] = [];
      let leftover: number | null = null;
      while (true) {
        const { value, done } = await reader.read();
        if (done || token !== activeToken) break;
        if (!value || value.byteLength === 0) continue;
        let bytes = value;
        if (leftover !== null) {
          const merged = new Uint8Array(1 + value.byteLength);
          merged[0] = leftover;
          merged.set(value, 1);
          bytes = merged;
          leftover = null;
        }
        if (bytes.byteLength % 2 === 1) {
          leftover = bytes[bytes.byteLength - 1];
          bytes = bytes.subarray(0, bytes.byteLength - 1);
        }
        if (bytes.byteLength > 0) collected.push(bytes.slice());
      }
      if (token !== activeToken) return false;
      if (collected.length === 0) {
        callbacks.onError?.('لم يصل صوت من Gemini. اضغط «إعادة المحاولة».');
        return false;
      }
      const url = URL.createObjectURL(encodeWavBlob(collected));
      blobUrlCache.set(key, url);
      return playCachedUrl(url, token, callbacks, payload.volumeBoost);
    }

    const outputNode = buildOutputChain(ctx, payload.volumeBoost);
    const reader = res.body.getReader();
    const collectedChunks: Uint8Array[] = [];
    let leftoverByte: number | null = null;
    let nextStartTime = ctx.currentTime + 0.04;
    let started = false;
    let lastSource: AudioBufferSourceNode | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done || token !== activeToken) break;
      if (!value || value.byteLength === 0) continue;

      let bytes = value;
      if (leftoverByte !== null) {
        const merged = new Uint8Array(1 + value.byteLength);
        merged[0] = leftoverByte;
        merged.set(value, 1);
        bytes = merged;
        leftoverByte = null;
      }

      if (bytes.byteLength % 2 === 1) {
        leftoverByte = bytes[bytes.byteLength - 1];
        bytes = bytes.subarray(0, bytes.byteLength - 1);
      }

      const sampleCount = bytes.byteLength / 2;
      if (sampleCount === 0) continue;

      collectedChunks.push(bytes.slice());
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const floats = new Float32Array(sampleCount);
      for (let i = 0; i < sampleCount; i++) {
        floats[i] = view.getInt16(i * 2, true) / 32768;
      }

      const audioBuf = ctx.createBuffer(1, sampleCount, PCM_SAMPLE_RATE);
      audioBuf.copyToChannel(floats, 0);

      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(outputNode);
      const startAt = Math.max(ctx.currentTime + 0.025, nextStartTime);
      src.start(startAt);
      nextStartTime = startAt + audioBuf.duration;
      activeSources.push(src);
      lastSource = src;

      src.onended = () => {
        activeSources = activeSources.filter((s) => s !== src);
      };

      if (!started) {
        started = true;
        window.clearTimeout(timeoutId);
        callbacks.onStart?.();
      }
    }

    if (token !== activeToken) return false;

    if (collectedChunks.length > 0) {
      blobUrlCache.set(key, URL.createObjectURL(encodeWavBlob(collectedChunks)));
    }

    if (!lastSource) {
      callbacks.onError?.('لم يصل صوت من Gemini. شغّل صوت الجهاز الفوري أو اضغط «إعادة المحاولة».');
      return false;
    }

    if (ctx.state === 'suspended' && !streamPaused) {
      stopScheduledSources();
      if (collectedChunks.length > 0) {
        const url = blobUrlCache.get(key) ?? URL.createObjectURL(encodeWavBlob(collectedChunks));
        blobUrlCache.set(key, url);
        return playCachedUrl(url, token, callbacks, payload.volumeBoost);
      }
      callbacks.onError?.('المتصفح أوقف الصوت مؤقتاً — اضغط «تشغيل» أو «أعد الصوت».');
      return false;
    }

    const finalSrc = lastSource;
    if (ctx.currentTime >= nextStartTime - 0.01 && !streamPaused) {
      callbacks.onEnd?.();
      return true;
    }

    return await new Promise<boolean>((resolve) => {
      finalSrc.onended = () => {
        activeSources = activeSources.filter((s) => s !== finalSrc);
        if (token !== activeToken) return;
        callbacks.onEnd?.();
        resolve(true);
      };
    });
  } catch (err) {
    if (token !== activeToken || (err as { name?: string })?.name === 'AbortError') {
      return false;
    }
    const isTimeout = abort.signal.aborted;
    const typed = err as Error & { code?: string };
    callbacks.onError?.(
      isTimeout
        ? 'تأخّر رد صوت Gemini. شغّل صوت الجهاز الفوري أو اضغط «إعادة المحاولة».'
        : typed.message || 'تعذّر توليد صوت Gemini من الخادم.',
      isTimeout ? 'TIMEOUT' : typed.code,
    );
    return false;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
