import { useState } from 'react';
import { ASSETS } from '../data/assets.ts';
import type { Emotion, Speaker } from '../types/show.ts';

interface CharacterPortraitProps {
  speaker: Speaker;
  isActive: boolean;
  isSpeaking: boolean;
  emotion?: Emotion;
  compact?: boolean;
}

const EMOTION_LABELS: Partial<Record<Emotion, string>> = {
  laugh: 'بيضحك',
  shock: 'مصدوم',
  stubborn: 'عنيد',
  confused: 'تايه',
  scandal: 'لحظة الفضيحة',
  dramatic: 'حماس',
};

const EMOTION_LABELS_F: Partial<Record<Emotion, string>> = {
  laugh: 'بتضحك',
  shock: 'مصدومة',
  stubborn: 'عنيدة',
  confused: 'تايهة',
  scandal: 'لحظة الفضيحة',
  dramatic: 'حماس',
};

function getEmotionMotion(isActive: boolean, emotion?: Emotion): string {
  if (!isActive) return 'scale-[0.96] opacity-75 saturate-[0.82]';
  switch (emotion) {
    case 'shock':
    case 'scandal':
      return 'scale-[1.06] opacity-100 -translate-y-1';
    case 'laugh':
      return 'scale-[1.04] opacity-100 -translate-y-0.5';
    case 'dramatic':
      return 'scale-[1.05] opacity-100';
    case 'stubborn':
      return 'scale-[1.03] opacity-100';
    default:
      return 'scale-[1.02] opacity-100';
  }
}

export function CharacterPortrait({
  speaker,
  isActive,
  isSpeaking,
  emotion = 'warm',
  compact = false,
}: CharacterPortraitProps) {
  const [imgError, setImgError] = useState(false);
  const isHajj = speaker === 'hajj';
  const label = isHajj ? 'الحج' : 'الحجة';
  const src = isHajj ? ASSETS.hajjPortrait : ASSETS.hajjehPortrait;
  const alt = isHajj
    ? 'الحج يرتدي الكوفية ويمسك كباية شاي ساخنة بالميرمية وهو يتحدث'
    : 'الحجة ترتدي الشاش والثوب المطرز وتمسك كباية شاي ساخنة بالنعنع وهي تتحدث';
  const moodLabel = isActive
    ? isHajj
      ? EMOTION_LABELS[emotion]
      : EMOTION_LABELS_F[emotion]
    : undefined;

  if (compact) {
    return (
      <div
        className={`flex items-center gap-3 transition-all duration-200 ${
          isActive ? 'opacity-100' : 'opacity-65'
        }`}
      >
        <div
          className={`relative w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden shrink-0 transition-transform duration-200 ${
            isActive
              ? 'ring-2 ring-[#EBB347] scale-[1.04]'
              : 'ring-1 ring-[#F5EFE4]/15'
          } ${isSpeaking ? 'animate-talk-bob' : ''}`}
        >
          {!imgError ? (
            <img
              src={src}
              alt={alt}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className={`w-full h-full object-cover object-top ${
                isHajj ? 'scale-[1.18]' : 'scale-[1.06]'
              }`}
            />
          ) : (
            <div className="w-full h-full bg-[#25211B] flex items-center justify-center font-display text-lg text-[#EBB347]">
              {label}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`text-sm font-semibold whitespace-nowrap ${
                isActive ? 'text-[#EBB347]' : 'text-[#C7BCAE]'
              }`}
            >
              {label}
            </span>
            {isSpeaking && (
              <span className="inline-flex items-end gap-0.5 h-3" aria-label="يتحدث الآن">
                <span className="w-0.5 h-full bg-[#EBB347] animate-eq-1" />
                <span className="w-0.5 h-full bg-[#EBB347] animate-eq-2" />
                <span className="w-0.5 h-full bg-[#EBB347] animate-eq-3" />
              </span>
            )}
          </div>
          <p className="text-xs text-[#968B7D] whitespace-nowrap">
            {isSpeaking ? 'يتكلّم الآن' : isActive ? 'جاهز' : 'يستمع'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center transition-all duration-300 ease-out ${getEmotionMotion(
        isActive,
        emotion,
      )}`}
    >
      <div
        className={`relative w-[170px] sm:w-[220px] md:w-[250px] lg:w-[272px] aspect-[3/4] rounded-xl overflow-hidden bg-[#1A1713] transition-shadow duration-300 ${
          isActive
            ? 'ring-1 ring-[#EBB347]/70 shadow-[0_18px_48px_rgba(0,0,0,0.65)]'
            : 'ring-1 ring-[#F5EFE4]/10 shadow-[0_10px_28px_rgba(0,0,0,0.45)]'
        } ${isSpeaking ? 'animate-talk-bob' : ''}`}
      >
        {!imgError ? (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover object-top transition-transform duration-300 ${
              // Extra scale on Hajj portrait crops the narrow paper frame edge completely
              isHajj ? 'scale-[1.13]' : 'scale-[1.03]'
            }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#25211B] to-[#141210] p-6 text-center">
            <span className="font-display text-3xl text-[#EBB347]">{label}</span>
            <span className="text-xs text-[#968B7D] mt-2">مع كباية الشاي</span>
          </div>
        )}

        {/* Subtle warm bottom vignette for seamless nameplate contrast */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#141210]/90 via-[#141210]/40 to-transparent"
          aria-hidden="true"
        />

        {/* Delicate rising steam wisps above the tea cup area */}
        <div
          className={`pointer-events-none absolute ${
            isHajj ? 'bottom-[34%] left-[52%]' : 'bottom-[31%] left-[55%]'
          }`}
          aria-hidden="true"
        >
          <span className="block w-3 h-7 rounded-full bg-[#F5EFE4]/20 blur-[5px] animate-steam-1" />
          <span className="block w-2.5 h-6 rounded-full bg-[#F5EFE4]/16 blur-[4px] -mt-5 animate-steam-2" />
        </div>

        {/* Clean unboxed speaker name and live voice bars */}
        <div className="absolute inset-x-0 bottom-3 px-4 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`font-display text-xl sm:text-2xl font-bold leading-none whitespace-nowrap ${
                isActive ? 'text-[#F5EFE4]' : 'text-[#C7BCAE]'
              }`}
            >
              {label}
            </span>
            {moodLabel && (
              <span className="text-xs text-[#EBB347] whitespace-nowrap truncate">
                · {moodLabel}
              </span>
            )}
          </div>
          {isSpeaking && (
            <div className="inline-flex items-end gap-1 h-4 shrink-0" aria-label="يتحدث الآن">
              <span className="w-[3px] h-full bg-[#EBB347] rounded-xs animate-eq-1" />
              <span className="w-[3px] h-full bg-[#EBB347] rounded-xs animate-eq-2" />
              <span className="w-[3px] h-full bg-[#EBB347] rounded-xs animate-eq-3" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
