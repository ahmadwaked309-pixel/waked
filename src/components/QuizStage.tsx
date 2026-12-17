import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Grid2x2,
  Lightbulb,
  Minus,
  Pause,
  PhoneCall,
  Play,
  Plus,
  RotateCcw,
  Star,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LIFELINE_DEFS } from '../data/assets.ts';
import type {
  LifelineCounts,
  QuizQuestion,
  Speaker,
  TeamScore,
  VoiceMode,
} from '../types/show.ts';
import { CharacterPortrait } from './CharacterPortrait.tsx';

interface QuizStageProps {
  questionIndex: number;
  question: QuizQuestion;
  hintLevel: 0 | 1 | 2;
  answerRevealed: boolean;
  answeredIndices: number[];
  activeSpeaker: Speaker;
  hostCaption: string;
  isSpeaking: boolean;
  autoPace: boolean;
  voiceMode: VoiceMode;
  audioError: string | null;
  teams: TeamScore[];
  lifelineCounts: LifelineCounts;
  onPrevQuestion: () => void;
  onNextQuestion: () => void;
  onJumpQuestion: (idx: number) => void;
  onReadQuestion: () => void;
  onRevealAnswer: () => void;
  onReadExplanation: () => void;
  onToggleAutoPace: () => void;
  onToggleVoiceMode: () => void;
  onUseDeviceVoice: () => void;
  onUseGeminiVoice: () => void;
  onUseCall: () => void;
  onUseStudent: () => void;
  onUseHint: () => void;
  onUseOtherClass: () => void;
  onTriggerScandal: () => void;
  onAdjustScore: (teamId: string, delta: number) => void;
}

const VOICE_LABELS: Record<VoiceMode, string> = {
  gemini: 'صوت Gemini',
  device: 'صوت فوري (الجهاز)',
  muted: 'صامت',
};

export function QuizStage({
  questionIndex,
  question,
  hintLevel,
  answerRevealed,
  answeredIndices,
  activeSpeaker,
  hostCaption,
  isSpeaking,
  autoPace,
  voiceMode,
  audioError,
  teams,
  lifelineCounts,
  onPrevQuestion,
  onNextQuestion,
  onJumpQuestion,
  onReadQuestion,
  onRevealAnswer,
  onReadExplanation,
  onToggleAutoPace,
  onToggleVoiceMode,
  onUseDeviceVoice,
  onUseGeminiVoice,
  onUseCall,
  onUseStudent,
  onUseHint,
  onUseOtherClass,
  onTriggerScandal,
  onAdjustScore,
}: QuizStageProps) {
  const [mapOpen, setMapOpen] = useState(false);

  const isRoundTwo = questionIndex >= 25;
  const isGolden = Boolean(question.isGolden);
  const pointReward = isGolden ? 3 : 1;
  const answeredSet = new Set(answeredIndices);

  const nextButtonLabel =
    questionIndex === 24
      ? 'لاستراحة نصّ الطريق'
      : questionIndex === 49
        ? 'للخاتمة والنتائج'
        : 'السؤال التالي';

  const lifelineHandlers = {
    call: onUseCall,
    student: onUseStudent,
    hint: onUseHint,
    otherClass: onUseOtherClass,
  };

  const lifelineIcons = {
    call: PhoneCall,
    student: Users,
    hint: Lightbulb,
    otherClass: UserPlus,
  };

  return (
    <div className="animate-stage-in pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Primary Question Stage */}
        <section className="lg:col-span-8 space-y-6">
          <div
            className={`rounded-xl p-6 sm:p-8 lg:p-10 space-y-8 ${
              isGolden
                ? 'bg-[#231D12] ring-1 ring-[#D99B26]/70'
                : 'bg-[#1C1915] ring-1 ring-[#F5EFE4]/12'
            }`}
          >
            {/* Unboxed question metadata row */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#C7BCAE]">
              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <span className="text-[#EBB347] font-semibold">
                  {isGolden
                    ? 'السؤال الذهبي · 3 نقاط'
                    : isRoundTwo
                      ? 'الجولة الثانية (26–50)'
                      : 'الجولة الأولى (1–25)'}
                </span>
                <span aria-hidden="true">·</span>
                <span>سؤال {questionIndex + 1} من 50</span>
                <span aria-hidden="true">·</span>
                <span>{question.kind === 'complete' ? 'أكمل المثل' : 'شو المعنى؟'}</span>
              </div>

              <button
                type="button"
                onClick={() => setMapOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#C7BCAE] hover:text-[#EBB347] transition-colors whitespace-nowrap"
              >
                <Grid2x2 className="w-4 h-4" aria-hidden="true" />
                <span>خريطة الأسئلة ({answeredIndices.length}/50)</span>
              </button>
            </div>

            {/* Linear progress bar */}
            <div className="w-full h-1 bg-[#F5EFE4]/10 rounded-full overflow-hidden" aria-hidden="true">
              <div
                className="h-full bg-[#D99B26] transition-transform duration-300 origin-right"
                style={{ transform: `scaleX(${(questionIndex + 1) / 50})` }}
              />
            </div>

            {/* Huge classroom-legible question prompt */}
            <div className="space-y-4">
              {isGolden && (
                <div className="inline-flex items-center gap-2 text-sm text-[#EBB347] font-semibold">
                  <Star className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>السؤال الأخير رقم 50 الذهبي</span>
                </div>
              )}

              <h1
                key={question.id}
                className="animate-stage-in font-display text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#F5EFE4] leading-[1.35] text-balance"
              >
                {question.prompt}
              </h1>
            </div>

            {/* Compact live Hajj & Hajjeh hosts bar (with tea cups + live speech line) */}
            <div className="pt-5 border-t border-[#F5EFE4]/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-5 sm:gap-7">
                  <CharacterPortrait
                    speaker="hajj"
                    compact
                    isActive={activeSpeaker === 'hajj'}
                    isSpeaking={isSpeaking && activeSpeaker === 'hajj'}
                  />
                  <CharacterPortrait
                    speaker="hajjeh"
                    compact
                    isActive={activeSpeaker === 'hajjeh'}
                    isSpeaking={isSpeaking && activeSpeaker === 'hajjeh'}
                  />
                </div>
              </div>

              {hostCaption && (
                <p className="text-sm sm:text-base text-[#D7CEC0] bg-[#141210] rounded-lg px-4 py-3 leading-relaxed">
                  <span className="font-semibold text-[#EBB347] ml-2">
                    {activeSpeaker === 'hajj' ? 'الحج:' : 'الحجة:'}
                  </span>
                  {hostCaption}
                </p>
              )}

              {audioError && voiceMode !== 'muted' && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#F2B8BD]">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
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
                    onClick={onReadQuestion}
                    className="underline text-[#F5EFE4] whitespace-nowrap"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              )}
            </div>

            {/* Progressive Hint reveal (1 = meaning clue, 2 = deeper clue) */}
            {hintLevel > 0 && (
              <div className="animate-stage-in rounded-lg bg-[#262016] px-5 py-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#EBB347] font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4" aria-hidden="true" />
                    <span>{hintLevel === 1 ? 'تلميح للمعنى' : 'تلميحان للمعنى'}</span>
                  </span>
                  {hintLevel === 1 && (
                    <button
                      type="button"
                      onClick={onUseHint}
                      className="underline text-[#F5EFE4] hover:text-[#EBB347]"
                    >
                      بدي تلميح أقرب
                    </button>
                  )}
                </div>
                <p className="text-sm sm:text-base text-[#F5EFE4] leading-relaxed">
                  {question.hint1}
                </p>
                {hintLevel >= 2 && (
                  <p className="text-sm sm:text-base text-[#EBB347] leading-relaxed pt-1 border-t border-[#F5EFE4]/10">
                    {question.hint2}
                  </p>
                )}
              </div>
            )}

            {/* Revealed Answer & Hajj/Hajjeh Explanation */}
            {answerRevealed && (
              <div className="animate-stage-in rounded-lg bg-[#16221A] px-5 py-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#6EC28B]">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>الإجابة الصحيحة</span>
                  </div>
                  <button
                    type="button"
                    onClick={onReadExplanation}
                    className="inline-flex items-center gap-1.5 text-xs text-[#C7BCAE] hover:text-[#F5EFE4] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>أعد الشرح بصوتهم</span>
                  </button>
                </div>

                <p className="font-display text-2xl sm:text-3xl font-bold text-[#F5EFE4] leading-snug">
                  {question.answer}
                </p>

                <div className="space-y-2 pt-2 border-t border-[#F5EFE4]/10 text-sm sm:text-base text-[#D8E2DB]">
                  {question.explanationLines.map((ex, i) => (
                    <p key={i} className="leading-relaxed">
                      <span className="font-semibold text-[#EBB347] ml-2">
                        {ex.speaker === 'hajj' ? 'الحج:' : 'الحجة:'}
                      </span>
                      {ex.text}
                    </p>
                  ))}
                </div>

                {/* Quick point award buttons */}
                <div className="pt-3 border-t border-[#F5EFE4]/10 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#A7B9AD] ml-1 whitespace-nowrap">
                    اعطِ +{pointReward} {pointReward === 3 ? 'نقاط' : 'نقطة'} لـ:
                  </span>
                  {teams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onAdjustScore(t.id, pointReward)}
                      className="px-3 py-1.5 min-h-9 rounded-md bg-[#223528] hover:bg-[#3F8F5B] text-[#F5EFE4] text-xs font-semibold transition-colors whitespace-nowrap tabular-nums"
                    >
                      {t.name} +{pointReward}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Primary navigation & reveal actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onPrevQuestion}
                  className="inline-flex items-center gap-1 px-4 py-2.5 min-h-11 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4] text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <ChevronRight className="w-4 h-4" />
                  <span>{questionIndex === 0 ? 'رجوع للأمثال' : 'السابق'}</span>
                </button>

                <button
                  type="button"
                  onClick={onReadQuestion}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-11 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#EBB347] text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>اقرأ السؤال</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!answerRevealed && (
                  <button
                    type="button"
                    onClick={onRevealAnswer}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-11 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <Eye className="w-4 h-4" />
                    <span>اكشف الإجابة والشرح</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onNextQuestion}
                  className={`inline-flex items-center gap-1.5 px-5 py-2.5 min-h-11 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    answerRevealed
                      ? 'bg-[#D99B26] hover:bg-[#EBB347] text-[#141210]'
                      : 'bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4]'
                  }`}
                >
                  <span>{nextButtonLabel}</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Secondary playback bar for the quiz (auto-read pacing & voice mode) */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleAutoPace}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-10 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  autoPace
                    ? 'bg-[#2A2316] text-[#EBB347] ring-1 ring-[#D99B26]/45'
                    : 'bg-[#1C1915] text-[#C7BCAE] hover:text-[#F5EFE4]'
                }`}
              >
                {autoPace ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{autoPace ? 'قراءة متتابعة: شغّالة' : 'قراءة متتابعة (زي الفيديو)'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleVoiceMode}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-10 rounded-lg bg-[#1C1915] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
              >
                {voiceMode === 'muted' ? (
                  <VolumeX className="w-4 h-4 text-[#968B7D]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#EBB347]" />
                )}
                <span>{VOICE_LABELS[voiceMode]}</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#968B7D]">
              <button
                type="button"
                onClick={() => onJumpQuestion(0)}
                className={`hover:text-[#F5EFE4] transition-colors whitespace-nowrap ${
                  !isRoundTwo ? 'text-[#EBB347] font-medium' : ''
                }`}
              >
                الجولة 1 (1–25)
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onJumpQuestion(25)}
                className={`hover:text-[#F5EFE4] transition-colors whitespace-nowrap ${
                  isRoundTwo ? 'text-[#EBB347] font-medium' : ''
                }`}
              >
                الجولة 2 (26–50)
              </button>
            </div>
          </div>
        </section>

        {/* Side Console: 4 Unlimited Lifelines + Big Scandal Buzzer + Compact Scoreboard */}
        <aside className="lg:col-span-4 space-y-8">
          {/* 4 Unlimited Lifelines */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-[#F5EFE4]">وسائل المساعدة</h2>
              <span className="text-xs text-[#EBB347]">استعملها قدّ ما بدك</span>
            </div>

            <div className="flex flex-col gap-2">
              {LIFELINE_DEFS.map((def) => {
                const Icon = lifelineIcons[def.id];
                const count = lifelineCounts[def.id];

                return (
                  <button
                    key={def.id}
                    type="button"
                    onClick={lifelineHandlers[def.id]}
                    className="group w-full text-right flex items-center gap-3.5 px-4 py-3.5 min-h-14 rounded-xl bg-[#1C1915] hover:bg-[#25211B] ring-1 ring-[#F5EFE4]/10 hover:ring-[#D99B26]/55 transition-all"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#25211B] group-hover:bg-[#D99B26] text-[#EBB347] group-hover:text-[#141210] flex items-center justify-center shrink-0 transition-colors">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#F5EFE4] truncate">{def.title}</p>
                      <p className="text-xs text-[#968B7D] truncate">{def.description}</p>
                    </div>
                    <span className="text-xs text-[#968B7D] tabular-nums shrink-0 whitespace-nowrap">
                      {count > 0 ? `×${count}` : '∞'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-[#F5EFE4]/10" aria-hidden="true" />

          {/* Tactile Physical Crimson Scandal Buzzer */}
          <div className="space-y-3 text-center">
            <button
              type="button"
              onClick={onTriggerScandal}
              className="buzzer-surface w-full py-5 px-6 rounded-2xl text-[#F5EFE4] flex flex-col items-center justify-center gap-1"
            >
              <span className="font-display text-3xl font-bold leading-none">زرّ الفضيحة</span>
              <span className="text-xs text-[#FCE4E6]/90">وقّف كل شي! خدو نفس وفكّرو</span>
            </button>
          </div>

          <div className="h-px bg-[#F5EFE4]/10" aria-hidden="true" />

          {/* Compact Scoreboard */}
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-[#F5EFE4]">نقاط الصف</h2>
            <div className="divide-y divide-[#F5EFE4]/8">
              {teams.map((team) => (
                <div
                  key={team.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <span className="text-sm font-medium text-[#F5EFE4] truncate">{team.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAdjustScore(team.id, -1)}
                      className="w-8 h-8 rounded-md bg-[#1C1915] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] flex items-center justify-center transition-colors"
                      aria-label={`إنقاص نقطة من ${team.name}`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center font-display text-xl font-bold text-[#EBB347] tabular-nums">
                      {team.points}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAdjustScore(team.id, pointReward)}
                      className="w-8 h-8 rounded-md bg-[#25211B] hover:bg-[#D99B26] text-[#F5EFE4] hover:text-[#141210] flex items-center justify-center transition-colors"
                      aria-label={`إضافة ${pointReward} إلى ${team.name}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* 1–50 Question Map Modal */}
      {mapOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D0B09]/88"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qmap-title"
        >
          <div className="animate-stage-in w-full max-w-2xl rounded-xl bg-[#1C1915] ring-1 ring-[#F5EFE4]/15 p-6 space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 id="qmap-title" className="font-display text-2xl font-bold text-[#F5EFE4]">
                  خريطة الأسئلة (1 – 50)
                </h2>
                <p className="text-xs text-[#968B7D] tabular-nums">
                  تمّ كشف {answeredIndices.length} من 50 · اضغط على أي رقم للانتقال المباشر
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMapOpen(false)}
                className="p-2 min-h-10 min-w-10 rounded-lg text-[#968B7D] hover:text-[#F5EFE4] hover:bg-[#2F2A22] flex items-center justify-center"
                aria-label="إغلاق خريطة الأسئلة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
              {Array.from({ length: 50 }, (_, idx) => {
                const current = idx === questionIndex;
                const done = answeredSet.has(idx);
                const golden = idx === 49;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onJumpQuestion(idx);
                      setMapOpen(false);
                    }}
                    className={`min-h-10 rounded-lg text-sm font-semibold tabular-nums flex items-center justify-center gap-0.5 transition-colors ${
                      current
                        ? 'bg-[#D99B26] text-[#141210]'
                        : golden
                          ? 'bg-[#2B2212] text-[#EBB347] ring-1 ring-[#D99B26]/65 hover:bg-[#3A2E17]'
                          : done
                            ? 'bg-[#1D2D22] text-[#8CD3A3] hover:bg-[#273E2E]'
                            : 'bg-[#25211B] text-[#C7BCAE] hover:bg-[#2F2A22] hover:text-[#F5EFE4]'
                    }`}
                    aria-label={`سؤال ${idx + 1}${golden ? ' الذهبي' : ''}${done ? ' تم كشفه' : ''}`}
                  >
                    <span>{idx + 1}</span>
                    {done && !current && <span aria-hidden="true">✓</span>}
                    {golden && !done && !current && <span aria-hidden="true">★</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
