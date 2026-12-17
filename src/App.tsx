/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DiwanStage3D, type CameraPreset } from './components/DiwanStage3D.tsx';
import { LifelineModal } from './components/LifelineModal.tsx';
import { ProverbsIndex } from './components/ProverbsIndex.tsx';
import { QuizStage } from './components/QuizStage.tsx';
import { ScandalOverlay } from './components/ScandalOverlay.tsx';
import { ScoreboardView } from './components/ScoreboardView.tsx';
import { ShowStage } from './components/ShowStage.tsx';
import { TitleHero } from './components/TitleHero.tsx';
import { DEFAULT_TEAMS } from './data/assets.ts';
import { QUIZ_QUESTIONS } from './data/quizQuestions.ts';
import {
  personalizeVerdictLines,
  pickChoicePrompt,
  pickScandalCallout,
  pickVerdictPair,
} from './data/scandalSpotter.ts';
import {
  SCANDAL_HALFWAY_LINES,
  SCANDAL_INTRO_LINES,
  SHOW_SCENES,
} from './data/scriptScenes.ts';
import { playSfx, setSfxMuted, stopPhoneRing } from './lib/sfx.ts';
import {
  pauseCurrentSpeech,
  prefetchTts,
  resumeCurrentSpeech,
  speakLine,
  stopAllSpeech,
  warmDeviceVoices,
} from './lib/ttsClient.ts';
import type {
  AppView,
  DialogueLine,
  Emotion,
  LifelineCounts,
  LifelineModalType,
  QuizQuestion,
  ScandalChoice,
  ScandalMode,
  ScandalState,
  ScandalTownFilter,
  ScandalVerdict,
  Speaker,
  TeamScore,
  VoiceMode,
} from './types/show.ts';

const STORAGE_KEY = 'bashaer-proverbs-state-v1';

const VOICE_PREF_VERSION = 2;

interface PersistedState {
  teams: TeamScore[];
  answeredIndices: number[];
  lifelineCounts: LifelineCounts;
  voiceMode: VoiceMode;
  voiceVersion?: number;
}

const DEFAULT_LIFELINE_COUNTS: LifelineCounts = {
  call: 0,
  student: 0,
  hint: 0,
  otherClass: 0,
};

function loadPersisted(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        teams: DEFAULT_TEAMS,
        answeredIndices: [],
        lifelineCounts: { ...DEFAULT_LIFELINE_COUNTS },
        voiceMode: 'gemini',
        voiceVersion: VOICE_PREF_VERSION,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState> & {
      voiceMode?: string;
      lifelineCounts?: Partial<LifelineCounts>;
      voiceVersion?: number;
    };
    const rawCounts = parsed.lifelineCounts;
    const isCurrentVoicePref = parsed.voiceVersion === VOICE_PREF_VERSION;
    return {
      teams: Array.isArray(parsed.teams) && parsed.teams.length > 0 ? parsed.teams : DEFAULT_TEAMS,
      answeredIndices: Array.isArray(parsed.answeredIndices) ? parsed.answeredIndices : [],
      lifelineCounts: {
        call: typeof rawCounts?.call === 'number' ? rawCounts.call : 0,
        student: typeof rawCounts?.student === 'number' ? rawCounts.student : 0,
        hint: typeof rawCounts?.hint === 'number' ? rawCounts.hint : 0,
        otherClass: typeof rawCounts?.otherClass === 'number' ? rawCounts.otherClass : 0,
      },
      // Upgrade users who were stuck on silent 'device' mode once to the live Gemini voice; honor muted and any new choice
      voiceMode:
        parsed.voiceMode === 'muted'
          ? 'muted'
          : isCurrentVoicePref && parsed.voiceMode === 'device'
            ? 'device'
            : 'gemini',
      voiceVersion: VOICE_PREF_VERSION,
    };
  } catch {
    return {
      teams: DEFAULT_TEAMS,
      answeredIndices: [],
      lifelineCounts: { ...DEFAULT_LIFELINE_COUNTS },
      voiceMode: 'gemini',
    };
  }
}

const EMPTY_SCANDAL: ScandalState = {
  active: false,
  mode: 'manual',
  step: 'scripted',
  headline: '',
  subline: '',
  lines: [],
  returnView: 'title',
  wasPlaying: false,
  flashKey: 0,
};

export default function App() {
  const initial = useMemo(() => loadPersisted(), []);

  const [view, setView] = useState<AppView>('title');
  const [sceneIndex, setSceneIndex] = useState(0);
  const [lineIndex, setLineIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('auto');

  const [voiceMode, setVoiceMode] = useState<VoiceMode>(initial.voiceMode);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Quiz state
  const [questionIndex, setQuestionIndex] = useState(0);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [answeredIndices, setAnsweredIndices] = useState<number[]>(initial.answeredIndices);
  const [quizSpeaker, setQuizSpeaker] = useState<Speaker>('hajj');
  const [quizCaption, setQuizCaption] = useState('');
  const [quizEmotion, setQuizEmotion] = useState<Emotion>('warm');
  const [autoPaceQuiz, setAutoPaceQuiz] = useState(false);
  const [lifelineModal, setLifelineModal] = useState<LifelineModalType>(null);
  const [lifelineCounts, setLifelineCounts] = useState<LifelineCounts>(initial.lifelineCounts);

  // Classroom scoreboard
  const [teams, setTeams] = useState<TeamScore[]>(initial.teams);

  // Scandal Button & interactive Spotter state
  const [scandal, setScandal] = useState<ScandalState>(EMPTY_SCANDAL);
  const [scandalLineIndex, setScandalLineIndex] = useState(0);
  const [scandalTownFilter, setScandalTownFilter] = useState<ScandalTownFilter>('all');
  const usedCalloutsRef = useRef<Set<string>>(new Set());
  const choiceCursorRef = useRef(0);
  const verdictCursorRef = useRef(0);

  // Timers & freshness refs
  const advanceTimerRef = useRef<number | null>(null);
  const speechSessionRef = useRef(0);
  const pausedInPlaceRef = useRef(false);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    try {
      const payload: PersistedState = {
        teams,
        answeredIndices,
        lifelineCounts,
        voiceMode,
        voiceVersion: VOICE_PREF_VERSION,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [teams, answeredIndices, lifelineCounts, voiceMode]);

  useEffect(() => {
    setSfxMuted(voiceMode === 'muted');
  }, [voiceMode]);

  useEffect(() => {
    warmDeviceVoices();
    return () => {
      clearAdvanceTimer();
      stopAllSpeech();
    };
  }, [clearAdvanceTimer]);

  // Pre-warm the opening two lines while sitting on the title screen so starting the show speaks immediately
  useEffect(() => {
    if (view !== 'title' || voiceMode !== 'gemini') return;
    const opening = SHOW_SCENES[0]?.lines.slice(0, 2) ?? [];
    for (const line of opening) {
      prefetchTts({ speaker: line.speaker, text: line.ttsText ?? line.text, emotion: line.emotion }, 'gemini');
    }
  }, [view, voiceMode]);

  const currentScene = SHOW_SCENES[sceneIndex] ?? SHOW_SCENES[0];
  const currentShowLine = currentScene.lines[lineIndex] ?? currentScene.lines[0];
  const currentQuestion: QuizQuestion = QUIZ_QUESTIONS[questionIndex] ?? QUIZ_QUESTIONS[0];

  const haltAudio = useCallback(() => {
    speechSessionRef.current += 1;
    pausedInPlaceRef.current = false;
    clearAdvanceTimer();
    stopPhoneRing();
    stopAllSpeech();
    setIsSpeaking(false);
  }, [clearAdvanceTimer]);

  const getUpcomingShowLines = useCallback((sIdx: number, lIdx: number, count = 2): DialogueLine[] => {
    const result: DialogueLine[] = [];
    let curS = sIdx;
    let curL = lIdx;
    let scandalCursor = -1;
    while (result.length < count) {
      if (scandalCursor >= 0) {
        const scLine = SCANDAL_INTRO_LINES[scandalCursor++];
        if (!scLine) break;
        result.push(scLine);
        continue;
      }
      const s = SHOW_SCENES[curS];
      if (!s) break;
      if (curL + 1 < s.lines.length) {
        curL += 1;
        result.push(s.lines[curL]);
      } else if (s.id === 'proverb-7') {
        scandalCursor = 0;
      } else {
        curS += 1;
        curL = 0;
        const nextScene = SHOW_SCENES[curS];
        if (!nextScene?.lines[0]) break;
        result.push(nextScene.lines[0]);
      }
    }
    return result;
  }, []);

  // Speak a line inside the Scandal overlay and gently chain remaining beats
  const playScandalLine = useCallback(
    async (lines: DialogueLine[], idx: number, modeOverride?: VoiceMode) => {
      const target = lines[idx];
      if (!target) return;
      const activeMode = modeOverride ?? voiceMode;
      const session = ++speechSessionRef.current;
      clearAdvanceTimer();
      setAudioError(null);

      if (activeMode === 'muted') {
        setIsSpeaking(false);
        return;
      }

      await speakLine(
        { speaker: target.speaker, text: target.ttsText ?? target.text, emotion: target.emotion },
        activeMode,
        {
          onStart: () => {
            if (session !== speechSessionRef.current) return;
            setIsSpeaking(true);
            if (activeMode === 'gemini') {
              for (const next of lines.slice(idx + 1, idx + 3)) {
                prefetchTts(
                  { speaker: next.speaker, text: next.ttsText ?? next.text, emotion: next.emotion },
                  activeMode,
                );
              }
            }
          },
          onEnd: () => {
            if (session !== speechSessionRef.current) return;
            setIsSpeaking(false);
            if (idx + 1 < lines.length) {
              advanceTimerRef.current = window.setTimeout(() => {
                if (session !== speechSessionRef.current) return;
                setScandalLineIndex(idx + 1);
                void playScandalLine(lines, idx + 1, activeMode);
              }, 360);
            }
          },
          onError: (msg) => {
            if (session === speechSessionRef.current) {
              setIsSpeaking(false);
              setAudioError(msg);
            }
          },
        },
      );
    },
    [clearAdvanceTimer, voiceMode],
  );

  const openScandal = useCallback(
    (
      mode: ScandalMode,
      opts?: {
        returnView?: AppView;
        resumeQuizIndex?: number;
        wasPlaying?: boolean;
        townOverride?: ScandalTownFilter;
      },
    ) => {
      haltAudio();
      setIsPlaying(false);
      setAutoPaceQuiz(false);
      setLifelineModal(null);
      setAudioError(null);
      setScandalLineIndex(0);

      if (mode === 'manual') {
        const filter = opts?.townOverride ?? scandalTownFilter;
        const callout = pickScandalCallout(filter, usedCalloutsRef.current, scandal.calloutId);
        usedCalloutsRef.current.add(callout.id);
        playSfx('boom');

        const lines = [callout.line];
        setScandal((prev) => ({
          active: true,
          mode: 'manual',
          step: 'callout',
          headline: callout.headline,
          subline: callout.tag,
          lines,
          returnView: opts?.returnView ?? (prev.active ? prev.returnView : view),
          resumeQuizIndex: opts?.resumeQuizIndex ?? prev.resumeQuizIndex,
          resumeSceneIndex: prev.active ? prev.resumeSceneIndex : sceneIndex,
          resumeLineIndex: prev.active ? prev.resumeLineIndex : lineIndex,
          wasPlaying: opts?.wasPlaying ?? (prev.active ? prev.wasPlaying : isPlaying),
          flashKey: prev.flashKey + 1,
          calloutId: callout.id,
          calloutTag: callout.tag,
          calloutTownLabel: callout.townLabel,
          calloutTeamId: callout.teamId,
          studentName: '',
          bonusAwarded: false,
        }));

        if (voiceMode === 'gemini' && lines[0]) {
          prefetchTts(
            { speaker: lines[0].speaker, text: lines[0].ttsText ?? lines[0].text, emotion: lines[0].emotion },
            'gemini',
          );
        }
        const t = window.setTimeout(() => void playScandalLine(lines, 0), 260);
        advanceTimerRef.current = t;
        return;
      }

      const isIntro = mode === 'intro_rules';
      const lines = isIntro ? SCANDAL_INTRO_LINES : SCANDAL_HALFWAY_LINES;
      playSfx(isIntro ? 'boom' : 'horn');

      setScandal((prev) => ({
        active: true,
        mode,
        step: 'scripted',
        headline: isIntro ? 'وقّف كل شي! كبسة الفضيحة!' : 'استراحة محارب! بعدكم مصحصحين؟',
        subline: isIntro
          ? 'قبل ما نبلّش تحدّي الخمسين سؤال — اسمعو الحج والحجة!'
          : 'كبسة الفضيحة التانية — خلّصنا 25 سؤال وضايل 25!',
        lines,
        returnView: opts?.returnView ?? view,
        resumeQuizIndex: opts?.resumeQuizIndex,
        resumeSceneIndex: sceneIndex,
        resumeLineIndex: lineIndex,
        wasPlaying: opts?.wasPlaying ?? isPlaying,
        flashKey: prev.flashKey + 1,
      }));

      if (voiceMode === 'gemini' && lines[0]) {
        prefetchTts(
          { speaker: lines[0].speaker, text: lines[0].ttsText ?? lines[0].text, emotion: lines[0].emotion },
          'gemini',
        );
      }
      advanceTimerRef.current = window.setTimeout(() => void playScandalLine(lines, 0), 260);
    },
    [
      haltAudio,
      isPlaying,
      lineIndex,
      playScandalLine,
      scandal.calloutId,
      scandalTownFilter,
      sceneIndex,
      view,
      voiceMode,
    ],
  );

  const handlePickScandalChoice = useCallback(
    (choice: ScandalChoice) => {
      haltAudio();
      const promptLine = pickChoicePrompt(choice, choiceCursorRef.current);
      choiceCursorRef.current += 1;

      const pair = pickVerdictPair(choice, verdictCursorRef.current);
      verdictCursorRef.current += 1;

      playSfx('question');
      const lines = [promptLine];
      setScandalLineIndex(0);
      setScandal((prev) => ({
        ...prev,
        step: 'awaiting_verdict',
        choice,
        headline: choice === 'proverb' ? 'يلا نسمع المثل الشعبي!' : 'يلا نسمع النكتة!',
        lines,
        pendingGoodLines: pair.good,
        pendingBadLines: pair.bad,
      }));
      void playScandalLine(lines, 0);
    },
    [haltAudio, playScandalLine],
  );

  const handleSubmitScandalVerdict = useCallback(
    (verdict: ScandalVerdict) => {
      haltAudio();
      const rawLines =
        verdict === 'good'
          ? (scandal.pendingGoodLines ?? pickVerdictPair(scandal.choice ?? 'proverb', 0).good)
          : (scandal.pendingBadLines ?? pickVerdictPair(scandal.choice ?? 'proverb', 0).bad);
      const lines = personalizeVerdictLines(rawLines, scandal.studentName ?? '');

      playSfx(verdict === 'good' ? 'applause' : 'record_scratch');
      setScandalLineIndex(0);
      setScandal((prev) => ({
        ...prev,
        step: 'verdict',
        verdict,
        headline:
          verdict === 'good'
            ? prev.studentName?.trim()
              ? `يسلم تمّك يا ${prev.studentName.trim()}!`
              : 'يسلم تمّك! رفعت الراس!'
            : prev.studentName?.trim()
              ? `يا عيب الشوم يا ${prev.studentName.trim()}!`
              : 'يا عيب الشوم! بهدلة عالهوا!',
        lines,
        bonusAwarded: false,
      }));
      void playScandalLine(lines, 0);
    },
    [haltAudio, playScandalLine, scandal.choice, scandal.pendingBadLines, scandal.pendingGoodLines, scandal.studentName],
  );

  // Speak a show-stage dialogue beat
  const playShowBeat = useCallback(
    async (sIdx: number, lIdx: number, modeOverride?: VoiceMode) => {
      const scene = SHOW_SCENES[sIdx];
      const line = scene?.lines[lIdx];
      if (!scene || !line) return;

      const activeMode = modeOverride ?? voiceMode;
      const session = ++speechSessionRef.current;
      pausedInPlaceRef.current = false;
      clearAdvanceTimer();
      setAudioError(null);
      setIsPlaying(true);

      if (line.sfx) {
        playSfx(line.sfx);
      }

      const scheduleNext = (delayMs: number) => {
        if (!autoAdvance) {
          setIsPlaying(false);
          return;
        }
        advanceTimerRef.current = window.setTimeout(() => {
          if (session !== speechSessionRef.current) return;
          if (lIdx + 1 < scene.lines.length) {
            setLineIndex(lIdx + 1);
            void playShowBeat(sIdx, lIdx + 1, activeMode);
          } else if (scene.id === 'proverb-7') {
            openScandal('intro_rules', {
              returnView: 'quiz',
              resumeQuizIndex: 0,
              wasPlaying: false,
            });
          } else if (scene.kind === 'finale') {
            setIsPlaying(false);
          } else if (sIdx + 1 < SHOW_SCENES.length) {
            setSceneIndex(sIdx + 1);
            setLineIndex(0);
            void playShowBeat(sIdx + 1, 0, activeMode);
          } else {
            setIsPlaying(false);
          }
        }, delayMs);
      };

      if (activeMode === 'muted') {
        setIsSpeaking(false);
        const readingMs = Math.max(2600, Math.min(6200, line.text.length * 58));
        scheduleNext(readingMs);
        return;
      }

      let startedAt = 0;
      await speakLine(
        { speaker: line.speaker, text: line.ttsText ?? line.text, emotion: line.emotion },
        activeMode,
        {
          onStart: () => {
            if (session !== speechSessionRef.current) return;
            startedAt = Date.now();
            setIsSpeaking(true);
            if (activeMode === 'gemini') {
              for (const upcoming of getUpcomingShowLines(sIdx, lIdx, 2)) {
                prefetchTts(
                  {
                    speaker: upcoming.speaker,
                    text: upcoming.ttsText ?? upcoming.text,
                    emotion: upcoming.emotion,
                  },
                  activeMode,
                );
              }
            }
          },
          onEnd: () => {
            if (session !== speechSessionRef.current) return;
            setIsSpeaking(false);
            const elapsed = startedAt ? Date.now() - startedAt : 0;
            const safeDelay =
              line.text.length > 14 && elapsed < 380
                ? Math.max(2400, Math.min(5200, line.text.length * 52))
                : 360;
            scheduleNext(safeDelay);
          },
          onError: (msg) => {
            if (session === speechSessionRef.current) {
              setIsSpeaking(false);
              setIsPlaying(false);
              setAudioError(msg);
            }
          },
        },
      );
    },
    [autoAdvance, clearAdvanceTimer, getUpcomingShowLines, openScandal, voiceMode],
  );

  const speakQuizSequence = useCallback(
    async (
      items: Array<{
        speaker: Speaker;
        text: string;
        ttsText?: string;
        emotion?: Emotion;
        volumeBoost?: number;
      }>,
      opts?: { modeOverride?: VoiceMode; onFirstStart?: () => void; onComplete?: () => void },
    ) => {
      if (items.length === 0) return;
      const activeMode = opts?.modeOverride ?? voiceMode;
      const session = ++speechSessionRef.current;
      clearAdvanceTimer();
      setAudioError(null);

      for (let i = 0; i < items.length; i++) {
        if (session !== speechSessionRef.current) return;
        const item = items[i];
        setQuizSpeaker(item.speaker);
        setQuizCaption(item.text);
        setQuizEmotion(item.emotion ?? 'warm');

        if (activeMode === 'muted') {
          setIsSpeaking(false);
          if (i < items.length - 1) {
            await new Promise<void>((resolve) => {
              advanceTimerRef.current = window.setTimeout(resolve, 1800);
            });
          }
          continue;
        }

        let failed = false;
        await speakLine(
          {
            speaker: item.speaker,
            text: item.ttsText ?? item.text,
            emotion: item.emotion,
            volumeBoost: item.volumeBoost,
          },
          activeMode,
          {
            onStart: () => {
              if (session !== speechSessionRef.current) return;
              setIsSpeaking(true);
              if (i === 0) opts?.onFirstStart?.();
              if (activeMode === 'gemini') {
                for (const next of items.slice(i + 1, i + 3)) {
                  prefetchTts(
                    { speaker: next.speaker, text: next.ttsText ?? next.text, emotion: next.emotion },
                    activeMode,
                  );
                }
              }
            },
          onEnd: () => {
            if (session === speechSessionRef.current) setIsSpeaking(false);
          },
          onError: (msg) => {
            failed = true;
            if (session === speechSessionRef.current) {
              setIsSpeaking(false);
              setAudioError(msg);
            }
          },
        });
        if (failed || session !== speechSessionRef.current) return;

        if (i < items.length - 1) {
          await new Promise<void>((resolve) => {
            advanceTimerRef.current = window.setTimeout(resolve, 360);
          });
        }
      }

      if (session === speechSessionRef.current) {
        opts?.onComplete?.();
      }
    },
    [clearAdvanceTimer, voiceMode],
  );

  const openQuizAt = useCallback(
    (idx: number, speak = true, customQuestion?: QuizQuestion, keepAutoPace?: boolean) => {
      const clamped = Math.max(0, Math.min(49, idx));
      haltAudio();
      setIsPlaying(false);
      setView('quiz');
      setQuestionIndex(clamped);
      setHintLevel(0);
      setAnswerRevealed(false);
      setLifelineModal(null);

      const q = customQuestion ?? QUIZ_QUESTIONS[clamped];
      const speaker: Speaker = clamped % 2 === 0 ? 'hajj' : 'hajjeh';
      const fullSpoken = q.isGolden ? q.prompt : `رقم ${clamped + 1}: ${q.prompt}`;

      setQuizSpeaker(speaker);
      setQuizCaption(fullSpoken);
      setQuizEmotion(q.isGolden ? 'dramatic' : 'happy');

      if (q.isGolden) playSfx('fanfare');

      const prefetchQuizLookahead = () => {
        if (voiceMode !== 'gemini') return;
        const firstExp = q.explanationLines[0];
        if (firstExp) {
          prefetchTts(
            {
              speaker: firstExp.speaker,
              text: `الْإِجَابِة، ${q.answer}. ${firstExp.text}`,
              emotion: 'happy',
            },
            'gemini',
          );
        }
        if (clamped === 24) {
          const half = SCANDAL_HALFWAY_LINES[0];
          if (half) {
            prefetchTts({ speaker: half.speaker, text: half.ttsText ?? half.text, emotion: half.emotion }, 'gemini');
          }
        } else if (clamped < 49) {
          const nextQ = QUIZ_QUESTIONS[clamped + 1];
          if (nextQ) {
            const nextSpeaker: Speaker = (clamped + 1) % 2 === 0 ? 'hajj' : 'hajjeh';
            const nextTts = nextQ.isGolden ? nextQ.prompt : `رَقَمْ ${clamped + 2}، ${nextQ.prompt}`;
            prefetchTts(
              { speaker: nextSpeaker, text: nextTts, emotion: nextQ.isGolden ? 'dramatic' : 'happy' },
              'gemini',
            );
          }
        }
      };

      if (speak) {
        const spokenTts = q.isGolden ? q.prompt : `رَقَمْ ${clamped + 1}، ${q.prompt}`;
        void speakQuizSequence(
          [{ speaker, text: fullSpoken, ttsText: spokenTts, emotion: q.isGolden ? 'dramatic' : 'happy' }],
          {
            onFirstStart: prefetchQuizLookahead,
            onComplete: () => {
              const pacing = keepAutoPace ?? autoPaceQuiz;
              if (!pacing) return;
              advanceTimerRef.current = window.setTimeout(() => {
                if (clamped === 24) {
                  setAutoPaceQuiz(false);
                  openScandal('halfway', {
                    returnView: 'quiz',
                    resumeQuizIndex: 25,
                    wasPlaying: false,
                  });
                } else if (clamped === 49) {
                  setAutoPaceQuiz(false);
                } else {
                  openQuizAt(clamped + 1, true, undefined, true);
                }
              }, 2200);
            },
          },
        );
      } else {
        prefetchQuizLookahead();
      }
    },
    [autoPaceQuiz, haltAudio, openScandal, speakQuizSequence, voiceMode],
  );

  const goToScene = useCallback(
    (idx: number, autoPlay = true) => {
      haltAudio();
      setAutoPaceQuiz(false);
      setLifelineModal(null);
      setScandal(EMPTY_SCANDAL);
      setView('show');
      setSceneIndex(idx);
      setLineIndex(0);
      setCameraPreset('auto');
      if (autoPlay) {
        void playShowBeat(idx, 0);
      } else {
        setIsPlaying(false);
      }
    },
    [haltAudio, playShowBeat],
  );

  const handleNav = useCallback(
    (target: AppView) => {
      haltAudio();
      setIsPlaying(false);
      setAutoPaceQuiz(false);
      setLifelineModal(null);
      setScandal(EMPTY_SCANDAL);
      setView(target);
      if (target === 'quiz') {
        const q = QUIZ_QUESTIONS[questionIndex];
        const qSpeaker: Speaker = questionIndex % 2 === 0 ? 'hajj' : 'hajjeh';
        setQuizSpeaker(qSpeaker);
        setQuizCaption(q.isGolden ? q.prompt : `رقم ${questionIndex + 1}: ${q.prompt}`);
        if (voiceMode === 'gemini') {
          const qTts = q.isGolden ? q.prompt : `رَقَمْ ${questionIndex + 1}، ${q.prompt}`;
          prefetchTts({ speaker: qSpeaker, text: qTts, emotion: 'happy' }, 'gemini');
        }
      }
    },
    [haltAudio, questionIndex, voiceMode],
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      clearAdvanceTimer();
      pauseCurrentSpeech();
      pausedInPlaceRef.current = true;
      setIsPlaying(false);
      setIsSpeaking(false);
      return;
    }
    if (pausedInPlaceRef.current && resumeCurrentSpeech()) {
      pausedInPlaceRef.current = false;
      setIsPlaying(true);
      setIsSpeaking(true);
      return;
    }
    void playShowBeat(sceneIndex, lineIndex);
  }, [clearAdvanceTimer, isPlaying, lineIndex, playShowBeat, sceneIndex]);

  const handlePrevShowLine = useCallback(() => {
    if (lineIndex > 0) {
      setLineIndex(lineIndex - 1);
      void playShowBeat(sceneIndex, lineIndex - 1);
    } else if (currentScene.kind === 'finale') {
      openQuizAt(49, true);
    } else if (sceneIndex > 0) {
      const prevScene = SHOW_SCENES[sceneIndex - 1];
      const last = prevScene.lines.length - 1;
      setSceneIndex(sceneIndex - 1);
      setLineIndex(last);
      void playShowBeat(sceneIndex - 1, last);
    }
  }, [currentScene.kind, lineIndex, openQuizAt, playShowBeat, sceneIndex]);

  const handleNextShowLine = useCallback(() => {
    if (lineIndex + 1 < currentScene.lines.length) {
      setLineIndex(lineIndex + 1);
      void playShowBeat(sceneIndex, lineIndex + 1);
    } else if (currentScene.id === 'proverb-7') {
      openScandal('intro_rules', { returnView: 'quiz', resumeQuizIndex: 0, wasPlaying: false });
    } else if (sceneIndex + 1 < SHOW_SCENES.length) {
      setSceneIndex(sceneIndex + 1);
      setLineIndex(0);
      void playShowBeat(sceneIndex + 1, 0);
    }
  }, [currentScene.id, currentScene.lines.length, lineIndex, openScandal, playShowBeat, sceneIndex]);

  const handleResumeScandal = useCallback(() => {
    const snap = scandal;
    haltAudio();
    setScandal(EMPTY_SCANDAL);

    if (snap.mode === 'intro_rules') {
      openQuizAt(0, true);
      return;
    }
    if (snap.mode === 'halfway') {
      openQuizAt(25, true);
      return;
    }
    if (snap.returnView === 'show' && snap.wasPlaying) {
      const s = snap.resumeSceneIndex ?? sceneIndex;
      const l = snap.resumeLineIndex ?? lineIndex;
      setView('show');
      setSceneIndex(s);
      setLineIndex(l);
      void playShowBeat(s, l);
      return;
    }
    setView(snap.returnView);
  }, [haltAudio, lineIndex, openQuizAt, playShowBeat, scandal, sceneIndex]);

  const handleToggleVoiceMode = useCallback(() => {
    haltAudio();
    setAudioError(null);
    setVoiceMode((prev) => (prev === 'gemini' ? 'device' : prev === 'device' ? 'muted' : 'gemini'));
  }, [haltAudio]);

  const switchAndReplayVoice = useCallback(
    (targetMode: 'device' | 'gemini') => {
      haltAudio();
      setAudioError(null);
      setVoiceMode(targetMode);
      if (scandal.active) {
        void playScandalLine(scandal.lines, scandalLineIndex, targetMode);
      } else if (view === 'show') {
        void playShowBeat(sceneIndex, lineIndex, targetMode);
      } else if (view === 'quiz') {
        const speaker: Speaker = questionIndex % 2 === 0 ? 'hajj' : 'hajjeh';
        const spoken = currentQuestion.isGolden
          ? currentQuestion.prompt
          : `رقم ${questionIndex + 1}: ${currentQuestion.prompt}`;
        const spokenTts = currentQuestion.isGolden
          ? currentQuestion.prompt
          : `رَقَمْ ${questionIndex + 1}، ${currentQuestion.prompt}`;
        void speakQuizSequence(
          [{ speaker, text: spoken, ttsText: spokenTts, emotion: 'happy' }],
          { modeOverride: targetMode },
        );
      }
    },
    [
      currentQuestion.isGolden,
      currentQuestion.prompt,
      haltAudio,
      lineIndex,
      playScandalLine,
      playShowBeat,
      questionIndex,
      scandal.active,
      scandal.lines,
      scandalLineIndex,
      sceneIndex,
      speakQuizSequence,
      view,
    ],
  );

  const handleUseDeviceVoice = useCallback(() => switchAndReplayVoice('device'), [switchAndReplayVoice]);
  const handleUseGeminiVoice = useCallback(() => switchAndReplayVoice('gemini'), [switchAndReplayVoice]);

  // Quiz actions
  const handleRevealAnswer = useCallback(() => {
    setAutoPaceQuiz(false);
    clearAdvanceTimer();
    setAnswerRevealed(true);
    playSfx('reveal');
    setAnsweredIndices((prev) => (prev.includes(questionIndex) ? prev : [...prev, questionIndex]));
    void speakQuizSequence(
      currentQuestion.explanationLines.map((ex, i) => ({
        speaker: ex.speaker,
        text: i === 0 ? `الإجابة: ${currentQuestion.answer}. ${ex.text}` : ex.text,
        ttsText: i === 0 ? `الْإِجَابِة، ${currentQuestion.answer}. ${ex.text}` : ex.text,
        emotion: i === 0 ? 'happy' : 'warm',
      })),
    );
  }, [clearAdvanceTimer, currentQuestion, questionIndex, speakQuizSequence]);

  const handleUseCall = useCallback(() => {
    setAutoPaceQuiz(false);
    clearAdvanceTimer();
    setLifelineCounts((c) => ({ ...c, call: c.call + 1 }));
    setLifelineModal('call');
  }, [clearAdvanceTimer]);

  const handleUseStudent = useCallback(() => {
    setAutoPaceQuiz(false);
    clearAdvanceTimer();
    setLifelineCounts((c) => ({ ...c, student: c.student + 1 }));
    setLifelineModal('student');
  }, [clearAdvanceTimer]);

  const handleUseHint = useCallback(() => {
    setAutoPaceQuiz(false);
    clearAdvanceTimer();
    setLifelineCounts((c) => ({ ...c, hint: c.hint + 1 }));
    playSfx('question');
    const nextLevel: 1 | 2 = hintLevel === 0 ? 1 : 2;
    setHintLevel(nextLevel);
    const hintText =
      nextLevel === 1
        ? `تلميح صغير: ${currentQuestion.hint1}`
        : `تلميح أقرب كمان: ${currentQuestion.hint2}`;
    const hintTts =
      nextLevel === 1
        ? `تَلْمِيحْ صْغِيرْ، ${currentQuestion.hint1}`
        : `تَلْمِيحْ أَقْرَبْ كَمَانْ، ${currentQuestion.hint2}`;
    void speakQuizSequence([
      { speaker: nextLevel === 1 ? 'hajjeh' : 'hajj', text: hintText, ttsText: hintTts, emotion: 'warm' },
    ]);
  }, [clearAdvanceTimer, currentQuestion, hintLevel, speakQuizSequence]);

  const handleUseOtherClass = useCallback(() => {
    setAutoPaceQuiz(false);
    clearAdvanceTimer();
    setLifelineCounts((c) => ({ ...c, otherClass: c.otherClass + 1 }));
    setLifelineModal('otherClass');
  }, [clearAdvanceTimer]);

  const handleAdjustScore = useCallback((teamId: string, delta: number) => {
    if (delta > 0) playSfx('point');
    setTeams((prev) =>
      prev.map((t) => (t.id === teamId ? { ...t, points: Math.max(0, t.points + delta) } : t)),
    );
  }, []);

  const handleRenameTeam = useCallback((teamId: string, name: string) => {
    setTeams((prev) => prev.map((t) => (t.id === teamId ? { ...t, name } : t)));
  }, []);

  const handleResetScores = useCallback(() => {
    setTeams((prev) => prev.map((t) => ({ ...t, points: 0 })));
    setAnsweredIndices([]);
    setLifelineCounts({ ...DEFAULT_LIFELINE_COUNTS });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (lifelineModal) {
          setLifelineModal(null);
        } else if (scandal.active) {
          handleResumeScandal();
        }
      } else if (e.code === 'Space' && view === 'show' && !scandal.active && !lifelineModal) {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResumeScandal, handleTogglePlay, lifelineModal, scandal.active, view]);

  // Derived props driving the single persistent 3D DiwanStage3D
  const isFullStageView = scandal.active || view === 'title' || view === 'show';
  const isOpaquePage = !scandal.active && (view === 'proverbs' || view === 'scores');
  const activeScandalLine = scandal.lines[scandalLineIndex] ?? scandal.lines[0];

  const stageMode = scandal.active
    ? 'scandal'
    : view === 'title'
      ? 'title'
      : view === 'quiz'
        ? 'quiz'
        : currentScene.kind === 'finale'
          ? 'finale'
          : 'show';

  const scandalPhase =
    scandal.active && scandal.step === 'verdict'
      ? scandal.verdict === 'good'
        ? 'praise'
        : 'roast'
      : 'slap';

  const stageSpeaker: Speaker = scandal.active
    ? (activeScandalLine?.speaker ?? 'hajj')
    : view === 'quiz'
      ? quizSpeaker
      : (currentShowLine?.speaker ?? 'hajj');

  const stageEmotion: Emotion = scandal.active
    ? (activeScandalLine?.emotion ?? 'scandal')
    : view === 'quiz'
      ? quizEmotion
      : (currentShowLine?.emotion ?? 'warm');

  const isSpilled =
    !scandal.active && view === 'show' && currentScene.id === 'proverb-1' && lineIndex >= 2;

  const beatKey = scandal.active
    ? `sc-${scandal.flashKey}-${scandal.step}-${scandalLineIndex}`
    : view === 'show'
      ? `sh-${sceneIndex}-${lineIndex}`
      : view === 'quiz'
        ? `qz-${questionIndex}-${currentQuestion.id}`
        : view;

  const stageContainerClass = scandal.active
    ? 'fixed inset-x-0 top-[105px] md:top-16 bottom-0 z-40'
    : isFullStageView
      ? 'fixed inset-x-0 top-[105px] md:top-16 bottom-0 z-0'
      : view === 'quiz'
        ? 'relative w-full h-[38vh] min-h-[260px] max-h-[420px] z-0 border-b border-[#F5EFE4]/10'
        : 'fixed inset-x-0 top-[105px] md:top-16 bottom-0 z-0 pointer-events-none';

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'show', label: 'العرض' },
    { id: 'proverbs', label: 'الأمثال السبعة' },
    { id: 'quiz', label: 'تحدّي الـ 50' },
    { id: 'scores', label: 'النقاط' },
  ];

  return (
    <div className="min-h-screen bg-[#141210] text-[#F5EFE4] flex flex-col">
      {/* Strict 3-zone Top Bar Contract (solid background — zero backdrop-blur over WebGL) */}
      <header className="sticky top-0 z-50 bg-[#141210] border-b border-[#F5EFE4]/10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleNav('title')}
            className="font-display text-2xl font-bold text-[#F5EFE4] hover:text-[#EBB347] transition-colors whitespace-nowrap shrink-0"
          >
            أمثال ستّاتنا
          </button>

          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                    active
                      ? 'text-[#EBB347] border-[#EBB347]'
                      : 'text-[#C7BCAE] border-transparent hover:text-[#F5EFE4] hover:border-[#F5EFE4]/30'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => openScandal('manual')}
            className="px-4 py-2 min-h-10 rounded-lg bg-[#C81E2B] hover:bg-[#E02D3B] text-[#F5EFE4] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            زرّ الفضيحة
          </button>
        </div>

        <nav
          aria-label="التنقل الرئيسي للهاتف"
          className="flex md:hidden items-center justify-around gap-2 px-3 h-10 border-t border-[#F5EFE4]/8 text-xs font-medium bg-[#141210]"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`px-2 py-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'text-[#EBB347] font-semibold' : 'text-[#C7BCAE]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Single persistent 3D Diwan Stage (never unmounts across view transitions) */}
      <div className={stageContainerClass} aria-hidden={isOpaquePage}>
        <DiwanStage3D
          mode={stageMode}
          scandalPhase={scandalPhase}
          activeSpeaker={stageSpeaker}
          isSpeaking={isSpeaking}
          emotion={stageEmotion}
          zoom={Boolean(!scandal.active && view === 'show' && currentShowLine?.zoom)}
          proverbNumber={currentScene.proverbNumber}
          isSpilled={isSpilled}
          isGolden={Boolean(currentQuestion.isGolden)}
          cameraPreset={view === 'show' && !scandal.active ? cameraPreset : 'auto'}
          beatKey={beatKey}
          onPressBuzzer={() => openScandal('manual')}
        />
      </div>

      {/* Overlay / Page Views */}
      {view === 'title' && !scandal.active && (
        <TitleHero
          teams={teams}
          answeredCount={answeredIndices.length}
          onStartShow={() => goToScene(0, true)}
          onJumpQuiz={() => openQuizAt(questionIndex, true)}
          onJumpProverbs={() => handleNav('proverbs')}
          onOpenScandalIntro={() =>
            openScandal('intro_rules', { returnView: 'quiz', resumeQuizIndex: 0 })
          }
          onJumpScores={() => handleNav('scores')}
        />
      )}

      {view === 'show' && !scandal.active && (
        <ShowStage
          sceneIndex={sceneIndex}
          lineIndex={lineIndex}
          isPlaying={isPlaying}
          isSpeaking={isSpeaking}
          autoAdvance={autoAdvance}
          voiceMode={voiceMode}
          audioError={audioError}
          cameraPreset={cameraPreset}
          teams={teams}
          onTogglePlay={handleTogglePlay}
          onToggleAutoAdvance={() => setAutoAdvance((a) => !a)}
          onToggleVoiceMode={handleToggleVoiceMode}
          onUseDeviceVoice={handleUseDeviceVoice}
          onUseGeminiVoice={handleUseGeminiVoice}
          onChangeCameraPreset={setCameraPreset}
          onPrevLine={handlePrevShowLine}
          onNextLine={handleNextShowLine}
          onReplayLine={() => void playShowBeat(sceneIndex, lineIndex)}
          onSelectScene={(idx) => goToScene(idx, true)}
          onSelectLine={(idx) => {
            setLineIndex(idx);
            void playShowBeat(sceneIndex, idx);
          }}
          onTriggerScandalIntro={() =>
            openScandal('intro_rules', { returnView: 'quiz', resumeQuizIndex: 0 })
          }
          onTriggerScandalHalfway={() =>
            openScandal('halfway', { returnView: 'quiz', resumeQuizIndex: 25 })
          }
          onTriggerManualScandal={() => openScandal('manual')}
          onJumpQuizRound={(startIdx) => openQuizAt(startIdx, true)}
          onRestartAll={() => goToScene(0, true)}
        />
      )}

      {view === 'quiz' && (
        <main className="relative z-10 flex-1 w-full bg-[#141210]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <QuizStage
              questionIndex={questionIndex}
              question={currentQuestion}
              hintLevel={hintLevel}
              answerRevealed={answerRevealed}
              answeredIndices={answeredIndices}
              activeSpeaker={quizSpeaker}
              hostCaption={quizCaption}
              isSpeaking={isSpeaking}
              autoPace={autoPaceQuiz}
              voiceMode={voiceMode}
              audioError={audioError}
              teams={teams}
              lifelineCounts={lifelineCounts}
              onPrevQuestion={() => {
                if (questionIndex === 0) {
                  goToScene(7, true);
                } else {
                  openQuizAt(questionIndex - 1, true);
                }
              }}
              onNextQuestion={() => {
                if (questionIndex === 24) {
                  openScandal('halfway', { returnView: 'quiz', resumeQuizIndex: 25 });
                } else if (questionIndex === 49) {
                  goToScene(SHOW_SCENES.length - 1, true);
                } else {
                  openQuizAt(questionIndex + 1, true);
                }
              }}
              onJumpQuestion={(idx) => openQuizAt(idx, true)}
              onReadQuestion={() => {
                const speaker: Speaker = questionIndex % 2 === 0 ? 'hajj' : 'hajjeh';
                const spoken = currentQuestion.isGolden
                  ? currentQuestion.prompt
                  : `رقم ${questionIndex + 1}: ${currentQuestion.prompt}`;
                const spokenTts = currentQuestion.isGolden
                  ? currentQuestion.prompt
                  : `رَقَمْ ${questionIndex + 1}، ${currentQuestion.prompt}`;
                void speakQuizSequence([{ speaker, text: spoken, ttsText: spokenTts, emotion: 'happy' }]);
              }}
              onRevealAnswer={handleRevealAnswer}
              onReadExplanation={() => {
                void speakQuizSequence(
                  currentQuestion.explanationLines.map((ex, i) => ({
                    speaker: ex.speaker,
                    text: ex.text,
                    emotion: i === 0 ? 'happy' : 'warm',
                  })),
                );
              }}
              onToggleAutoPace={() => {
                setAutoPaceQuiz((prev) => {
                  const next = !prev;
                  if (next) {
                    openQuizAt(questionIndex, true, currentQuestion, true);
                  } else {
                    clearAdvanceTimer();
                  }
                  return next;
                });
              }}
              onToggleVoiceMode={handleToggleVoiceMode}
              onUseDeviceVoice={handleUseDeviceVoice}
              onUseGeminiVoice={handleUseGeminiVoice}
              onUseCall={handleUseCall}
              onUseStudent={handleUseStudent}
              onUseHint={handleUseHint}
              onUseOtherClass={handleUseOtherClass}
              onTriggerScandal={() => openScandal('manual')}
              onAdjustScore={handleAdjustScore}
            />
          </div>
        </main>
      )}

      {isOpaquePage && (
        <main className="relative z-20 flex-1 w-full bg-[#141210]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
            {view === 'proverbs' && (
              <ProverbsIndex
                onSelectScene={(idx) => goToScene(idx, true)}
                onStartQuiz={() =>
                  openScandal('intro_rules', { returnView: 'quiz', resumeQuizIndex: 0 })
                }
              />
            )}
            {view === 'scores' && (
              <ScoreboardView
                teams={teams}
                lifelineCounts={lifelineCounts}
                answeredCount={answeredIndices.length}
                onAdjustScore={handleAdjustScore}
                onRenameTeam={handleRenameTeam}
                onResetScores={handleResetScores}
              />
            )}
          </div>
          <footer className="border-t border-[#F5EFE4]/8 py-5 px-4 sm:px-6 lg:px-8 mt-4">
            <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#968B7D]">
              <span>مدرسة البشائر — سخنين · المكر × سخنين × عيلبون</span>
              <span>بصوت الحج والحجة · عرّابة · دير حنّا · طمرة · شعب · كفر ياسيف</span>
            </div>
          </footer>
        </main>
      )}

      {/* Scandal Button & Interactive Spotter Overlay (sits above persistent 3D stage) */}
      <ScandalOverlay
        scandal={scandal}
        lineIndex={scandalLineIndex}
        townFilter={scandalTownFilter}
        isSpeaking={isSpeaking}
        audioError={audioError}
        voiceMode={voiceMode}
        teams={teams}
        onPrevLine={() => {
          if (scandalLineIndex > 0) {
            const next = scandalLineIndex - 1;
            setScandalLineIndex(next);
            void playScandalLine(scandal.lines, next);
          }
        }}
        onNextLine={() => {
          if (scandalLineIndex + 1 < scandal.lines.length) {
            const next = scandalLineIndex + 1;
            setScandalLineIndex(next);
            void playScandalLine(scandal.lines, next);
          }
        }}
        onReplayLine={() => void playScandalLine(scandal.lines, scandalLineIndex)}
        onUseDeviceVoice={handleUseDeviceVoice}
        onUseGeminiVoice={handleUseGeminiVoice}
        onSelectLine={(idx) => {
          setScandalLineIndex(idx);
          void playScandalLine(scandal.lines, idx);
        }}
        onChangeTownFilter={(filter) => {
          setScandalTownFilter(filter);
          openScandal('manual', { townOverride: filter });
        }}
        onRerollCallout={() => openScandal('manual')}
        onUpdateStudentName={(name) =>
          setScandal((prev) => ({ ...prev, studentName: name }))
        }
        onPickChoice={handlePickScandalChoice}
        onSubmitVerdict={handleSubmitScandalVerdict}
        onAwardBonus={() => {
          if (!scandal.calloutTeamId || scandal.bonusAwarded) return;
          handleAdjustScore(scandal.calloutTeamId, 1);
          setScandal((prev) => ({ ...prev, bonusAwarded: true }));
        }}
        onResume={handleResumeScandal}
      />

      {/* Interactive Lifeline Modal (Call Teacher/Mahmoud, Student Town, or Other Class Backup) */}
      <LifelineModal
        type={lifelineModal}
        questionPrompt={currentQuestion.prompt}
        onClose={() => {
          stopPhoneRing();
          setLifelineModal(null);
        }}
        onSpeakHost={(speaker, text, opts) => {
          void speakQuizSequence([
            {
              speaker,
              text,
              ttsText: opts?.ttsText,
              emotion: opts?.emotion ?? 'happy',
              volumeBoost: opts?.volumeBoost,
            },
          ]);
        }}
        onPrefetchHost={(speaker, text, opts) => {
          prefetchTts({ speaker, text, emotion: opts?.emotion ?? 'happy' }, voiceMode);
        }}
        onSilenceHost={haltAudio}
        onTriggerHint={handleUseHint}
      />
    </div>
  );
}
