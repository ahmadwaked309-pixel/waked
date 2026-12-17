import { useState } from 'react';
import { Check, Minus, Pencil, Plus, RotateCcw, Trophy } from 'lucide-react';
import { LIFELINE_DEFS } from '../data/assets.ts';
import type { LifelineCounts, TeamScore } from '../types/show.ts';

interface ScoreboardViewProps {
  teams: TeamScore[];
  lifelineCounts: LifelineCounts;
  answeredCount: number;
  onAdjustScore: (teamId: string, delta: number) => void;
  onRenameTeam: (teamId: string, name: string) => void;
  onResetScores: () => void;
}

export function ScoreboardView({
  teams,
  lifelineCounts,
  answeredCount,
  onAdjustScore,
  onRenameTeam,
  onResetScores,
}: ScoreboardViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const sorted = [...teams].sort((a, b) => b.points - a.points);
  const topScore = sorted[0]?.points ?? 0;
  const leaders = topScore > 0 ? sorted.filter((t) => t.points === topScore) : [];

  const startEdit = (team: TeamScore) => {
    setEditingId(team.id);
    setDraftName(team.name);
  };

  const commitEdit = (teamId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) onRenameTeam(teamId, trimmed);
    setEditingId(null);
  };

  return (
    <section className="animate-stage-in space-y-10 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#F5EFE4]/10 pb-6">
        <div className="space-y-2">
          <p className="text-xs text-[#EBB347] tabular-nums">
            مدرسة البشائر — سخنين · تمّ حلّ {answeredCount} من 50 سؤال
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5EFE4]">
            لوحة نقاط الصف
          </h1>
          <p className="text-sm text-[#C7BCAE]">
            {leaders.length === 0
              ? 'لسا ما تسجّلت نقاط — زيدو النقاط لكل فريق بيجاوب صح!'
              : leaders.length === 1
                ? `المتصدّر حالياً: ${leaders[0].name} برصيد ${topScore} نقطة.`
                : `تعادل بالصدارة بين ${leaders.map((l) => l.name).join(' و')} برصيد ${topScore} نقطة.`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {confirmReset ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onResetScores();
                  setConfirmReset(false);
                }}
                className="px-4 py-2 min-h-10 rounded-lg bg-[#C81E2B] hover:bg-[#E02D3B] text-[#F5EFE4] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                تأكيد التصفير
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-4 py-2 min-h-10 rounded-lg bg-[#25211B] hover:bg-[#2F2A22] text-[#C7BCAE] text-sm transition-colors whitespace-nowrap"
              >
                إلغاء
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-10 rounded-lg border border-[#F5EFE4]/15 hover:bg-[#25211B] text-[#C7BCAE] hover:text-[#F5EFE4] text-sm transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>تصفير النقاط</span>
            </button>
          )}
        </div>
      </div>

      {/* Team score rows */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {sorted.map((team, idx) => {
          const isLeader = topScore > 0 && team.points === topScore;
          const isEditing = editingId === team.id;

          return (
            <div
              key={team.id}
              className={`rounded-xl p-6 flex flex-col justify-between gap-6 transition-colors ${
                isLeader
                  ? 'bg-[#252017] ring-1 ring-[#D99B26]/55'
                  : 'bg-[#1C1915] ring-1 ring-[#F5EFE4]/10'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-[#968B7D] tabular-nums">
                    {isLeader && <Trophy className="w-3.5 h-3.5 text-[#EBB347]" aria-hidden="true" />}
                    <span>المركز {idx + 1}</span>
                    {isLeader && <span className="text-[#EBB347]">· في الصدارة</span>}
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(team.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        autoFocus
                        maxLength={32}
                        className="w-full px-3 py-1.5 rounded-lg bg-[#141210] border border-[#D99B26]/60 text-[#F5EFE4] text-lg font-semibold"
                        aria-label="اسم الفريق"
                      />
                      <button
                        type="button"
                        onClick={() => commitEdit(team.id)}
                        className="p-2 min-h-10 min-w-10 rounded-lg bg-[#D99B26] text-[#141210] flex items-center justify-center shrink-0"
                        aria-label="حفظ الاسم"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-3xl font-bold text-[#F5EFE4] truncate">
                        {team.name}
                      </h2>
                      <button
                        type="button"
                        onClick={() => startEdit(team)}
                        className="p-1.5 rounded-md text-[#968B7D] hover:text-[#F5EFE4] hover:bg-[#2F2A22] transition-colors shrink-0"
                        aria-label={`تعديل اسم ${team.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {team.sublabel && (
                    <p className="text-xs text-[#968B7D]">{team.sublabel}</p>
                  )}
                </div>

                <div className="text-left shrink-0">
                  <span className="font-display text-5xl font-bold text-[#EBB347] tabular-nums leading-none">
                    {team.points}
                  </span>
                  <span className="block text-xs text-[#968B7D] mt-1">نقطة</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-4 border-t border-[#F5EFE4]/10">
                <button
                  type="button"
                  onClick={() => onAdjustScore(team.id, -1)}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 min-h-10 rounded-lg bg-[#141210] hover:bg-[#2F2A22] text-[#C7BCAE] hover:text-[#F5EFE4] text-sm font-medium transition-colors whitespace-nowrap"
                  aria-label={`إنقاص نقطة من ${team.name}`}
                >
                  <Minus className="w-4 h-4" />
                  <span>1</span>
                </button>

                <button
                  type="button"
                  onClick={() => onAdjustScore(team.id, 1)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-10 rounded-lg bg-[#D99B26] hover:bg-[#EBB347] text-[#141210] text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>نقطة</span>
                </button>

                <button
                  type="button"
                  onClick={() => onAdjustScore(team.id, 3)}
                  className="inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-10 rounded-lg bg-[#2F2A22] hover:bg-[#3A342A] text-[#EBB347] text-sm font-semibold transition-colors whitespace-nowrap"
                  title="نقاط السؤال الذهبي"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>3 (ذهبي)</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Lifeline usage summary (informational only — all remain unlimited) */}
      <div className="pt-4 border-t border-[#F5EFE4]/10 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#F5EFE4]">
            استخدام وسائل المساعدة
          </h3>
          <span className="text-xs text-[#968B7D]">جميع المساعدات غير محدودة</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {LIFELINE_DEFS.map((def) => (
            <div key={def.id} className="space-y-1">
              <p className="text-xs text-[#968B7D]">المساعدة {def.number}</p>
              <p className="text-sm font-medium text-[#F5EFE4]">{def.title}</p>
              <p className="text-sm text-[#EBB347] tabular-nums">
                استُخدمت {lifelineCounts[def.id]} مرّة
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
