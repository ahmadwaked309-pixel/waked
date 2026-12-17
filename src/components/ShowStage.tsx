import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  List,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SHOW_SCENES } from '../data/scriptScenes.ts';
import type { ShowScene, TeamScore, VoiceMode } from '../types/show.ts';
import type { CameraPreset } from './DiwanStage3D.tsx';
import { ProverbEmblem } from './ProverbEmblem.tsx';

interface ShowStageProps {
  sceneIndex: number;
  lineIndex: number;
  isPlaying: boolean;
  isSpeaking: boolean;
  autoAdvance: boolean;
  voiceMode: VoiceMode;
  audioError: string | null;
  cameraPreset: CameraPreset;
  teams: TeamScore[];
  onTogglePlay: () => void;
  onToggleAutoAdvance: () => void;
  onToggleVoiceMode: () => void;
  onUseDeviceVoice: () => void;
  onUseGeminiVoice: () => void;
  onChangeCameraPreset: (preset: CameraPreset) => void;
  onPrevLine: () => void;
  onNextLine: () => void;
  onReplayLine: () => void;
  onSelectScene: (idx: number) => void;
  onSelectLine: (idx: number) => void;
  onTriggerScandalIntro: () => void;
  onTriggerScandalHalfway: () => void;
  onTriggerManualScandal: () => void;
  onJumpQuizRound: (startIndex: number) => void;
  onRestartAll: () => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'auto', label: 'تلقائي' },
  { id: 'wide', label: 'واسع' },
  { id: 'hajj', label: 'الحج' },
  { id: 'hajjeh', label: 'الحجة' },
];

export function ShowStage({
  sceneIndex,
  lineIndex,
  isPlaying,
  isSpeaking,
  autoAdvance,
  voiceMode,
  audioError,
  cameraPreset,
  teams,
  onTogglePlay,
  onToggleAutoAdvance,
  onToggleVoiceMode,
  onUseDeviceVoice,
  onUseGeminiVoice,
  onChangeCameraPreset,
  onPrevLine,
  onNextLine,
  onReplayLine,
  onSelectScene,
  onSelectLine,
  onTriggerScandalIntro,
  onTriggerScandalHalfway,
  onTriggerManualScandal,
  onJumpQuizRound,
  onRestartAll,
}: ShowStageProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [sfxBanner, setSfxBanner] = useState<string | null>(null);

  const scene: ShowScene = SHOW_SCENES[sceneIndex] ?? SHOW_SCENES[0];
  const line = scene.lines[lineIndex] ?? scene.lines[0];
  const isFinale = scene.kind === 'finale';
  const sortedTeams = [...teams].sort((a, b) => b.points - a.points);
  const topScore = sortedTeams[0]?.points ?? 0;

  useEffect(() => {
    if (!line?.sfxLabel) {
      setSfxBanner(null);
      return;
    }
    setSfxBanner(line.sfxLabel);
    const id = window.setTimeout(() => setSfxBanner(null), 2600);
    return () => window.clearTimeout(id);
  }, [line?.id, line?.sfxLabel]);

  // Keyboard shortcut H toggles the collapsible bottom dock (zen cinema view)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handlePrevScene = () => {
    if (isFinale) {
      onJumpQuizRound(49);
      return;
    }
    if (sceneIndex > 0) onSelectScene(sceneIndex - 1);
  };

  const handleNextScene = () => {
    if (scene.id === 'proverb-7') {
      onTriggerScandalIntro();
      return;
    }
    if (sceneIndex < SHOW_SCENES.length - 1) {
      onSelectScene(sceneIndex + 1);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[105px] md:top-16 bottom-0 z-10 flex flex-col justify-between">
      {/* Minimal unobstructed top caption strip */}
      <div className="bg-gradient-to-b from-[#141210]/90 via-[#141210]/45 to-transparent px-4 sm:px-8 pt-3 sm:pt-4 pb-8">
        <div className="max-w-[1160px] mx-auto flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#C7BCAE]">
            <div className="flex items-center gap-2 tabular-nums">
              <span className="text-[#EBB347] font-semibold">{scene.indexLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{scene.timeRange}</span>
              <span aria-hidden="true">·</span>
              <span>
                {lineIndex + 1} / {scene.lines.length}
              </span>
            </div>

            {sfxBanner ? (
              <span className="text-xs sm:text-sm font-semibold text-[#EBB347] animate-stage-in">
                ♪ {sfxBanner}
              </span>
            ) : (
              <span className="hidden sm:inline text-xs text-[#B5A99A]">
                اسحب لتحريك الكاميرا · اضغط الزرّ الأحمر ع الطاولة
              </span>
            )}
          </div>

          <div className="flex items-center justify-center gap-2.5 text-center">
            <ProverbEmblem id={scene.emblem} className="w-5 h-5 sm:w-6 sm:h-6 text-[#EBB347] shrink-0" />
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#F5EFE4] text-balance leading-snug">
              {scene.screenCaption}
            </h1>
          </div>
        </div>
      </div>

      {/* Unified Collapsible Bottom Cinema Dock (solid surface, zero backdrop-blur over WebGL) */}
      <div className="px-3 sm:px-6 pb-3 sm:pb-5 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1 rounded-t-lg bg-[#181411] border border-b-0 border-[#F5EFE4]/14 text-xs text-[#C7BCAE] hover:text-[#F5EFE4] transition-colors whitespace-nowrap"
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>إظهار التحكم والحوار</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>إخفاء اللوحة</span>
            </>
          )}
        </button>

        {!dockCollapsed ? (
          <div className="pointer-events-auto w-full max-w-[1040px] rounded-xl bg-[#181411]/95 ring-1 ring-[#F5EFE4]/14 shadow-[0_20px_60px_rgba(0,0,0,0.72)] p-4 sm:p-5 space-y-3.5 max-h-[50vh] overflow-y-auto">
            {/* Active subtitle line */}
            <div className="text-center space-y-1">
              <div className="flex items-center justify-center gap-2 text-xs sm:text-sm">
                <span className="font-semibold text-[#EBB347]">
                  {line?.speaker === 'hajj' ? 'الحج' : 'الحجة'}
                </span>
                {isSpeaking && (
                  <span className="inline-flex items-end gap-0.5 h-3" aria-label="يتحدث الآن">
                    <span className="w-0.5 h-full bg-[#EBB347] animate-eq-1" />
                    <span className="w-0.5 h-full bg-[#EBB347] animate-eq-2" />
                    <span className="w-0.5 h-full bg-[#EBB347] animate-eq-3" />
                  </span>
                )}
              </div>

              <p
                key={line?.id}
                className="animate-stage-in text-base sm:text-xl lg:text-2xl text-[#F5EFE4] font-medium leading-relaxed text-balance"
              >
                {line?.text}
              </p>

              {line?.direction && (
                <p className="text-xs text-[#A59A8B] hidden sm:block">{line.direction}</p>
              )}

              {audioError && voiceMode !== 'muted' && (
                <div className="pt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#F2B8BD]">
                  <span className="inline-flex items-center gap-1">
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
            </div>

            {/* Finale compact winner strip */}
            {isFinale && (
              <div className="pt-3 border-t border-[#F5EFE4]/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                  <span className="inline-flex items-center gap-1.5 text-[#EBB347] font-semibold">
                    <Trophy className="w-4 h-4" />
                    <span>
                      {topScore === 0
                        ? 'النتائج النهائية:'
                        : `المتصدّر: ${sortedTeams
                            .filter((t) => t.points === topScore)
                            .map((t) => t.name)
                            .join(' و')}`}
                    </span>
                  </span>
                  {sortedTeams.map((t) => (
                    <span key={t.id} className="text-xs sm:text-sm text-[#D7CEC0] tabular-nums">
                      {t.name} <strong className="text-[#F5EFE4]">{t.points}</strong>
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onRestartAll}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-9 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-xs font-semibold whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>أعد من الأول</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpQuizRound(0)}
                    className="px-3.5 py-2 min-h-9 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4] text-xs font-medium whitespace-nowrap"
                  >
                    رجوع للأسئلة
                  </button>
                </div>
              </div>
            )}

            {/* Transport & camera row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#F5EFE4]/10">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-10 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>إيقاف</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>تشغيل</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handlePrevScene}
                  disabled={sceneIndex === 0}
                  className="p-2 min-h-10 min-w-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] disabled:opacity-35 flex items-center justify-center"
                  aria-label="المشهد السابق"
                  title="المشهد السابق"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onPrevLine}
                  disabled={sceneIndex === 0 && lineIndex === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-2 min-h-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4] text-xs disabled:opacity-35 whitespace-nowrap"
                  aria-label="الجملة السابقة"
                >
                  <ChevronRight className="w-4 h-4" />
                  <span className="hidden sm:inline">السابق</span>
                </button>

                <button
                  type="button"
                  onClick={onNextLine}
                  disabled={isFinale && lineIndex >= scene.lines.length - 1}
                  className="inline-flex items-center gap-1 px-2.5 py-2 min-h-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#F5EFE4] text-xs disabled:opacity-35 whitespace-nowrap"
                  aria-label="الجملة التالية"
                >
                  <span className="hidden sm:inline">
                    {scene.id === 'proverb-7' && lineIndex >= scene.lines.length - 1
                      ? 'لزرّ الفضيحة'
                      : 'التالي'}
                  </span>
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleNextScene}
                  disabled={isFinale}
                  className="p-2 min-h-10 min-w-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] disabled:opacity-35 flex items-center justify-center"
                  aria-label="المشهد التالي"
                  title="المشهد التالي"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onReplayLine}
                  className="p-2 min-h-10 min-w-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] flex items-center justify-center"
                  aria-label="إعادة الجملة"
                  title="إعادة الجملة"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Camera angle segmented selector */}
                <div className="hidden md:flex items-center gap-0.5 p-0.5 rounded-lg bg-[#120F0D] border border-[#F5EFE4]/10">
                  <Camera className="w-3.5 h-3.5 text-[#968B7D] mx-1.5 shrink-0" aria-hidden="true" />
                  {CAMERA_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeCameraPreset(opt.id)}
                      className={`px-2 py-1 min-h-8 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                        cameraPreset === opt.id
                          ? 'bg-[#2E271E] text-[#EBB347]'
                          : 'text-[#968B7D] hover:text-[#F5EFE4]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onToggleAutoAdvance}
                  className={`px-2.5 py-2 min-h-10 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    autoAdvance
                      ? 'bg-[#2A2316] text-[#EBB347]'
                      : 'bg-[#25211B] text-[#C7BCAE] hover:text-[#F5EFE4]'
                  }`}
                >
                  {autoAdvance ? 'تلقائي: مفعّل' : 'تلقائي: لا'}
                </button>

                <button
                  type="button"
                  onClick={onToggleVoiceMode}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 min-h-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-xs font-medium text-[#C7BCAE] hover:text-[#F5EFE4] whitespace-nowrap"
                >
                  {voiceMode === 'muted' ? (
                    <VolumeX className="w-4 h-4 text-[#968B7D]" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#EBB347]" />
                  )}
                  <span>
                    {voiceMode === 'muted'
                      ? 'صامت'
                      : voiceMode === 'device'
                        ? 'صوت فوري (الجهاز)'
                        : 'صوت Gemini'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setScriptOpen(true)}
                  className="p-2 min-h-10 min-w-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] flex items-center justify-center"
                  aria-label="عرض نص الحوار"
                  title="عرض نص الحوار"
                >
                  <List className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onTriggerManualScandal}
                  className="px-3.5 py-2 min-h-10 rounded-lg bg-[#C81E2B] hover:bg-[#E02D3B] text-[#F5EFE4] text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  زرّ الفضيحة
                </button>
              </div>
            </div>

            {/* Compact chapter timeline rail */}
            <nav aria-label="خط سير العرض" className="overflow-x-auto">
              <div className="flex items-center gap-1 min-w-max pt-1.5 border-t border-[#F5EFE4]/8">
                {SHOW_SCENES.slice(0, 8).map((s, idx) => {
                  const active = idx === sceneIndex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectScene(idx)}
                      className={`px-2.5 py-1 min-h-8 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#D99B26] text-[#141210] font-semibold'
                          : idx < sceneIndex
                            ? 'text-[#F5EFE4] hover:bg-[#25211B]'
                            : 'text-[#968B7D] hover:text-[#F5EFE4] hover:bg-[#25211B]'
                      }`}
                    >
                      {s.kind === 'proverb' ? `مثل ${s.shortLabel}` : s.shortLabel}
                    </button>
                  );
                })}
                <span className="text-[#968B7D]/50 px-1" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onTriggerScandalIntro}
                  className="px-2.5 py-1 min-h-8 rounded-md text-xs font-medium text-[#F46B76] hover:bg-[#2A1718] whitespace-nowrap shrink-0"
                >
                  زرّ الفضيحة
                </button>
                <button
                  type="button"
                  onClick={() => onJumpQuizRound(0)}
                  className="px-2.5 py-1 min-h-8 rounded-md text-xs font-medium text-[#968B7D] hover:text-[#F5EFE4] hover:bg-[#25211B] whitespace-nowrap shrink-0 tabular-nums"
                >
                  أسئلة 1–25
                </button>
                <button
                  type="button"
                  onClick={onTriggerScandalHalfway}
                  className="px-2.5 py-1 min-h-8 rounded-md text-xs font-medium text-[#F46B76] hover:bg-[#2A1718] whitespace-nowrap shrink-0"
                >
                  استراحة النص
                </button>
                <button
                  type="button"
                  onClick={() => onJumpQuizRound(25)}
                  className="px-2.5 py-1 min-h-8 rounded-md text-xs font-medium text-[#968B7D] hover:text-[#F5EFE4] hover:bg-[#25211B] whitespace-nowrap shrink-0 tabular-nums"
                >
                  أسئلة 26–50
                </button>
                <button
                  type="button"
                  onClick={() => onSelectScene(SHOW_SCENES.length - 1)}
                  className={`px-2.5 py-1 min-h-8 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isFinale
                      ? 'bg-[#D99B26] text-[#141210] font-semibold'
                      : 'text-[#968B7D] hover:text-[#F5EFE4] hover:bg-[#25211B]'
                  }`}
                >
                  الخاتمة
                </button>
              </div>
            </nav>
          </div>
        ) : (
          /* Minimal subtle caption line when dock is collapsed */
          <div className="pointer-events-auto max-w-2xl rounded-xl bg-[#181411]/92 ring-1 ring-[#F5EFE4]/12 px-4 py-2 text-center text-sm text-[#F5EFE4]">
            <span className="font-semibold text-[#EBB347] ml-2">
              {line?.speaker === 'hajj' ? 'الحج:' : 'الحجة:'}
            </span>
            <span>{line?.text}</span>
          </div>
        )}
      </div>

      {/* Transcript modal drawer (solid overlay, zero backdrop-blur) */}
      {scriptOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-[#0D0B09]/85"
          role="dialog"
          aria-modal="true"
          aria-labelledby="script-drawer-title"
        >
          <div className="animate-stage-in w-full max-w-2xl rounded-xl bg-[#1C1915] ring-1 ring-[#F5EFE4]/15 p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#EBB347]">{scene.indexLabel}</p>
                <h2 id="script-drawer-title" className="font-display text-2xl font-bold text-[#F5EFE4]">
                  {scene.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setScriptOpen(false)}
                className="p-2 min-h-10 min-w-10 rounded-lg text-[#968B7D] hover:text-[#F5EFE4] hover:bg-[#2F2A22] flex items-center justify-center"
                aria-label="إغلاق نص الحوار"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-[#F5EFE4]/8">
              {scene.lines.map((item, idx) => {
                const active = idx === lineIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectLine(idx);
                      setScriptOpen(false);
                    }}
                    className={`w-full text-right py-3 px-3 flex items-baseline gap-4 rounded-md transition-colors ${
                      active ? 'bg-[#262016]' : 'hover:bg-[#25211B]'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold w-12 shrink-0 ${
                        active ? 'text-[#EBB347]' : 'text-[#968B7D]'
                      }`}
                    >
                      {item.speaker === 'hajj' ? 'الحج' : 'الحجة'}
                    </span>
                    <span
                      className={`text-sm sm:text-base leading-relaxed flex-1 ${
                        active ? 'text-[#F5EFE4] font-medium' : 'text-[#C7BCAE]'
                      }`}
                    >
                      {item.text}
                    </span>
                    <span className="text-xs text-[#968B7D] tabular-nums shrink-0">{idx + 1}</span>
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
