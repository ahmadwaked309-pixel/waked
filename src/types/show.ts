export type Speaker = 'hajj' | 'hajjeh';

export type Emotion =
  | 'warm'
  | 'laugh'
  | 'shock'
  | 'stubborn'
  | 'confused'
  | 'happy'
  | 'scandal'
  | 'dramatic'
  | 'tired'
  | 'praise'
  | 'scold'
  | 'comic_shout';

export type SfxCue =
  | 'question'
  | 'crash'
  | 'record_scratch'
  | 'drum'
  | 'boom'
  | 'horn'
  | 'applause'
  | 'ring'
  | 'reveal'
  | 'point'
  | 'tick'
  | 'fanfare';

export interface DialogueLine {
  id: string;
  speaker: Speaker;
  text: string;
  /** Optional pronunciation/vocal-burst-tuned text passed only to TTS */
  ttsText?: string;
  direction?: string;
  emotion?: Emotion;
  sfx?: SfxCue;
  sfxLabel?: string;
  zoom?: boolean;
}

export type ProverbEmblemId =
  | 'tea'
  | 'kohl'
  | 'bald_exam'
  | 'goat'
  | 'maqluba'
  | 'drum'
  | 'water'
  | 'mirror'
  | 'scandal'
  | 'trophy';

export interface ShowScene {
  id: string;
  indexLabel: string;
  shortLabel: string;
  title: string;
  screenCaption: string;
  timeRange: string;
  kind: 'intro' | 'proverb' | 'finale';
  proverbNumber?: number;
  summary: string;
  emblem: ProverbEmblemId;
  lines: DialogueLine[];
}

export interface QuizQuestion {
  id: string;
  number: number;
  kind: 'complete' | 'meaning';
  prompt: string;
  answer: string;
  hint1: string;
  hint2: string;
  isGolden?: boolean;
  isAlternate?: boolean;
  explanationLines: [
    { speaker: Speaker; text: string; emotion?: Emotion },
    { speaker: Speaker; text: string; emotion?: Emotion },
  ];
}

export interface TeamScore {
  id: string;
  name: string;
  sublabel?: string;
  points: number;
}

export type AppView = 'title' | 'show' | 'proverbs' | 'quiz' | 'scores';

export type ScandalMode = 'intro_rules' | 'halfway' | 'manual';

export type ScandalStep = 'scripted' | 'callout' | 'awaiting_verdict' | 'verdict';

export type ScandalChoice = 'proverb' | 'joke';

export type ScandalVerdict = 'good' | 'bad';

export type ScandalTownFilter = 'all' | 'sakhnin' | 'maker' | 'eilabun' | 'rest';

export interface ScandalState {
  active: boolean;
  mode: ScandalMode;
  step: ScandalStep;
  headline: string;
  subline: string;
  lines: DialogueLine[];
  returnView: AppView;
  resumeQuizIndex?: number;
  resumeSceneIndex?: number;
  resumeLineIndex?: number;
  wasPlaying: boolean;
  flashKey: number;
  calloutId?: string;
  calloutTag?: string;
  calloutTownLabel?: string;
  calloutTeamId?: string;
  choice?: ScandalChoice;
  verdict?: ScandalVerdict;
  studentName?: string;
  pendingGoodLines?: DialogueLine[];
  pendingBadLines?: DialogueLine[];
  bonusAwarded?: boolean;
}

export interface LifelineCounts {
  call: number;
  student: number;
  hint: number;
  otherClass: number;
}

export type LifelineModalType = 'call' | 'student' | 'otherClass' | null;

export type VoiceMode = 'gemini' | 'device' | 'muted';
