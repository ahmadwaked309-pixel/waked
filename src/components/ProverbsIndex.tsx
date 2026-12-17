import { Play } from 'lucide-react';
import { SHOW_SCENES } from '../data/scriptScenes.ts';
import { ProverbEmblem } from './ProverbEmblem.tsx';

interface ProverbsIndexProps {
  onSelectScene: (sceneIndex: number) => void;
  onStartQuiz: () => void;
}

export function ProverbsIndex({ onSelectScene, onStartQuiz }: ProverbsIndexProps) {
  const proverbs = SHOW_SCENES.map((scene, index) => ({ scene, index })).filter(
    ({ scene }) => scene.kind === 'proverb',
  );

  return (
    <section className="animate-stage-in space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#F5EFE4]/10 pb-6">
        <div className="space-y-2">
          <p className="text-xs text-[#EBB347]">فقرة الأمثال · 0:50 – 6:40</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5EFE4]">
            الأمثال السبعة اللي بتفضحنا بالصف
          </h1>
          <p className="text-sm text-[#C7BCAE] max-w-xl">
            اضغط على أي مثل تا ينطّ الحج والحجة دغري عليه ويحكوه مع كباية الشاي والمؤثرات الصوتية.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelectScene(0)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-10 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4 fill-current" aria-hidden="true" />
          <span>شغّل من المقدمة</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
        {proverbs.map(({ scene, index }) => (
          <button
            key={scene.id}
            type="button"
            onClick={() => onSelectScene(index)}
            className="group text-right flex items-start gap-4 py-5 border-b border-[#F5EFE4]/10 hover:border-[#D99B26]/60 transition-colors"
          >
            <div className="w-11 h-11 rounded-lg bg-[#1C1915] text-[#EBB347] group-hover:bg-[#D99B26] group-hover:text-[#141210] flex items-center justify-center shrink-0 transition-colors mt-0.5">
              <ProverbEmblem id={scene.emblem} className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-xs text-[#968B7D] tabular-nums">
                <span>المثل {scene.proverbNumber}</span>
                <span aria-hidden="true">·</span>
                <span>{scene.timeRange}</span>
                <span aria-hidden="true">·</span>
                <span>{scene.lines.length} جمل حوارية</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#F5EFE4] group-hover:text-[#EBB347] transition-colors">
                {scene.title}
              </h2>
              <p className="text-sm text-[#C7BCAE] leading-relaxed">{scene.summary}</p>
            </div>
          </button>
        ))}

        {/* 8th balanced cell leading directly to the 50-question quiz */}
        <button
          type="button"
          onClick={onStartQuiz}
          className="group text-right flex items-start gap-4 py-5 border-b border-[#F5EFE4]/10 hover:border-[#C81E2B]/70 transition-colors"
        >
          <div className="w-11 h-11 rounded-lg bg-[#2A1718] text-[#F06873] group-hover:bg-[#C81E2B] group-hover:text-[#F5EFE4] flex items-center justify-center shrink-0 transition-colors mt-0.5">
            <ProverbEmblem id="scandal" className="w-5 h-5" />
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#968B7D] tabular-nums">
              <span>الفقرة التالية</span>
              <span aria-hidden="true">·</span>
              <span>6:40 فما بعد</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5EFE4] group-hover:text-[#F06873] transition-colors">
              زرّ الفضيحة وتحدّي الـ 50 سؤال
            </h2>
            <p className="text-sm text-[#C7BCAE] leading-relaxed">
              انتقل مباشرة لشرح المساعدات الأربع وابدأ مسابقة الخمسين سؤال بالصف.
            </p>
          </div>
        </button>
      </div>
    </section>
  );
}
