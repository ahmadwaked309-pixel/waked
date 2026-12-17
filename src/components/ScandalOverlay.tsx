import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Laugh,
  Play,
  Plus,
  RotateCcw,
  Send,
  Shuffle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { LIFELINE_DEFS } from '../data/assets.ts';
import { SCANDAL_TOWN_FILTERS, parseVerdictInput } from '../data/scandalSpotter.ts';
import type {
  ScandalChoice,
  ScandalState,
  ScandalTownFilter,
  ScandalVerdict,
  TeamScore,
  VoiceMode,
} from '../types/show.ts';

interface ScandalOverlayProps {
  scandal: ScandalState;
  lineIndex: number;
  townFilter: ScandalTownFilter;
  isSpeaking: boolean;
  audioError: string | null;
  voiceMode: VoiceMode;
  teams: TeamScore[];
  onPrevLine: () => void;
  onNextLine: () => void;
  onReplayLine: () => void;
  onUseDeviceVoice: () => void;
  onUseGeminiVoice: () => void;
  onSelectLine: (idx: number) => void;
  onChangeTownFilter: (filter: ScandalTownFilter) => void;
  onRerollCallout: () => void;
  onUpdateStudentName: (name: string) => void;
  onPickChoice: (choice: ScandalChoice) => void;
  onSubmitVerdict: (verdict: ScandalVerdict) => void;
  onAwardBonus: () => void;
  onResume: () => void;
}

export function ScandalOverlay({
  scandal,
  lineIndex,
  townFilter,
  isSpeaking,
  audioError,
  voiceMode,
  teams,
  onPrevLine,
  onNextLine,
  onReplayLine,
  onUseDeviceVoice,
  onUseGeminiVoice,
  onSelectLine,
  onChangeTownFilter,
  onRerollCallout,
  onUpdateStudentName,
  onPickChoice,
  onSubmitVerdict,
  onAwardBonus,
  onResume,
}: ScandalOverlayProps) {
  const [typedVerdict, setTypedVerdict] = useState('');
  const [verdictHint, setVerdictHint] = useState<string | null>(null);

  useEffect(() => {
    setTypedVerdict('');
    setVerdictHint(null);
  }, [scandal.flashKey, scandal.step]);

  if (!scandal.active) return null;

  const currentLine = scandal.lines[lineIndex] ?? scandal.lines[0];
  const isHajj = currentLine?.speaker === 'hajj';
  const sortedTeams = [...teams].sort((a, b) => b.points - a.points);
  const isPraise = scandal.step === 'verdict' && scandal.verdict === 'good';
  const isRoast = scandal.step === 'verdict' && scandal.verdict === 'bad';
  const bonusTeam = scandal.calloutTeamId
    ? teams.find((t) => t.id === scandal.calloutTeamId)
    : undefined;

  const primaryCta =
    scandal.mode === 'intro_rules'
      ? 'ابدأ أسئلة 1–25'
      : scandal.mode === 'halfway'
        ? 'كمّل أسئلة 26–50'
        : 'كمّل العرض';

  const kickerText =
    scandal.mode === 'intro_rules'
      ? 'كبسة الفضيحة الأولى · 6:40 – 7:20'
      : scandal.mode === 'halfway'
        ? 'كبسة الفضيحة التانية · نص الطريق (بعد سؤال 25)'
        : isPraise
          ? 'حكم الحجة · مديح وتصفيق'
          : isRoast
            ? 'حكم الحجة · بهدلة خفيفة عالهوا'
            : scandal.calloutTag ?? 'زرّ الفضيحة · تمّ إيقاف الكل';

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseVerdictInput(typedVerdict);
    if (!parsed) {
      setVerdictHint('اكتب «حلوة» أو «مش حلوة» (أو اضغط أحد الزرّين فوق).');
      return;
    }
    setVerdictHint(null);
    onSubmitVerdict(parsed);
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[105px] md:top-16 bottom-0 z-50 flex flex-col justify-between"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scandal-headline"
    >
      {/* Dramatic one-shot red flash (respects prefers-reduced-motion) */}
      <div
        key={scandal.flashKey}
        className="pointer-events-none fixed inset-0 bg-[#C81E2B] animate-scandal-flash"
        aria-hidden="true"
      />

      {/* Minimal top banner leaving the 3D Hajj & Hajjeh clearly visible in the middle */}
      <div
        className={`px-4 sm:px-8 pt-3 sm:pt-4 pb-8 ${
          isPraise
            ? 'bg-gradient-to-b from-[#172116]/92 via-[#172116]/45 to-transparent'
            : 'bg-gradient-to-b from-[#240C0E]/92 via-[#240C0E]/45 to-transparent'
        }`}
      >
        <div className="max-w-4xl mx-auto text-center space-y-1">
          <p
            className={`text-xs sm:text-sm font-semibold tabular-nums ${
              isPraise ? 'text-[#8CD3A3]' : 'text-[#F57882]'
            }`}
          >
            {kickerText}
          </p>
          <h2
            id="scandal-headline"
            className="font-display text-3xl sm:text-5xl font-bold text-[#F5EFE4] leading-tight text-balance"
          >
            {scandal.headline}
          </h2>
        </div>
      </div>

      {/* Bottom solid interactive dock over the live 3D scene (zero backdrop-blur) */}
      <div className="px-3 sm:px-6 pb-3 sm:pb-5 flex justify-center">
        <div
          key={`dock-${scandal.flashKey}`}
          className={`pointer-events-auto animate-shake-hit w-full max-w-4xl rounded-xl p-4 sm:p-6 space-y-4 max-h-[50vh] overflow-y-auto shadow-[0_24px_70px_rgba(0,0,0,0.82)] ${
            isPraise
              ? 'bg-[#172019]/96 ring-1 ring-[#3F8F5B]/65'
              : 'bg-[#1C1213]/96 ring-1 ring-[#C81E2B]/65'
          }`}
        >
          {/* Active spoken Hajj / Hajjeh line */}
          {currentLine && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-xs text-[#C7BCAE]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#EBB347] text-sm">
                    {isHajj ? 'الحج' : 'الحجة'}
                  </span>
                  {isSpeaking && (
                    <span className="inline-flex items-end gap-0.5 h-3" aria-label="يتحدث الآن">
                      <span className="w-0.5 h-full bg-[#EBB347] animate-eq-1" />
                      <span className="w-0.5 h-full bg-[#EBB347] animate-eq-2" />
                      <span className="w-0.5 h-full bg-[#EBB347] animate-eq-3" />
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onReplayLine}
                    className="inline-flex items-center gap-1 text-xs text-[#EBB347] hover:underline whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>أعد الصوت</span>
                  </button>
                  {scandal.lines.length > 1 && (
                    <span className="tabular-nums text-[#968B7D]">
                      {lineIndex + 1} / {scandal.lines.length}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-lg sm:text-xl lg:text-2xl text-[#F5EFE4] leading-relaxed font-medium">
                «{currentLine.text}»
              </p>

              {audioError && voiceMode !== 'muted' && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#F2B8BD]">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{audioError}</span>
                  </span>
                  {voiceMode === 'gemini' ? (
                    <button
                      type="button"
                      onClick={onUseDeviceVoice}
                      className="underline text-[#EBB347] font-medium whitespace-nowrap"
                    >
                      شغّل صوت الجهاز الفوري
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onUseGeminiVoice}
                      className="underline text-[#EBB347] font-medium whitespace-nowrap"
                    >
                      شغّل صوت Gemini
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReplayLine}
                    className="underline text-[#F5EFE4] whitespace-nowrap"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              )}

              {/* Step controls when multiple lines exist (scripted stops or 2-line verdict) */}
              {scandal.lines.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onPrevLine}
                    disabled={lineIndex === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-9 rounded-lg bg-[#2A1D1E] hover:bg-[#382729] text-[#F5EFE4] text-xs disabled:opacity-40 whitespace-nowrap"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>السابقة</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNextLine}
                    disabled={lineIndex >= scandal.lines.length - 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-9 rounded-lg bg-[#2A1D1E] hover:bg-[#382729] text-[#F5EFE4] text-xs disabled:opacity-40 whitespace-nowrap"
                  >
                    <span>التالية</span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-1.5 mr-auto">
                    {scandal.lines.map((l, i) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => onSelectLine(i)}
                        aria-label={`الجملة ${i + 1}`}
                        className={`h-2 rounded-full transition-all ${
                          i === lineIndex
                            ? 'w-6 bg-[#EBB347]'
                            : 'w-2 bg-[#F5EFE4]/25 hover:bg-[#F5EFE4]/45'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MANUAL STEP 1: Callout — choose Proverb or Joke (+ optional name & town filter) */}
          {scandal.step === 'callout' && (
            <div className="pt-3 border-t border-[#F5EFE4]/12 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onPickChoice('proverb')}
                  className="inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-12 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                  <span>اختار يحكي مثل شعبي</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPickChoice('joke')}
                  className="inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-12 rounded-lg bg-[#2E1F20] hover:bg-[#3E2A2C] ring-1 ring-[#F5EFE4]/15 text-[#F5EFE4] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
                >
                  <Laugh className="w-4 h-4 text-[#EBB347]" aria-hidden="true" />
                  <span>اختار يحكي نكتة</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-1">
                  {SCANDAL_TOWN_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChangeTownFilter(f.id)}
                      className={`px-2.5 py-1.5 min-h-8 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        townFilter === f.id
                          ? 'bg-[#C81E2B] text-[#F5EFE4]'
                          : 'bg-[#261A1B] text-[#C7BCAE] hover:text-[#F5EFE4]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={scandal.studentName ?? ''}
                  onChange={(e) => onUpdateStudentName(e.target.value)}
                  placeholder="اسم الطالب (اختياري)"
                  maxLength={28}
                  className="px-3 py-1.5 min-h-9 w-44 rounded-lg bg-[#140D0E] border border-[#F5EFE4]/15 text-xs sm:text-sm text-[#F5EFE4] placeholder:text-[#8E7D7F]"
                  aria-label="اسم الطالب اختياري"
                />
              </div>
            </div>
          )}

          {/* MANUAL STEP 2: Awaiting verdict after the student speaks in class */}
          {scandal.step === 'awaiting_verdict' && (
            <div className="pt-3 border-t border-[#F5EFE4]/12 space-y-3">
              <p className="text-xs text-[#C7BCAE]">
                بعد ما يحكي الطالب {scandal.choice === 'proverb' ? 'المثل' : 'النكتة'} بالصف — احكم عليه:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onSubmitVerdict('good')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-12 rounded-lg bg-[#2E7D4B] hover:bg-[#3A945B] text-[#F5EFE4] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {scandal.choice === 'proverb' ? 'مثل حلو! امدحيه يا حجة' : 'نكتة حلوة! امدحيه يا حجة'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onSubmitVerdict('bad')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-12 rounded-lg bg-[#C81E2B] hover:bg-[#E02D3B] text-[#F5EFE4] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
                >
                  <Flame className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {scandal.choice === 'proverb' ? 'مش ضابط! بهدليه يا حجة' : 'باردة! بهدليه يا حجة'}
                  </span>
                </button>
              </div>

              <form onSubmit={handleTypedSubmit} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={typedVerdict}
                  onChange={(e) => {
                    setTypedVerdict(e.target.value);
                    if (verdictHint) setVerdictHint(null);
                  }}
                  placeholder="أو اكتب رأيك: حلوة / بتجنن / مش حلوة / باردة..."
                  className="flex-1 min-w-[200px] px-3 py-2 min-h-10 rounded-lg bg-[#140D0E] border border-[#F5EFE4]/15 text-xs sm:text-sm text-[#F5EFE4] placeholder:text-[#8E7D7F]"
                  aria-label="اكتب حكم الصف"
                />
                <input
                  type="text"
                  value={scandal.studentName ?? ''}
                  onChange={(e) => onUpdateStudentName(e.target.value)}
                  placeholder="اسمه (اختياري)"
                  maxLength={28}
                  className="w-36 px-3 py-2 min-h-10 rounded-lg bg-[#140D0E] border border-[#F5EFE4]/15 text-xs sm:text-sm text-[#F5EFE4] placeholder:text-[#8E7D7F]"
                  aria-label="اسم الطالب اختياري"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-10 rounded-lg bg-[#2E2425] hover:bg-[#3C2F30] text-[#EBB347] text-xs sm:text-sm font-medium whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ارسل</span>
                </button>
              </form>
              {verdictHint && <p className="text-xs text-[#EBB347]">{verdictHint}</p>}
            </div>
          )}

          {/* MANUAL STEP 3: Verdict reaction bonus point */}
          {scandal.step === 'verdict' && isPraise && bonusTeam && (
            <div className="pt-2 border-t border-[#F5EFE4]/12 flex items-center justify-between gap-3">
              <span className="text-xs sm:text-sm text-[#CBE3D3]">
                {scandal.bonusAwarded
                  ? `انضافت نقطة تشجيع لفريق ${bonusTeam.name}!`
                  : `يستاهل نقطة تشجيع لفريق ${bonusTeam.name}؟`}
              </span>
              <button
                type="button"
                onClick={onAwardBonus}
                disabled={Boolean(scandal.bonusAwarded)}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-10 rounded-lg bg-[#3F8F5B] hover:bg-[#49A368] disabled:bg-[#223528] disabled:text-[#8CD3A3] text-[#F5EFE4] text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
              >
                {scandal.bonusAwarded ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>تمّت الإضافة</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>نقطة لـ {bonusTeam.name}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Scripted pre-quiz 4 unlimited lifelines recap */}
          {scandal.mode === 'intro_rules' && (
            <div className="pt-3 border-t border-[#F5EFE4]/10 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm">
              {LIFELINE_DEFS.map((item) => (
                <div key={item.id} className="flex items-baseline gap-2">
                  <span className="font-bold text-[#EBB347] tabular-nums">{item.number}.</span>
                  <span className="font-medium text-[#F5EFE4]">{item.title}</span>
                  <span className="text-xs text-[#9E8B8D] hidden md:inline">— غير محدودة</span>
                </div>
              ))}
            </div>
          )}

          {/* Scripted halfway scoreboard snapshot */}
          {scandal.mode === 'halfway' && (
            <div className="pt-3 border-t border-[#F5EFE4]/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <span className="inline-flex items-center gap-1.5 text-[#EBB347] font-semibold">
                <Trophy className="w-4 h-4" />
                <span>النقاط بنصّ الطريق:</span>
              </span>
              {sortedTeams.map((t) => (
                <span key={t.id} className="text-[#D7CEC0] tabular-nums">
                  {t.name} <strong className="text-[#F5EFE4] font-semibold">{t.points}</strong>
                </span>
              ))}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#F5EFE4]/10">
            {scandal.mode === 'manual' ? (
              <button
                type="button"
                onClick={onRerollCallout}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-10 rounded-lg bg-[#2B1D1E] hover:bg-[#3A2729] text-[#F5EFE4] text-xs sm:text-sm font-medium whitespace-nowrap transition-colors"
              >
                <Shuffle className="w-4 h-4 text-[#EBB347]" />
                <span>{scandal.step === 'callout' ? 'بدّل الطالب' : 'القط طالب تاني'}</span>
              </button>
            ) : (
              <span className="text-xs text-[#9E8B8D]">كل شي متوقّف مؤقتاً حتى تضغط الزرّ</span>
            )}

            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-10 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{primaryCta}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
