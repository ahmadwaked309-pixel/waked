import { ArrowLeft, Move, Play, Trophy } from 'lucide-react';
import type { TeamScore } from '../types/show.ts';

interface TitleHeroProps {
  teams: TeamScore[];
  answeredCount: number;
  onStartShow: () => void;
  onJumpQuiz: () => void;
  onJumpProverbs: () => void;
  onOpenScandalIntro: () => void;
  onJumpScores: () => void;
}

export function TitleHero({
  teams,
  answeredCount,
  onStartShow,
  onJumpQuiz,
  onJumpProverbs,
  onOpenScandalIntro,
  onJumpScores,
}: TitleHeroProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[105px] md:top-16 bottom-0 z-10 flex flex-col justify-between">
      {/* Subtle top-left / top-right metadata over gentle scrim so 3D Hajj & Hajjeh stay completely clear */}
      <div className="bg-gradient-to-b from-[#141210]/80 to-transparent px-4 sm:px-8 pt-4 pb-8">
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#D7CEC0]">
          <p className="text-[#EBB347] font-medium">
            مدرسة البشائر · سخنين · المكر × سخنين × عيلبون
          </p>
          <p className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#C7BCAE]">
            <Move className="w-3.5 h-3.5 text-[#EBB347]" aria-hidden="true" />
            <span>اسحب الشاشة لتحريك الكاميرا · اضغط الزرّ الأحمر ع الطاولة</span>
          </p>
        </div>
      </div>

      {/* Bottom dock HUD keeping the central 3D Diwan unobstructed */}
      <div className="bg-gradient-to-t from-[#141210] via-[#141210]/94 to-transparent px-4 sm:px-8 pt-16 pb-6 sm:pb-8">
        <div className="pointer-events-auto max-w-[1280px] mx-auto space-y-5 animate-stage-in">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#F5EFE4] leading-[1.18] text-balance">
                أمثال ستّاتنا اللي بتفضحنا بالصف!
              </h1>
              <p className="text-sm sm:text-base text-[#D7CEC0] leading-relaxed">
                عرض ثلاثي الأبعاد بصوت الحج والحجة مع كباية الشاي — سبع أمثال شعبية، زرّ الفضيحة التفاعلي، وتحدّي الخمسين سؤال مع أربع مساعدات بلا حدّ.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onStartShow}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-11 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>ابدأ العرض من الأول</span>
              </button>

              <button
                type="button"
                onClick={onJumpQuiz}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-11 rounded-lg bg-[#24201A] hover:bg-[#312B23] border border-[#F5EFE4]/15 text-[#F5EFE4] text-sm sm:text-base font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <span>
                  {answeredCount > 0 ? `كمّل التحدّي (${answeredCount}/50)` : 'تحدّي الـ 50 سؤال'}
                </span>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#F5EFE4]/12 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#C7BCAE]">
              <button
                type="button"
                onClick={onJumpProverbs}
                className="hover:text-[#EBB347] transition-colors whitespace-nowrap"
              >
                الأمثال السبعة (0:00 – 6:40)
              </button>
              <span className="text-[#968B7D]" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenScandalIntro}
                className="hover:text-[#F46B76] transition-colors whitespace-nowrap"
              >
                شرح المساعدات وزرّ الفضيحة
              </button>
              <span className="text-[#968B7D]" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onJumpQuiz}
                className="hover:text-[#EBB347] transition-colors whitespace-nowrap"
              >
                جولة 1–25 وجولة 26–50
              </button>
            </div>

            <button
              type="button"
              onClick={onJumpScores}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#C7BCAE] hover:text-[#F5EFE4] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 text-[#EBB347] font-medium whitespace-nowrap">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>النقاط:</span>
              </span>
              {teams.map((t, i) => (
                <span key={t.id} className="whitespace-nowrap tabular-nums">
                  {t.name} <strong className="text-[#F5EFE4] font-semibold">{t.points}</strong>
                  {i < teams.length - 1 ? <span className="mr-3 text-[#968B7D]">·</span> : null}
                </span>
              ))}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
