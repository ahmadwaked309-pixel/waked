import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI, Modality, ThinkingLevel, type LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared Gemini client for text tasks (default API version)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 4 Live native audio streaming
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// In-memory LRU + temp disk cache so replaying lines or reloading never re-spends quota
const CACHE_VERSION = 'makr-live-v5';
const MAX_CACHE_ENTRIES = 350;
const TTS_CACHE_DIR = path.join(os.tmpdir(), 'bashaer-tts-cache');
const ttsCache = new Map<string, Buffer>();

type TtsEngine = 'live' | 'tts-lite';

interface StreamSubscriber {
  onChunk: (chunk: Buffer, engine: TtsEngine) => void;
  onDone: (wav: Buffer, engine: TtsEngine) => void;
  onError: (err: Error) => void;
}

interface InflightStream {
  key: string;
  engine: TtsEngine;
  chunks: Buffer[];
  subscribers: Set<StreamSubscriber>;
  wavWaiters: number;
  finished: boolean;
  wav?: Buffer;
  error?: Error;
  abortCtrl: AbortController;
  donePromise: Promise<Buffer>;
  promoteToHigh: () => void;
  maybeAbort: () => void;
}

const inflightStreams = new Map<string, InflightStream>();

// Independent circuit-breakers per audio model so a 429 on one never stalls the other
let liveRateLimit: { keyHash: string; until: number; message: string } | null = null;
let ttsLiteRateLimit: { keyHash: string; until: number; message: string } | null = null;

// Priority concurrency gate for Live API sessions: reserve 1 slot for active high-priority playback
const MAX_CONCURRENT_LIVE = 3;
const MAX_CONCURRENT_LOW_LIVE = 2;
let activeLiveCount = 0;
let activeLowLiveCount = 0;
interface LiveWaiter {
  high: boolean;
  grant: () => void;
  reject: (err: Error) => void;
}
const liveWaiters: LiveWaiter[] = [];

function canGrantSlot(high: boolean): boolean {
  if (activeLiveCount >= MAX_CONCURRENT_LIVE) return false;
  return high || activeLowLiveCount < MAX_CONCURRENT_LOW_LIVE;
}

function drainLiveWaiters(): void {
  while (activeLiveCount < MAX_CONCURRENT_LIVE && liveWaiters.length > 0) {
    let idx = liveWaiters.findIndex((w) => w.high);
    if (idx < 0) {
      if (activeLowLiveCount >= MAX_CONCURRENT_LOW_LIVE) break;
      idx = liveWaiters.findIndex((w) => !w.high);
      if (idx < 0) break;
    }
    const next = liveWaiters.splice(idx, 1)[0];
    activeLiveCount += 1;
    if (!next.high) activeLowLiveCount += 1;
    next.grant();
  }
}

function acquireLiveSlot(
  high: boolean,
  signal?: AbortSignal,
  onPromoteReady?: (promote: () => void) => void,
): Promise<() => void> {
  if (signal?.aborted) {
    return Promise.reject(new Error('ABORTED'));
  }

  let isLow = !high;
  const makeRelease = () => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      activeLiveCount = Math.max(0, activeLiveCount - 1);
      if (isLow) activeLowLiveCount = Math.max(0, activeLowLiveCount - 1);
      drainLiveWaiters();
    };
  };

  if (canGrantSlot(high)) {
    activeLiveCount += 1;
    if (isLow) activeLowLiveCount += 1;
    return Promise.resolve(makeRelease());
  }

  return new Promise<() => void>((resolve, reject) => {
    const waiter: LiveWaiter = {
      high,
      grant: () => {
        signal?.removeEventListener('abort', onAbort);
        resolve(makeRelease());
      },
      reject: (err: Error) => {
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      },
    };
    const onAbort = () => {
      const i = liveWaiters.indexOf(waiter);
      if (i >= 0) liveWaiters.splice(i, 1);
      reject(new Error('ABORTED'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    if (high) {
      liveWaiters.unshift(waiter);
    } else {
      liveWaiters.push(waiter);
    }

    onPromoteReady?.(() => {
      if (waiter.high) return;
      const i = liveWaiters.indexOf(waiter);
      if (i < 0) return;
      waiter.high = true;
      isLow = false;
      liveWaiters.splice(i, 1);
      liveWaiters.unshift(waiter);
      drainLiveWaiters();
    });
  });
}

function getCurrentKeyHash(): string {
  const key = process.env.GEMINI_API_KEY ?? '';
  return key ? crypto.createHash('sha256').update(key).digest('hex').slice(0, 12) : '';
}

function getCachedAudio(key: string): Buffer | undefined {
  const hit = ttsCache.get(key);
  if (hit) {
    ttsCache.delete(key);
    ttsCache.set(key, hit);
    return hit;
  }
  try {
    const filePath = path.join(TTS_CACHE_DIR, `${key}.wav`);
    if (fs.existsSync(filePath)) {
      const diskBuf = fs.readFileSync(filePath);
      if (diskBuf.length > 44) {
        setCachedAudio(key, diskBuf, false);
        return diskBuf;
      }
    }
  } catch {
    // Ignore cache read failures
  }
  return undefined;
}

function setCachedAudio(key: string, value: Buffer, persist = true): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  } else if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, value);

  if (persist) {
    try {
      fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
      fs.writeFileSync(path.join(TTS_CACHE_DIR, `${key}.wav`), value);
    } catch {
      // Ignore disk cache write errors
    }
  }
}

const EMOTION_TONES_AR: Record<string, string> = {
  warm: 'دافئ وحنون ومبتسم وبإيقاع حكواتي مريح',
  laugh: 'ضاحك ومرح وبابتسامة واضحة في الصوت',
  shock: 'مندهش بمزاح ومبالغة كوميدية لطيفة',
  stubborn: 'عنيد بمزاح وبثقة مضحكة باردة',
  confused: 'محتار ومستغرب بشكل كوميدي مضحك',
  happy: 'فرحان ومبتهج وحماسي',
  scandal: 'مشاكس ومثير كأنه لحظة تجميد في برنامج مسابقات مضحك',
  dramatic: 'مسرحي مشوّق ومضحك',
  tired: 'متعب بمزاح وتنهيدة كوميدية خفيفة',
  praise: 'فخور جداً ومبتهج بضحكة دافئة وتشجيع حار',
  scold: 'معاتب بمزاح ودراما مضحكة وخفّة دم بدون قسوة',
  comic_shout:
    'صوت عالٍ جداً ومضحك ومضخّم كجدّة فلسطينية تصرخ في سماعة الهاتف بمرح وتمطّ كلمة «أَلُووووووووو» بطاقة كوميدية عالية',
};

// Dynamic per-line Arabic pronunciation hints — injected ONLY when the word actually appears in the spoken line
// (matched against tashkeel-stripped text so diacritized and undiacritized forms both hit cleanly).
const PRONUNCIATION_HINTS_AR: Array<{ re: RegExp; hint: string }> = [
  { re: /بشائر/, hint: '«الْبَشَائِرْ» بهمزة مكسورة واضحة على النبرة (ئِ) بدون قلبها ياء' },
  { re: /ميرامي/, hint: '«مِيرَامِيِّة» بألف مدّ طويلة مفتوحة بعد الراء' },
  { re: /مكر/, hint: '«الْمِكِرْ» بميم مكسورة (مِ) وكاف واضحة قويّة مكسورة (كِ) وراء' },
  { re: /(^|[^\u0621-\u064A])[وبل]?شعب(?=$|[^\u0621-\u064A])/, hint: '«شَعَبْ» بفتح الشين (شَ) وفتح العين (عَ)' },
  { re: /عيلبون/, hint: '«عِيلَبُونْ» بعين وياء ممدودة' },
  { re: /سخنين/, hint: '«سَخْنِينْ» بفتح السين وسكون الخاء' },
  { re: /عرابة/, hint: '«عَرَّابِة» بتشديد الراء وألف ممدودة' },
  { re: /دير حنا/, hint: '«دِيرْ حَنَّا» بياء ممدودة في دير وتشديد النون في حنّا' },
  { re: /طمرة/, hint: '«طَمْرَة» بفتح الطاء وسكون الميم' },
  { re: /كفر ياسيف/, hint: '«كُفُرْ يَاسِيفْ» بضم الكاف والفاء' },
  { re: /رخام/, hint: '«رُخَامْ» بضمّة على الراء' },
  { re: /سخام/, hint: '«سُخَامْ» بضمّة على السين' },
  { re: /(^|[^\u0621-\u064A])[وبل]?سبع(?=$|[^\u0621-\u064A])/, hint: '«سَبَعْ» بفتح الباء' },
  { re: /مرتين/, hint: '«مَرَّتِينْ» بتشديد الراء' },
  { re: /معلم/, hint: '«الْمْعَلِّمِة / الْمْعَلِّمْ» بميم ساكنة وتشديد اللام المكسورة' },
  { re: /جزء/, hint: '«الْجُزْءْ» بضم الجيم وسكون الزاي وهمزة واضحة' },
  { re: /وسائل|اسئلة|أسئلة|براءة/, hint: 'نطق الهمزة واضحة ونقيّة بدون تسهيل' },
  { re: /جوجل/, hint: '«جُوجِلْ» بالجيم القاهرية الصلبة كاللفظ الشائع' },
  { re: /قروب/, hint: '«قْرُوبْ» كاللفظ الشائع للمجموعة' },
  { re: /واتساب/, hint: '«وَاتْسَابْ» بألف ممدودة' },
  { re: /نسكافيه/, hint: '«النِّسْكَافِيه» كاللفظ الشائع' },
];

function stripArabicMarks(value: string): string {
  return value.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[إأآٱ]/g, 'ا');
}

function getLinePronunciationHints(cleanText: string): string {
  const plain = stripArabicMarks(cleanText);
  const matched = PRONUNCIATION_HINTS_AR.filter((item) => item.re.test(plain)).map((item) => item.hint);
  return matched.length > 0 ? `انتباه خاص للفظ هذه الكلمات فقط: ${matched.join('؛ ')}.` : '';
}

function extractArabicCues(rawText: string, emotion?: string): { cleanText: string; cueNote: string } {
  const cues: string[] = [];
  if (/<laugh>/i.test(rawText) && emotion !== 'laugh') cues.push('مع ضحكة طبيعية خفيفة');
  if (/<gasp>/i.test(rawText)) cues.push('مع شهقة دهشة خفيفة');
  if (/<sigh>/i.test(rawText)) cues.push('مع تنهيدة كوميدية خفيفة');
  if (/<breath>/i.test(rawText)) cues.push('مع وقفة قصيرة طبيعية');

  const cleanText = rawText
    .replace(/<[a-z_]+>/gi, ' ')
    .replace(/\|[a-z_]+\|/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    cleanText: cleanText || rawText.trim(),
    cueNote: cues.length > 0 ? ` (${cues.join('، ')})` : '',
  };
}

// Pure-Arabic system instruction with ZERO English/Latin letters so gemini-4-live stays strictly locked in Arabic.
function buildLiveSystemInstruction(
  speaker: 'hajj' | 'hajjeh',
  emotion: string | undefined,
  cleanText: string,
  cueNote: string,
  strictRetry = false,
): string {
  const tone = EMOTION_TONES_AR[emotion ?? 'warm'] ?? EMOTION_TONES_AR.warm;
  const hints = getLinePronunciationHints(cleanText);
  const lines =
    speaker === 'hajj'
      ? [
          'أنت قارئ نصوص صوتي عربي فقط بدور جدّ فلسطيني عمره اثنان وسبعون عاماً من قرية الْمِكِرْ بالجليل الغربي، صوتك عميق دافئ مبحوح قليلاً ومرح.',
          `الأسلوب: ${tone}${cueNote}.`,
          'القواعد الصارمة:',
          '1. انطق باللغة العربية فقط وبلهجة الْمِكِرْ الفلسطينية الجليلية الدافئة — ممنوع تماماً نطق أي كلمة أو حرف بلغة أجنبية.',
          '2. هذه مهمة قراءة نص حرفي فقط: اقرأ الجملة التي يرسلها المستخدم كما هي من أول كلمة إلى آخر كلمة، بدون أي مقدّمة أو تعليق أو إجابة أو تكرار أو إضافة.',
          '3. لا تقرأ أي تعليمات أو اسم شخصية أو وصف أسلوب؛ ابدأ مباشرة بأول كلمة في رسالة المستخدم وتوقّف فور آخر كلمة فيها.',
          '4. إذا كانت الجملة سؤالاً أو تنتهي في منتصف مثل شعبي، لا تجب عنها ولا تكمّل المثل؛ توقّف فوراً عند آخر كلمة مكتوبة.',
          '5. التزم بالحركات المكتوبة بدقّة: الجيم شامية ناعمة معطّشة، القاف العامية همزة ناعمة، وحافظ دائماً على الكاف (ك) والعين (ع) والهمزة (ء/ئ) واضحة، ولا تستخدم اللهجة المصرية.',
        ]
      : [
          'أنتِ قارئة نصوص صوتيّة عربية فقط بدور جدّة فلسطينية عمرها ثمانية وستون عاماً من قرية الْمِكِرْ بالجليل الغربي، صوتكِ دافئ وحيوي ومرح وخفيف الظل.',
          `الأسلوب: ${tone}${cueNote}.`,
          'القواعد الصارمة:',
          '1. انطقي باللغة العربية فقط وبلهجة الْمِكِرْ الفلسطينية الجليلية الدافئة — ممنوع تماماً نطق أي كلمة أو حرف بلغة أجنبية.',
          '2. هذه مهمة قراءة نص حرفي فقط: اقرئي الجملة التي يرسلها المستخدم كما هي من أول كلمة إلى آخر كلمة، بدون أي مقدّمة أو تعليق أو إجابة أو تكرار أو إضافة.',
          '3. لا تقرئي أي تعليمات أو اسم شخصية أو وصف أسلوب؛ ابدئي مباشرة بأول كلمة في رسالة المستخدم وتوقّفي فور آخر كلمة فيها.',
          '4. إذا كانت الجملة سؤالاً أو تنتهي في منتصف مثل شعبي، لا تجيبي عنها ولا تكمّلي المثل؛ توقّفي فوراً عند آخر كلمة مكتوبة.',
          '5. التزمي بالحركات المكتوبة بدقّة: الجيم شامية ناعمة معطّشة، القاف العامية همزة ناعمة، وحافظي دائماً على الكاف (ك) والعين (ع) والهمزة (ء/ئ) واضحة، ولا تستخدمي اللهجة المصرية.',
        ];
  if (hints) lines.push(hints);
  if (strictRetry) {
    lines.push('تنبيه أخير: المحاولة السابقة لم تكن عربية خالصة أو أضافت كلاماً زائداً. التزم بقراءة رسالة المستخدم العربية وحدها حرفياً بدون أي حرف إضافي.');
  }
  return lines.join('\n');
}

function buildLiteTtsStyle(speaker: 'hajj' | 'hajjeh', emotion: string | undefined, cleanText: string, cueNote: string): string {
  const tone = EMOTION_TONES_AR[emotion ?? 'warm'] ?? EMOTION_TONES_AR.warm;
  const hints = getLinePronunciationHints(cleanText);
  const base =
    speaker === 'hajj'
      ? `جدّ فلسطيني دافئ ومرح عمره اثنان وسبعون عاماً من قرية الْمِكِرْ بالجليل الغربي، يتكلّم بلهجة فلسطينية جليلية أصيلة بالعربية فقط بصوت عميق مبحوح قليلاً. الأسلوب: ${tone}${cueNote}.`
      : `جدّة فلسطينية دافئة ومرحة عمرها ثمانية وستون عاماً من قرية الْمِكِرْ بالجليل الغربي، تتكلّم بلهجة فلسطينية جليلية أصيلة بالعربية فقط بصوت حيوي حنون. الأسلوب: ${tone}${cueNote}.`;
  return hints ? `${base} ${hints}` : base;
}

// Guard against gemini-4-live drifting into English or speaking instruction prefixes aloud.
const ALLOWED_LATIN_TRANSCRIPT_RE =
  /^(google|whatsapp|whats|app|nescafe|nescafé|group|video|chuckle|chuckles|chuckling|laugh|laughs|laughing|laughter|gasp|gasps|sigh|sighs|breath|breathes|cough|music|applause|hmm|aha|oh|ah|alooo+)$/i;
const ENGLISH_PREAMBLE_RE =
  /^(sure|okay|here|hello|welcome|the|this|that|reading|speaking|voice|tone|style|warm|grandmother|grandfather|text|note|delivery|arabic|english|certainly|absolutely)$/i;

function hasNonArabicOrLeakedSpeech(transcript: string): boolean {
  if (!transcript) return false;
  // Strip bracketed/starred non-speech vocal cues such as *(chuckle)*, (laughs), [laughter]
  const cleaned = transcript
    .replace(/\*\s*\([^)]*\)\s*\*/g, ' ')
    .replace(/\[[^\]]{0,36}\]/g, ' ')
    .replace(/\([^)]{0,36}\)/g, ' ')
    .replace(/\*[^*]{0,28}\*/g, ' ');
  const latinWords = (cleaned.match(/[A-Za-zÀ-ÿ]{2,}/g) ?? []).filter((w) => !ALLOWED_LATIN_TRANSCRIPT_RE.test(w));
  if (latinWords.length >= 2) return true;
  if (latinWords.length === 1 && ENGLISH_PREAMBLE_RE.test(latinWords[0])) return true;
  if (/^.{0,35}(?:الأداء|النبرة|النبرة المطلوبة|أقرأ النص|أقرئ النص|القواعد|الأسلوب)\s*[:：]/.test(cleaned)) {
    return true;
  }
  return false;
}

function isTruncatedTranscript(transcript: string, expectedText: string): boolean {
  const tAr = (transcript.match(/[\u0621-\u064A]/g) ?? []).length;
  const eAr = (expectedText.match(/[\u0621-\u064A]/g) ?? []).length;
  if (eAr < 20 || tAr === 0) return false;
  return tAr / eAr < 0.6;
}

function isRateLimitError(err: unknown): boolean {
  const raw = err as {
    name?: string;
    status?: number;
    statusCode?: number;
    code?: string | number;
    message?: string;
    body?: string;
  } | null;
  const status = raw?.status ?? raw?.statusCode ?? 0;
  const text = `${raw?.name ?? ''} ${raw?.code ?? ''} ${raw?.message ?? ''} ${raw?.body ?? ''}`.toLowerCase();
  return (
    status === 429 ||
    text.includes('429') ||
    text.includes('ratelimit') ||
    text.includes('rate limit') ||
    text.includes('too_many_requests') ||
    text.includes('resource_exhausted') ||
    text.includes('quota')
  );
}

function parseRetryHintArabic(err: unknown): string {
  const raw = err as { message?: string; body?: string } | null;
  const text = `${raw?.message ?? ''} ${raw?.body ?? ''}`;
  const match = text.match(/retry in\s+(\d+h)?(\d+m)?(\d+s)?/i);
  if (!match) return '';
  const hours = match[1] ? parseInt(match[1], 10) : 0;
  const mins = match[2] ? parseInt(match[2], 10) : 0;
  if (hours >= 2) return ` (تتجدّد بعد حوالي ${hours} ساعة)`;
  if (hours === 1) return mins > 10 ? ` (تتجدّد بعد حوالي ساعة و${mins} دقيقة)` : ' (تتجدّد بعد حوالي ساعة)';
  if (mins >= 2) return ` (تتجدّد بعد حوالي ${mins} دقيقة)`;
  return '';
}

function classifyGeminiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err as { status?: number; statusCode?: number; code?: string | number; message?: string; body?: string } | null;
  const msg = String(raw?.message ?? err ?? 'Unknown error');
  const status = typeof raw?.status === 'number' ? raw.status : typeof raw?.statusCode === 'number' ? raw.statusCode : 0;

  if (
    status === 403 ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    (status === 400 && msg.includes('API key'))
  ) {
    return {
      status: 403,
      code: 'AUTH_ERROR',
      message: 'تعذّر تشغيل صوت Gemini بسبب مفتاح الـ API. تأكّد من إعداد المفتاح في لوحة Settings > Secrets.',
    };
  }
  if (isRateLimitError(err)) {
    const hint = parseRetryHintArabic(err);
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: `انتهت حصّة صوت Gemini مؤقتاً${hint}. شغّل صوت الجهاز الفوري أو اختر مفتاح API مُفعَّل الفوترة من Settings > Secrets.`,
    };
  }
  if (status === 404 || msg.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'نموذج صوت Gemini غير متاح حالياً. اضغط «إعادة المحاولة» بعد لحظة.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'صار خلل مؤقت بتوليد صوت Gemini من الخادم. اضغط «إعادة المحاولة».',
  };
}

async function streamLiveSpeechOnce(opts: {
  voiceName: string;
  systemInstruction: string;
  cleanText: string;
  signal?: AbortSignal;
  onChunk?: (pcmChunk: Buffer) => void;
}): Promise<{ wav: Buffer; completed: boolean; transcript: string }> {
  const { voiceName, systemInstruction, cleanText, signal, onChunk } = opts;
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let firstChunkTimer: NodeJS.Timeout | null = null;
  let idleTimer: NodeJS.Timeout | null = null;
  let flushTimer: NodeJS.Timeout | null = null;

  const clearTimers = () => {
    if (firstChunkTimer) {
      clearTimeout(firstChunkTimer);
      firstChunkTimer = null;
    }
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
  };

  try {
    if (signal?.aborted) throw new Error('ABORTED');

    const pcmChunks: Buffer[] = [];
    let pendingChunks: Buffer[] = [];
    let flushed = false;
    let transcript = '';
    let badTranscript = false;
    let gotFirstChunk = false;
    let completed = false;
    let settled = false;

    const flushPending = () => {
      if (flushed || settled || signal?.aborted) return;
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      flushed = true;
      const toEmit = pendingChunks;
      pendingChunks = [];
      for (const c of toEmit) {
        onChunk?.(c);
      }
    };

    return await new Promise<{ wav: Buffer; completed: boolean; transcript: string }>((resolve, reject) => {
      const doneErr = (err: Error) => {
        if (settled) return;
        settled = true;
        clearTimers();
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      };

      const doneOk = () => {
        if (settled) return;
        if (hasNonArabicOrLeakedSpeech(transcript)) {
          badTranscript = true;
          if (!flushed) {
            doneErr(new Error('NON_ARABIC_OUTPUT'));
            return;
          }
        }
        if (isTruncatedTranscript(transcript, cleanText) && !flushed) {
          doneErr(new Error('TRUNCATED_OUTPUT'));
          return;
        }
        flushPending();
        settled = true;
        clearTimers();
        signal?.removeEventListener('abort', onAbort);
        const fullPcm = Buffer.concat(pcmChunks);
        if (fullPcm.length === 0) {
          reject(new Error('Empty audio payload returned from live voice model'));
          return;
        }
        const truncated = isTruncatedTranscript(transcript, cleanText);
        if (badTranscript || truncated) {
          console.warn(
            `[TTS guard:live] skipping cache (bad=${badTranscript}, truncated=${truncated}):`,
            transcript.trim().slice(0, 140),
          );
        }
        resolve({
          wav: encodeWavFromPcm24kMono(fullPcm),
          completed: completed && !badTranscript && !truncated,
          transcript,
        });
      };

      const resetIdle = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          if (pcmChunks.length > 0) {
            doneOk();
          } else {
            doneErr(new Error('LIVE_IDLE_TIMEOUT'));
          }
        }, 6_000);
      };

      const onAbort = () => {
        doneErr(new Error('ABORTED'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      firstChunkTimer = setTimeout(() => {
        if (!gotFirstChunk) {
          doneErr(new Error('FIRST_BYTE_TIMEOUT'));
        }
      }, 5_000);

      liveAi.live
        .connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            outputAudioTranscription: {},
            systemInstruction,
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (settled || signal?.aborted) return;

              const outDelta = message.serverContent?.outputTranscription?.text;
              if (outDelta) {
                transcript += outDelta;
                if (hasNonArabicOrLeakedSpeech(transcript)) {
                  badTranscript = true;
                  if (!flushed) {
                    console.warn('[TTS guard:live] blocked non-Arabic start:', transcript.trim().slice(0, 120));
                    doneErr(new Error('NON_ARABIC_OUTPUT'));
                    return;
                  }
                } else if (!flushed && pendingChunks.length > 0 && transcript.trim().length >= 12 && /[\u0621-\u064A]/.test(transcript)) {
                  // Confirmed clean Arabic opening — flush immediately with zero extra wait
                  flushPending();
                }
              }

              const parts = message.serverContent?.modelTurn?.parts ?? [];
              for (const part of parts) {
                if (part.inlineData?.data) {
                  const chunk = Buffer.from(part.inlineData.data, 'base64');
                  if (chunk.length === 0) continue;
                  if (!gotFirstChunk) {
                    gotFirstChunk = true;
                    if (firstChunkTimer) {
                      clearTimeout(firstChunkTimer);
                      firstChunkTimer = null;
                    }
                  }
                  pcmChunks.push(chunk);
                  resetIdle();
                  if (flushed) {
                    onChunk?.(chunk);
                  } else if (transcript.trim().length >= 12 && /[\u0621-\u064A]/.test(transcript) && !badTranscript) {
                    pendingChunks.push(chunk);
                    flushPending();
                  } else {
                    pendingChunks.push(chunk);
                    if (!flushTimer) {
                      // Hold briefly (<= 220ms) only when the opening transcript has not yet arrived
                      flushTimer = setTimeout(flushPending, 220);
                    }
                  }
                }
              }
              if (message.serverContent?.turnComplete) {
                completed = true;
                doneOk();
              }
            },
            onerror: (ev: { message?: string; error?: unknown }) => {
              const errMsg = ev?.message || String(ev?.error || 'Live audio stream error');
              doneErr(new Error(errMsg));
            },
            onclose: (ev: { code?: number; reason?: string }) => {
              if (settled) return;
              if (pcmChunks.length > 0 && (ev?.code === 1000 || ev?.code === 1005)) {
                completed = true;
                doneOk();
                return;
              }
              const reason = ev?.reason || `WebSocket closed (${ev?.code ?? 'unknown'})`;
              const err = new Error(reason) as Error & { status?: number };
              if (ev?.code === 1013 || /quota|rate|resource_exhausted|429/i.test(reason)) {
                err.status = 429;
              }
              doneErr(err);
            },
          },
        })
        .then((connected) => {
          session = connected;
          if (settled || signal?.aborted) {
            try {
              connected.close();
            } catch {
              // Ignore
            }
            return;
          }
          // Send ONLY the bare Arabic text — never put English/Arabic labels or <STYLE> tags in the user turn,
          // otherwise gemini-4-live can read metadata aloud or switch into English.
          connected.sendClientContent({
            turns: [
              {
                role: 'user',
                parts: [{ text: cleanText }],
              },
            ],
            turnComplete: true,
          });
        })
        .catch((err) => {
          doneErr(err instanceof Error ? err : new Error(String(err)));
        });
    });
  } finally {
    clearTimers();
    if (session) {
      try {
        (session as { close: () => void }).close();
      } catch {
        // Ignore close errors
      }
    }
  }
}

async function streamLiveSpeech(opts: {
  speaker: 'hajj' | 'hajjeh';
  text: string;
  emotion?: string;
  highPriority: boolean;
  signal?: AbortSignal;
  onPromoteReady?: (promote: () => void) => void;
  onChunk?: (pcmChunk: Buffer) => void;
}): Promise<{ wav: Buffer; completed: boolean }> {
  const { speaker, text, emotion, highPriority, signal, onPromoteReady, onChunk } = opts;
  const release = await acquireLiveSlot(highPriority, signal, onPromoteReady);

  const { cleanText, cueNote } = extractArabicCues(text, emotion);
  const voiceName = speaker === 'hajj' ? 'Charon' : 'Kore';

  let emittedAny = false;
  const wrappedOnChunk = (chunk: Buffer) => {
    emittedAny = true;
    onChunk?.(chunk);
  };

  try {
    const maxAttempts = 3;
    let lastErr: unknown;
    let strictRetry = false;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const systemInstruction = buildLiveSystemInstruction(speaker, emotion, cleanText, cueNote, strictRetry);
        return await streamLiveSpeechOnce({
          voiceName,
          systemInstruction,
          cleanText,
          signal,
          onChunk: wrappedOnChunk,
        });
      } catch (err) {
        lastErr = err;
        const msg = (err as Error)?.message ?? '';
        const isLanguageIssue = msg === 'NON_ARABIC_OUTPUT' || msg === 'TRUNCATED_OUTPUT';
        const canRetry =
          attempt < maxAttempts &&
          !emittedAny &&
          !signal?.aborted &&
          msg !== 'ABORTED' &&
          !isRateLimitError(err) &&
          (isLanguageIssue || msg === 'FIRST_BYTE_TIMEOUT' || /WebSocket closed|Empty audio|network|ECONN/i.test(msg));
        if (!canRetry) throw err;
        if (isLanguageIssue) strictRetry = true;
        console.warn(`[TTS retry:live] attempt ${attempt + 1}/${maxAttempts} after ${msg}`);
      }
    }
    throw lastErr;
  } finally {
    release();
  }
}

async function streamLiteTtsSpeech(opts: {
  speaker: 'hajj' | 'hajjeh';
  text: string;
  emotion?: string;
  signal?: AbortSignal;
  onChunk?: (pcmChunk: Buffer) => void;
}): Promise<{ wav: Buffer; completed: boolean }> {
  const { speaker, text, emotion, signal, onChunk } = opts;
  const { cleanText, cueNote } = extractArabicCues(text, emotion);
  const style = buildLiteTtsStyle(speaker, emotion, cleanText, cueNote);
  const voice = speaker === 'hajj' ? 'Charon' : 'Kore';

  const streamPromise = audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: cleanText,
        annotations: [{ type: 'speech_metadata', style }],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ voice }] },
    stream: true,
    store: false,
  } as Parameters<typeof audioAi.interactions.create>[0]);

  streamPromise.catch((lateErr) => {
    if (isRateLimitError(lateErr)) recordTtsError(lateErr, 'tts-lite');
  });

  const stream = (await withTimeout(streamPromise, 6_000)) as unknown as AsyncIterable<{
    event_type?: string;
    delta?: { type?: string; data?: string };
  }>;
  const pcmChunks: Buffer[] = [];
  for await (const event of stream) {
    if (signal?.aborted) throw new Error('ABORTED');
    if (event.event_type === 'step.delta' && event.delta?.type === 'audio' && event.delta.data) {
      const chunk = Buffer.from(event.delta.data, 'base64');
      if (chunk.length === 0) continue;
      pcmChunks.push(chunk);
      onChunk?.(chunk);
    }
  }
  if (pcmChunks.length === 0) {
    throw new Error('Empty audio payload returned from TTS model');
  }
  return { wav: encodeWavFromPcm24kMono(Buffer.concat(pcmChunks)), completed: true };
}

function encodeWavFromPcm24kMono(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const sampleRate = 24000;
  const channels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function isRateLimited(state: { keyHash: string; until: number; message: string } | null): boolean {
  return Boolean(state && state.keyHash === getCurrentKeyHash() && Date.now() < state.until);
}

function recordTtsError(
  err: unknown,
  channel: 'live' | 'tts-lite' = 'live',
): { status: number; code: string; message: string } {
  const classified = classifyGeminiError(err);
  if (classified.status === 429) {
    const entry = {
      keyHash: getCurrentKeyHash(),
      // tts-lite Free Tier is 10 RPD; pause attempts longer so we don't stall behind SDK 429 retries
      until: Date.now() + (channel === 'tts-lite' ? 15 * 60_000 : 45_000),
      message: classified.message,
    };
    if (channel === 'tts-lite') {
      ttsLiteRateLimit = entry;
    } else {
      liveRateLimit = entry;
    }
    console.warn(`[TTS rate limit:${channel}]`, (err as { message?: string })?.message ?? '429');
  } else if ((err as Error)?.message !== 'ABORTED') {
    console.error(`[TTS error:${channel}]`, (err as { message?: string })?.message ?? err);
  }
  return classified;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label = 'FIRST_BYTE_TIMEOUT'): Promise<T> {
  let timer: NodeJS.Timeout | null = null;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(label)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  function startOrJoinAudioStream(opts: {
    cacheKey: string;
    speaker: 'hajj' | 'hajjeh';
    text: string;
    emotion: string;
    highPriority: boolean;
  }): { entry: InflightStream; joined: boolean } {
    const existing = inflightStreams.get(opts.cacheKey);
    if (existing && !existing.finished) {
      if (opts.highPriority) existing.promoteToHigh();
      return { entry: existing, joined: true };
    }

    const abortCtrl = new AbortController();
    let resolveDone!: (wav: Buffer) => void;
    let rejectDone!: (err: Error) => void;
    const donePromise = new Promise<Buffer>((resolve, reject) => {
      resolveDone = resolve;
      rejectDone = reject;
    });
    // Prevent Node unhandledRejection when only streaming subscribers handle onError
    donePromise.catch(() => {});

    let promoteFn: () => void = () => {};
    const entry: InflightStream = {
      key: opts.cacheKey,
      engine: 'live',
      chunks: [],
      subscribers: new Set<StreamSubscriber>(),
      wavWaiters: 0,
      finished: false,
      abortCtrl,
      donePromise,
      promoteToHigh: () => promoteFn(),
      maybeAbort: () => {
        if (!entry.finished && entry.subscribers.size === 0 && entry.wavWaiters === 0) {
          abortCtrl.abort();
        }
      },
    };
    inflightStreams.set(opts.cacheKey, entry);

    const emitChunk = (chunk: Buffer, engine: TtsEngine) => {
      if (entry.finished) return;
      entry.engine = engine;
      entry.chunks.push(chunk);
      for (const sub of [...entry.subscribers]) {
        sub.onChunk(chunk, engine);
      }
    };

    const finishOk = (wav: Buffer, engine: TtsEngine, persist: boolean) => {
      if (entry.finished) return;
      entry.finished = true;
      entry.engine = engine;
      entry.wav = wav;
      inflightStreams.delete(opts.cacheKey);
      if (persist) {
        setCachedAudio(opts.cacheKey, wav, true);
      }
      for (const sub of [...entry.subscribers]) {
        sub.onDone(wav, engine);
      }
      entry.subscribers.clear();
      resolveDone(wav);
    };

    const finishErr = (err: unknown) => {
      if (entry.finished) return;
      const typed = err instanceof Error ? err : new Error(String(err));
      entry.finished = true;
      entry.error = typed;
      inflightStreams.delete(opts.cacheKey);
      for (const sub of [...entry.subscribers]) {
        sub.onError(typed);
      }
      entry.subscribers.clear();
      rejectDone(typed);
    };

    void (async () => {
      let primaryErr: unknown = null;
      if (!isRateLimited(liveRateLimit)) {
        try {
          const { wav, completed } = await streamLiveSpeech({
            speaker: opts.speaker,
            text: opts.text,
            emotion: opts.emotion,
            highPriority: opts.highPriority,
            signal: abortCtrl.signal,
            onPromoteReady: (fn) => {
              promoteFn = fn;
            },
            onChunk: (chunk) => {
              liveRateLimit = null;
              emitChunk(chunk, 'live');
            },
          });
          finishOk(wav, 'live', completed);
          return;
        } catch (err) {
          if (abortCtrl.signal.aborted || (err as Error)?.message === 'ABORTED') {
            finishErr(new Error('ABORTED'));
            return;
          }
          primaryErr = err;
          recordTtsError(err, 'live');
          if (entry.chunks.length > 0) {
            finishOk(encodeWavFromPcm24kMono(Buffer.concat(entry.chunks)), 'live', false);
            return;
          }
        }
      }

      if (!isRateLimited(ttsLiteRateLimit) && !abortCtrl.signal.aborted) {
        try {
          const { wav, completed } = await streamLiteTtsSpeech({
            speaker: opts.speaker,
            text: opts.text,
            emotion: opts.emotion,
            signal: abortCtrl.signal,
            onChunk: (chunk) => {
              ttsLiteRateLimit = null;
              emitChunk(chunk, 'tts-lite');
            },
          });
          finishOk(wav, 'tts-lite', completed);
          return;
        } catch (err) {
          if (abortCtrl.signal.aborted || (err as Error)?.message === 'ABORTED') {
            finishErr(new Error('ABORTED'));
            return;
          }
          recordTtsError(err, 'tts-lite');
          if (entry.chunks.length > 0) {
            finishOk(encodeWavFromPcm24kMono(Buffer.concat(entry.chunks)), 'tts-lite', false);
            return;
          }
          if (!primaryErr) primaryErr = err;
        }
      }

      finishErr(primaryErr ?? new Error('Empty audio stream'));
    })();

    return { entry, joined: false };
  }

  app.post('/api/tts', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          code: 'MISSING_KEY',
          error: 'مفتاح GEMINI_API_KEY غير مضبوط على الخادم. أضِفه في الإعدادات ثم اضغط «إعادة المحاولة».',
        });
        return;
      }

      const body = req.body as { speaker?: unknown; text?: unknown; emotion?: unknown };
      const speaker = body?.speaker === 'hajjeh' ? 'hajjeh' : body?.speaker === 'hajj' ? 'hajj' : null;
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      const emotion = typeof body?.emotion === 'string' ? body.emotion.slice(0, 32) : 'warm';

      if (!speaker || !text) {
        res.status(400).json({ code: 'BAD_REQUEST', error: 'المتحدّث أو النص مطلوب لتوليد الصوت.' });
        return;
      }
      if (text.length > 1600) {
        res.status(400).json({ code: 'TEXT_TOO_LONG', error: 'النص طويل أكثر من المسموح في طلب واحد.' });
        return;
      }

      const cacheKey = crypto.createHash('sha256').update(`${CACHE_VERSION}|${speaker}|${emotion}|${text}`).digest('hex');
      const cached = getCachedAudio(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-TTS-Cache', 'HIT');
        res.send(cached);
        return;
      }

      if (isRateLimited(liveRateLimit) && isRateLimited(ttsLiteRateLimit)) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error: liveRateLimit?.message ?? ttsLiteRateLimit?.message ?? 'انتهت حصّة صوت Gemini مؤقتاً.',
        });
        return;
      }

      const { entry, joined } = startOrJoinAudioStream({
        cacheKey,
        speaker,
        text,
        emotion,
        highPriority: false,
      });
      entry.wavWaiters += 1;
      let released = false;
      const releaseWaiter = () => {
        if (released) return;
        released = true;
        entry.wavWaiters = Math.max(0, entry.wavWaiters - 1);
        entry.maybeAbort();
      };
      res.on('close', () => {
        if (!res.writableEnded) releaseWaiter();
      });

      try {
        const wav = await entry.donePromise;
        if (!res.writableEnded) {
          res.setHeader('Content-Type', 'audio/wav');
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.setHeader('X-TTS-Cache', joined ? 'COALESCED' : 'MISS');
          res.send(wav);
        }
      } finally {
        releaseWaiter();
      }
    } catch (err) {
      if (res.writableEnded || (err as Error)?.message === 'ABORTED') return;
      if ((err as Error)?.message === 'FIRST_BYTE_TIMEOUT') {
        res.status(504).json({
          code: 'TIMEOUT',
          error: 'تأخّر رد صوت Gemini. اضغط «إعادة المحاولة» أو شغّل صوت الجهاز الفوري.',
        });
        return;
      }
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, error: classified.message });
    }
  });

  // Low-latency streaming TTS with 0ms fan-out onto any in-flight prefetch of the same line
  app.post('/api/tts/stream', (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          code: 'MISSING_KEY',
          error: 'مفتاح GEMINI_API_KEY غير مضبوط على الخادم. أضِفه في الإعدادات ثم اضغط «إعادة المحاولة».',
        });
        return;
      }

      const body = req.body as { speaker?: unknown; text?: unknown; emotion?: unknown };
      const speaker = body?.speaker === 'hajjeh' ? 'hajjeh' : body?.speaker === 'hajj' ? 'hajj' : null;
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      const emotion = typeof body?.emotion === 'string' ? body.emotion.slice(0, 32) : 'warm';

      if (!speaker || !text) {
        res.status(400).json({ code: 'BAD_REQUEST', error: 'المتحدّث أو النص مطلوب لتوليد الصوت.' });
        return;
      }
      if (text.length > 1600) {
        res.status(400).json({ code: 'TEXT_TOO_LONG', error: 'النص طويل أكثر من المسموح في طلب واحد.' });
        return;
      }

      const cacheKey = crypto.createHash('sha256').update(`${CACHE_VERSION}|${speaker}|${emotion}|${text}`).digest('hex');
      const cached = getCachedAudio(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('X-TTS-Format', 'wav');
        res.setHeader('X-TTS-Cache', 'HIT');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(cached);
        return;
      }

      if (isRateLimited(liveRateLimit) && isRateLimited(ttsLiteRateLimit)) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error: liveRateLimit?.message ?? ttsLiteRateLimit?.message ?? 'انتهت حصّة صوت Gemini مؤقتاً.',
        });
        return;
      }

      const { entry, joined } = startOrJoinAudioStream({
        cacheKey,
        speaker,
        text,
        emotion,
        highPriority: true,
      });

      let clientClosed = false;
      let headersSent = false;

      const sendStreamHeaders = (engine: TtsEngine) => {
        if (headersSent || clientClosed || res.writableEnded) return;
        headersSent = true;
        res.status(200);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-TTS-Format', 'pcm-l16-24000');
        res.setHeader('X-TTS-Engine', engine);
        res.setHeader('X-TTS-Cache', joined ? 'COALESCED' : 'MISS');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();
      };

      const subscriber: StreamSubscriber = {
        onChunk: (chunk, engine) => {
          if (clientClosed || res.writableEnded) return;
          sendStreamHeaders(engine);
          res.write(chunk);
        },
        onDone: () => {
          if (clientClosed || res.writableEnded) return;
          if (!headersSent) {
            res.status(502).json({
              code: 'UPSTREAM_ERROR',
              error: 'لم يصل صوت من Gemini. اضغط «إعادة المحاولة».',
            });
            return;
          }
          res.end();
        },
        onError: (err) => {
          if (clientClosed || res.writableEnded || err.message === 'ABORTED') return;
          if (headersSent) {
            res.end();
            return;
          }
          if (err.message === 'FIRST_BYTE_TIMEOUT') {
            res.status(504).json({
              code: 'TIMEOUT',
              error: 'تأخّر رد صوت Gemini. اضغط «إعادة المحاولة» أو شغّل صوت الجهاز الفوري.',
            });
            return;
          }
          const classified = classifyGeminiError(err);
          res.status(classified.status).json({ code: classified.code, error: classified.message });
        },
      };

      // Listen on res.close (never req.close, which fires after body parsing on Node 22)
      res.on('close', () => {
        if (!res.writableEnded) {
          clientClosed = true;
          entry.subscribers.delete(subscriber);
          entry.maybeAbort();
        }
      });

      // Immediately flush any chunks already buffered by an in-flight prefetch before subscribing to live deltas
      if (entry.chunks.length > 0) {
        const snapshot = [...entry.chunks];
        const eng = entry.engine;
        for (const chunk of snapshot) {
          if (clientClosed || res.writableEnded) return;
          subscriber.onChunk(chunk, eng);
        }
      }

      if (entry.finished) {
        if (entry.wav) {
          subscriber.onDone(entry.wav, entry.engine);
        } else {
          subscriber.onError(entry.error ?? new Error('Empty audio stream'));
        }
        return;
      }

      entry.subscribers.add(subscriber);
    } catch (err) {
      if (!res.headersSent && !res.writableEnded) {
        const classified = classifyGeminiError(err);
        res.status(classified.status).json({ code: classified.code, error: classified.message });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Infinite swap fallback: generates a fresh authentic Galilean proverb question once the 25 bundled alternates are exhausted
  app.post('/api/alt-question', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          code: 'MISSING_KEY',
          error: 'مفتاح GEMINI_API_KEY غير مضبوط لتوليد سؤال جديد.',
        });
        return;
      }

      const body = req.body as { excludePrompts?: unknown };
      const excludePrompts = Array.isArray(body?.excludePrompts)
        ? body.excludePrompts.filter((p): p is string => typeof p === 'string').slice(-40)
        : [];

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You create fun, family-friendly, authentic Palestinian Galilean colloquial Arabic proverb quiz questions for high-school students at Al-Bashaer School in Sakhnin (Al-Mikir, Sakhnin, Eilabun). Always write in warm natural Palestinian Galilean Arabic. Keep the explanation as a snappy 2-line banter between an affectionate grandfather (hajj) and grandmother (hajjeh). Never repeat any proverb in the exclude list.',
        input: `أنشئ سؤال مثل شعبي فلسطيني/جليلي جديد وممتع (إما "أكمل المثل" أو "شو معنى المثل") مع الإجابة الدقيقة وتلميحين متدرّجين وشرح مرح من سطرين بين الحج والحجة. تجنّب تكرار هذه الأمثال:\n${excludePrompts.join('\n')}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['complete', 'meaning'] },
              prompt: { type: 'string' },
              answer: { type: 'string' },
              hint1: { type: 'string' },
              hint2: { type: 'string' },
              hajjLine: { type: 'string' },
              hajjehLine: { type: 'string' },
            },
            required: ['kind', 'prompt', 'answer', 'hint1', 'hint2', 'hajjLine', 'hajjehLine'],
          },
        },
        store: false,
      } as Parameters<typeof ai.interactions.create>[0]);

      const rawText = (interaction as { output_text?: string }).output_text?.trim() ?? '';
      if (!rawText) {
        throw new Error('Empty response from text model');
      }
      const parsed = JSON.parse(rawText) as {
        kind: 'complete' | 'meaning';
        prompt: string;
        answer: string;
        hint1: string;
        hint2: string;
        hajjLine: string;
        hajjehLine: string;
      };
      res.json(parsed);
    } catch (err) {
      console.error('[Alt question error]', err);
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, error: classified.message });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
