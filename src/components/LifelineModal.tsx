import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Lightbulb,
  Pause,
  PhoneCall,
  PhoneOff,
  Play,
  RotateCcw,
  Shuffle,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { playSfx, startPhoneRing, stopPhoneRing } from '../lib/sfx.ts';
import type { Emotion, LifelineModalType, Speaker } from '../types/show.ts';

interface LifelineModalProps {
  type: LifelineModalType;
  questionPrompt: string;
  onClose: () => void;
  onSpeakHost: (
    speaker: Speaker,
    text: string,
    opts?: { emotion?: Emotion; ttsText?: string; volumeBoost?: number },
  ) => void;
  onPrefetchHost: (speaker: Speaker, text: string, opts?: { emotion?: Emotion }) => void;
  onSilenceHost: () => void;
  onTriggerHint: () => void;
}

type CallPhase = 'idle' | 'ringing' | 'talking' | 'ended';

const CALL_RING_SECONDS = 5;
const CALL_TALK_SECONDS = 30;
const CLASS_HELP_SECONDS = 30;

const TOWN_OPTIONS = [
  {
    id: 'maker',
    label: 'أهل المكر',
    cheer: 'يا أهل المكر، وين الفزعة؟! صفّ البشائر بيناديكم!',
    tts: 'يَا أَهِلْ الْمِكِرْ، وِينْ الْفَزْعِة؟! صَفّ الْبَشَائِرْ بْيِنَادِيكُمْ!',
  },
  {
    id: 'sakhnin',
    label: 'أهل سخنين',
    cheer: 'يا أهل سخنين، ورّونا الشطارة! أعطونا الجواب!',
    tts: 'يَا أَهِلْ سَخْنِينْ، وَرُّونَا الشَّطَارَة! أَعْطُونَا الْجَوَابْ!',
  },
  {
    id: 'eilabun',
    label: 'أهل عيلبون',
    cheer: 'يا أهل عيلبون، الفزعة يا حبايب! مين بدّه يحلّها؟',
    tts: 'يَا أَهِلْ عِيلَبُونْ، الْفَزْعِة يَا حَبَايِبْ! مِينْ بِدُّو يْحِلَّهَا؟',
  },
  {
    id: 'rest',
    label: 'باقي الصف',
    sub: 'عرّابة · دير حنّا · طمرة · شعب · كفر ياسيف',
    cheer: 'عرّابة ودير حنّا وطمرة وشعب وكفر ياسيف... بدنا فزعة من باقي الصف!',
    tts: 'عَرَّابِة وْدِيرْ حَنَّا وْطَمْرَة وْشَعَبْ وْكُفُرْ يَاسِيفْ، بِدْنَا فَزْعِة مِنْ بَاقِي الصَّفّ!',
  },
];

const TEACHER_SHOUT_DISPLAY = 'الووووووووو!!!!!!!';
const TEACHER_SHOUT_TTS = 'أَلُووووووووو!!!!!!!';
const MAHMOUD_CALL_DISPLAY = 'ألووووووو! يا محمود، وينك يا بطل؟! معكم تلاتين ثانية بس!';
const MAHMOUD_CALL_TTS = 'أَلُووووووووو! يَا مَحْمُودْ، وِينَكْ يَا بَطَلْ؟! مَعْكُمْ تَلَاتِينْ ثَانْيِة بَسّ!';

const OTHER_CLASS_OPTIONS = [
  {
    id: 'grade7-1',
    label: 'سابع 1',
    cheer: 'يا صفّ سابع واحد، ابعتولنا أشطر طالب يفزع لصفّنا بهالسؤال!',
    tts: 'يَا صَفّ سَابِعْ وَاحَدْ، ابْعَتُولْنَا أَشْطَرْ طَالِبْ يِفْزَعْ لَصَفْنَا بْهَالسُّؤَالْ!',
  },
  {
    id: 'grade7-2',
    label: 'سابع 2',
    cheer: 'نداء لصفّ سابع تنين! بدنا فزعة طالب بطل بالأمثال الشعبية!',
    tts: 'نِدَاءْ لَصَفّ سَابِعْ تْنِينْ! بِدْنَا فَزْعِة طَالِبْ بَطَلْ بِالْأَمْثَالْ الشَّعْبِيِّة!',
  },
  {
    id: 'grade7-3',
    label: 'سابع 3',
    cheer: 'يا أهل سابع تلاتة! مين أشطر واحد عندكم يجي يفزع لصفّنا اليوم؟!',
    tts: 'يَا أَهِلْ سَابِعْ تَلَاتِة! مِينْ أَشْطَرْ وَاحَدْ عِنْدْكُمْ يِيجِي يِفْزَعْ لَصَفْنَا الْيُومْ؟!',
  },
  {
    id: 'grade7-4',
    label: 'سابع 4',
    cheer: 'نداء لصفّ سابع أربعة! الحقونا بفزعة سريعة من عندكم!',
    tts: 'نِدَاءْ لَصَفّ سَابِعْ أَرْبَعَة! الْحَقُونَا بْفَزْعِة سَرِيعَة مِنْ عِنْدْكُمْ!',
  },
];

export function LifelineModal({
  type,
  questionPrompt,
  onClose,
  onSpeakHost,
  onPrefetchHost,
  onSilenceHost,
  onTriggerHint,
}: LifelineModalProps) {
  const [callee, setCallee] = useState<'teacher' | 'mahmoud' | null>(null);
  const [callPhase, setCallPhase] = useState<CallPhase>('idle');
  const [ringSecondsLeft, setRingSecondsLeft] = useState(CALL_RING_SECONDS);

  const [selectedTown, setSelectedTown] = useState<string | null>(null);
  const [selectedOtherClass, setSelectedOtherClass] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [calledGuestLabel, setCalledGuestLabel] = useState<string | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState(CALL_TALK_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);

  const spinTimerRef = useRef<number | null>(null);
  const ringIntervalRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);

  const clearRingTimers = useCallback(() => {
    stopPhoneRing();
    if (ringIntervalRef.current !== null) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
  }, []);

  const clearSpinTimer = useCallback(() => {
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearRingTimers();
    clearSpinTimer();
    setCallee(null);
    setCallPhase('idle');
    setRingSecondsLeft(CALL_RING_SECONDS);
    setSelectedTown(null);
    setSelectedOtherClass(null);
    setGuestName('');
    setCalledGuestLabel(null);
    setIsSpinning(false);
    setSecondsLeft(type === 'call' ? CALL_TALK_SECONDS : CLASS_HELP_SECONDS);
    setTimerRunning(false);
    return () => {
      clearRingTimers();
      clearSpinTimer();
    };
  }, [type, clearRingTimers, clearSpinTimer]);

  useEffect(() => {
    if (!timerRunning) return;
    if (secondsLeft <= 0) {
      setTimerRunning(false);
      playSfx('horn');
      if (type === 'call' && callPhase === 'talking') {
        setCallPhase('ended');
      }
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft, type, callPhase]);

  if (!type) return null;

  const handleClose = () => {
    clearRingTimers();
    clearSpinTimer();
    onClose();
  };

  const handleCall = (target: 'teacher' | 'mahmoud') => {
    clearRingTimers();
    onSilenceHost();
    setCallee(target);
    setCallPhase('ringing');
    setRingSecondsLeft(CALL_RING_SECONDS);
    setSecondsLeft(CALL_TALK_SECONDS);
    setTimerRunning(false);

    // Continuous 5-second realistic phone ring before the 30-second call begins
    startPhoneRing(CALL_RING_SECONDS);

    // Pre-fetch greeting during the 5-second ring so it blasts at 0ms when answered
    if (target === 'teacher') {
      onPrefetchHost('hajjeh', TEACHER_SHOUT_TTS, { emotion: 'comic_shout' });
    } else {
      onPrefetchHost('hajj', MAHMOUD_CALL_TTS, { emotion: 'happy' });
    }

    ringIntervalRef.current = window.setInterval(() => {
      setRingSecondsLeft((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);

    ringTimeoutRef.current = window.setTimeout(() => {
      clearRingTimers();
      setRingSecondsLeft(0);
      setCallPhase('talking');
      setSecondsLeft(CALL_TALK_SECONDS);
      setTimerRunning(true);
      playSfx('tick');
      if (target === 'teacher') {
        onSpeakHost('hajjeh', TEACHER_SHOUT_DISPLAY, {
          ttsText: TEACHER_SHOUT_TTS,
          emotion: 'comic_shout',
          volumeBoost: 1.85,
        });
      } else {
        onSpeakHost('hajj', MAHMOUD_CALL_DISPLAY, {
          ttsText: MAHMOUD_CALL_TTS,
          emotion: 'happy',
          volumeBoost: 1.35,
        });
      }
    }, CALL_RING_SECONDS * 1000);
  };

  const handleCancelRing = () => {
    clearRingTimers();
    setCallPhase('idle');
    setCallee(null);
    setRingSecondsLeft(CALL_RING_SECONDS);
    setSecondsLeft(CALL_TALK_SECONDS);
  };

  const handleEndCall = () => {
    clearRingTimers();
    setTimerRunning(false);
    setSecondsLeft(0);
    setCallPhase('ended');
    playSfx('tick');
  };

  const handlePickTown = (townId: string) => {
    if (isSpinning) return;
    setSelectedTown(townId);
    setSecondsLeft(CLASS_HELP_SECONDS);
    setTimerRunning(true);
    playSfx('reveal');
    const town = TOWN_OPTIONS.find((t) => t.id === townId);
    if (town) onSpeakHost('hajj', town.cheer, { ttsText: town.tts });
  };

  const handleRandomTown = () => {
    if (isSpinning) return;
    setIsSpinning(true);
    setTimerRunning(false);
    let step = 0;
    const totalSteps = 12 + Math.floor(Math.random() * 5);

    const tick = () => {
      const idx = step % TOWN_OPTIONS.length;
      setSelectedTown(TOWN_OPTIONS[idx].id);
      playSfx('tick');
      step += 1;
      if (step < totalSteps) {
        spinTimerRef.current = window.setTimeout(tick, 65 + step * 14);
      } else {
        setIsSpinning(false);
        setSecondsLeft(CLASS_HELP_SECONDS);
        setTimerRunning(true);
        playSfx('reveal');
        const winner = TOWN_OPTIONS[(step - 1) % TOWN_OPTIONS.length];
        onSpeakHost('hajjeh', winner.cheer, { ttsText: winner.tts });
      }
    };
    tick();
  };

  const handleSummonOtherClass = (classId: string | null, customName?: string) => {
    if (isSpinning) return;
    const trimmed = (customName ?? guestName).trim();
    const chosen = OTHER_CLASS_OPTIONS.find((c) => c.id === classId);
    setSelectedOtherClass(classId);
    setSecondsLeft(CLASS_HELP_SECONDS);
    setTimerRunning(true);
    playSfx('reveal');

    if (trimmed) {
      const displayLabel = chosen ? `${trimmed} (${chosen.label})` : trimmed;
      setCalledGuestLabel(displayLabel);
      onSpeakHost(
        'hajjeh',
        `يا أهلاً بـ ${trimmed}! نوّرت صفّ البشائر يا ضيفنا! تعال افْزَع لصفّنا بهالسؤال وورّينا الشطارة!`,
        {
          ttsText: `يَا أَهْلاً بِ${trimmed}! نَوَّرْتْ صَفّ الْبَشَائِرْ يَا ضِيفْنَا! تَعَالْ افْزَعْ لَصَفْنَا بْهَالسُّؤَالْ وْوَرِّينَا الشَّطَارَة!`,
        },
      );
      return;
    }

    if (chosen) {
      setCalledGuestLabel(chosen.label);
      onSpeakHost('hajj', chosen.cheer, { ttsText: chosen.tts });
    }
  };

  const handleRandomOtherClass = () => {
    if (isSpinning) return;
    setIsSpinning(true);
    setTimerRunning(false);
    let step = 0;
    const totalSteps = 11 + Math.floor(Math.random() * 5);

    const tick = () => {
      const idx = step % OTHER_CLASS_OPTIONS.length;
      setSelectedOtherClass(OTHER_CLASS_OPTIONS[idx].id);
      playSfx('tick');
      step += 1;
      if (step < totalSteps) {
        spinTimerRef.current = window.setTimeout(tick, 65 + step * 14);
      } else {
        setIsSpinning(false);
        const winner = OTHER_CLASS_OPTIONS[(step - 1) % OTHER_CLASS_OPTIONS.length];
        setCalledGuestLabel(guestName.trim() ? `${guestName.trim()} (${winner.label})` : winner.label);
        setSecondsLeft(CLASS_HELP_SECONDS);
        setTimerRunning(true);
        playSfx('reveal');
        onSpeakHost('hajjeh', winner.cheer, { ttsText: winner.tts });
      }
    };
    tick();
  };

  const headerMeta =
    type === 'call'
      ? {
          icon: PhoneCall,
          kicker: 'المساعدة 1 · غير محدودة',
          title: 'اتّصل بالمعلّمة أو بمحمود',
        }
      : type === 'student'
        ? {
            icon: Users,
            kicker: 'المساعدة 2 · غير محدودة',
            title: 'فزعة طالب من الصف',
          }
        : {
            icon: UserPlus,
            kicker: 'المساعدة 4 · غير محدودة',
            title: 'فزعة طالب من صف تاني',
          };

  const HeaderIcon = headerMeta.icon;
  const calleeLabel = callee === 'teacher' ? 'المعلّمة' : 'محمود';
  const displayedSeconds = type === 'call' && callPhase === 'ringing' ? ringSecondsLeft : secondsLeft;
  const callProgress =
    type === 'call'
      ? callPhase === 'ringing'
        ? ringSecondsLeft / CALL_RING_SECONDS
        : callPhase === 'talking'
          ? secondsLeft / CALL_TALK_SECONDS
          : callPhase === 'ended'
            ? 0
            : 1
      : Math.min(1, secondsLeft / CLASS_HELP_SECONDS);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D0B09]/88"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lifeline-modal-title"
    >
      <div className="animate-stage-in w-full max-w-lg rounded-xl bg-[#1C1915] ring-1 ring-[#F5EFE4]/15 p-6 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-lg bg-[#D99B26]/15 text-[#EBB347] flex items-center justify-center shrink-0 ${
                type === 'call' && callPhase === 'ringing' ? 'animate-pulse' : ''
              }`}
            >
              <HeaderIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-[#968B7D]">{headerMeta.kicker}</p>
              <h2 id="lifeline-modal-title" className="font-display text-2xl font-bold text-[#F5EFE4]">
                {headerMeta.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 min-h-10 min-w-10 rounded-lg text-[#968B7D] hover:text-[#F5EFE4] hover:bg-[#2F2A22] flex items-center justify-center transition-colors shrink-0"
            aria-label="إغلاق النافذة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#D7CEC0] bg-[#141210] rounded-lg px-4 py-3 leading-relaxed">
          {questionPrompt}
        </p>

        {type === 'call' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleCall('teacher')}
                className={`px-4 py-3.5 min-h-12 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  callee === 'teacher' && callPhase !== 'idle'
                    ? 'bg-[#D99B26] text-[#141210]'
                    : 'bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4]'
                }`}
              >
                اتّصل بالمعلّمة
              </button>
              <button
                type="button"
                onClick={() => handleCall('mahmoud')}
                className={`px-4 py-3.5 min-h-12 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  callee === 'mahmoud' && callPhase !== 'idle'
                    ? 'bg-[#D99B26] text-[#141210]'
                    : 'bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4]'
                }`}
              >
                اتّصل بمحمود
              </button>
            </div>
            {callPhase === 'talking' && callee === 'teacher' ? (
              <div className="animate-stage-in rounded-lg bg-[#2A2112] ring-1 ring-[#D99B26]/55 px-4 py-2.5 text-center">
                <span className="text-xs font-semibold text-[#EBB347] ml-2">الحجة:</span>
                <span className="font-display text-2xl font-bold text-[#F5EFE4] tracking-wide">
                  «{TEACHER_SHOUT_DISPLAY}»
                </span>
              </div>
            ) : (
              <p className="text-xs text-[#968B7D] text-center">
                صوت الرنّة بيستمرّ 5 ثواني، وبعدها بتفتح المكالمة لمدة 30 ثانية فقط.
              </p>
            )}
          </div>
        )}

        {type === 'student' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {TOWN_OPTIONS.map((town) => {
                const active = selectedTown === town.id;
                return (
                  <button
                    key={town.id}
                    type="button"
                    onClick={() => handlePickTown(town.id)}
                    className={`px-4 py-3 min-h-12 rounded-lg text-right transition-colors ${
                      active
                        ? 'bg-[#D99B26] text-[#141210]'
                        : 'bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4]'
                    }`}
                  >
                    <span className="block text-sm font-semibold whitespace-nowrap">{town.label}</span>
                    {town.sub && (
                      <span
                        className={`block text-[11px] truncate mt-0.5 ${
                          active ? 'text-[#141210]/80' : 'text-[#968B7D]'
                        }`}
                      >
                        {town.sub}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleRandomTown}
              disabled={isSpinning}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-10 rounded-lg border border-[#F5EFE4]/15 hover:bg-[#25211B] text-[#EBB347] text-sm font-medium transition-colors disabled:opacity-60"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              <span>{isSpinning ? 'عم بنختار...' : 'اختيار بلد عشوائياً'}</span>
            </button>
          </div>
        )}

        {type === 'otherClass' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {OTHER_CLASS_OPTIONS.map((cls) => {
                const active = selectedOtherClass === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => handleSummonOtherClass(cls.id)}
                    className={`px-4 py-3.5 min-h-12 rounded-lg text-center transition-colors ${
                      active
                        ? 'bg-[#D99B26] text-[#141210]'
                        : 'bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4]'
                    }`}
                  >
                    <span className="block font-display text-lg font-bold whitespace-nowrap">{cls.label}</span>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!guestName.trim() && !selectedOtherClass) return;
                handleSummonOtherClass(selectedOtherClass, guestName);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={40}
                placeholder="اسم الطالب (اختياري)..."
                className="flex-1 min-w-0 px-3.5 py-2.5 min-h-10 rounded-lg bg-[#141210] border border-[#F5EFE4]/15 text-sm text-[#F5EFE4] placeholder:text-[#7F7568] focus:outline-none focus:border-[#D99B26]"
              />
              <button
                type="submit"
                disabled={!guestName.trim() && !selectedOtherClass}
                className="px-4 py-2.5 min-h-10 rounded-lg bg-[#25211B] hover:bg-[#D99B26] text-[#F5EFE4] hover:text-[#141210] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-45"
              >
                نادِ الضيف
              </button>
            </form>

            <button
              type="button"
              onClick={handleRandomOtherClass}
              disabled={isSpinning}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-10 rounded-lg border border-[#F5EFE4]/15 hover:bg-[#25211B] text-[#EBB347] text-sm font-medium transition-colors disabled:opacity-60"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              <span>{isSpinning ? 'عم بنختار...' : 'صف عشوائي منهن'}</span>
            </button>
          </div>
        )}

        {/* Active countdown bar */}
        <div className="pt-4 border-t border-[#F5EFE4]/10 space-y-3">
          <div className="w-full h-1.5 bg-[#F5EFE4]/10 rounded-full overflow-hidden" aria-hidden="true">
            <div
              className={`h-full transition-transform duration-300 origin-right ${
                type === 'call' && callPhase === 'ringing'
                  ? 'bg-[#EBB347]'
                  : displayedSeconds <= 5 && (type !== 'call' || callPhase === 'talking' || callPhase === 'ended')
                    ? 'bg-[#F05A66]'
                    : 'bg-[#D99B26]'
              }`}
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, callProgress))})` }}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p
                className={`text-xs ${
                  type === 'call' && callPhase === 'ended'
                    ? 'text-[#F05A66] font-semibold'
                    : type === 'call' && callPhase === 'ringing'
                      ? 'text-[#EBB347] font-semibold'
                      : 'text-[#968B7D]'
                }`}
              >
                {type === 'call'
                  ? callPhase === 'idle'
                    ? 'جاهز للاتصال · رنّة 5 ث ثم حكي 30 ث'
                    : callPhase === 'ringing'
                      ? `عم برنّ على ${calleeLabel}...`
                      : callPhase === 'talking'
                        ? `${calleeLabel} ع الخط · مدة الحكي 30 ثانية فقط`
                        : 'انتهى وقت المكالمة (30 ثانية)'
                  : secondsLeft === 0
                    ? 'خلص الوقت — تقدر تزيد وقت لو بدك'
                    : type === 'student' && selectedTown
                      ? `الدور ع ${TOWN_OPTIONS.find((t) => t.id === selectedTown)?.label}`
                      : type === 'otherClass' && calledGuestLabel
                        ? `فزعة ضيفنا: ${calledGuestLabel}`
                        : 'مؤقّت التشاور بالصف'}
              </p>
              <p
                className={`font-display text-3xl font-bold tabular-nums leading-tight ${
                  type === 'call' && callPhase === 'ringing'
                    ? 'text-[#EBB347]'
                    : (displayedSeconds <= 5 && displayedSeconds > 0) ||
                        (type === 'call' && callPhase === 'ended')
                      ? 'text-[#F05A66]'
                      : 'text-[#F5EFE4]'
                }`}
              >
                00:{String(displayedSeconds).padStart(2, '0')}
              </p>
            </div>

            {type === 'call' ? (
              <div className="flex items-center gap-2">
                {callPhase === 'ringing' && (
                  <button
                    type="button"
                    onClick={handleCancelRing}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-10 rounded-lg bg-[#25211B] hover:bg-[#3A2022] text-[#F2B8BD] text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>إلغاء الرنّة</span>
                  </button>
                )}

                {callPhase === 'talking' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTimerRunning((r) => !r)}
                      className="p-2.5 min-h-10 min-w-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4] flex items-center justify-center transition-colors"
                      aria-label={timerRunning ? 'إيقاف المؤقت' : 'استئناف المؤقت'}
                    >
                      {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleEndCall}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-10 rounded-lg bg-[#C81E2B]/20 hover:bg-[#C81E2B] text-[#F5EFE4] text-xs font-semibold whitespace-nowrap transition-colors"
                    >
                      <PhoneOff className="w-4 h-4" />
                      <span>إنهاء</span>
                    </button>
                  </>
                )}

                {callPhase === 'ended' && callee && (
                  <button
                    type="button"
                    onClick={() => handleCall(callee)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#EBB347] text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>إعادة الاتصال</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="p-2.5 min-h-10 min-w-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4] flex items-center justify-center transition-colors"
                  aria-label={timerRunning ? 'إيقاف المؤقت' : 'تشغيل المؤقت'}
                >
                  {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSecondsLeft((s) => s + 15)}
                  className="px-3 py-2 min-h-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] text-xs font-medium whitespace-nowrap transition-colors"
                >
                  +15 ث
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(CLASS_HELP_SECONDS);
                  }}
                  className="p-2.5 min-h-10 min-w-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] flex items-center justify-center transition-colors"
                  aria-label="إعادة المؤقت"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onTriggerHint();
              handleClose();
            }}
            className="inline-flex items-center gap-1.5 text-sm text-[#EBB347] hover:underline whitespace-nowrap"
          >
            <Lightbulb className="w-4 h-4" aria-hidden="true" />
            <span>اكشف تلميح كمان</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="px-5 py-2.5 min-h-10 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-sm font-semibold transition-colors whitespace-nowrap"
          >
            رجوع للسؤال
          </button>
        </div>
      </div>
    </div>
  );
}
