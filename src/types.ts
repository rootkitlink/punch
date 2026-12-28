export type CategoryId =
  | 'work'
  | 'friends'
  | 'dating'
  | 'family'
  | 'tech'
  | 'absurd'
  | 'public'
  | 'life';

export type SetupKind = 'comeback' | 'situation' | 'finish' | 'caption' | 'task';

export type TechniqueId =
  | 'expectation'
  | 'hyperbole'
  | 'understatement'
  | 'frame'
  | 'pun'
  | 'double'
  | 'rule_of_three'
  | 'self_irony'
  | 'observation'
  | 'comparison'
  | 'absurd'
  | 'contrast'
  | 'reference'
  | 'character'
  | 'anti_joke'
  | 'comeback';

export type MistakeId =
  | 'cliche'
  | 'first_idea'
  | 'no_twist'
  | 'weak_ending'
  | 'overexplained'
  | 'too_long'
  | 'off_topic'
  | 'mean'
  | 'nonsense'
  | 'borrowed';

export interface Setup {
  id: string;
  category: CategoryId;
  kind: SetupKind;
  /** Основная формулировка задания: что нужно сделать. */
  text: string;
  /** Необязательная ремарка: где, кто и кому говорит. */
  context?: string;
  /** Приёмы, которые хорошо работают в этом сетапе. */
  techniques: TechniqueId[];
  difficulty: 1 | 2 | 3;
  /** 0 — спокойный сетап, 1 — с лёгкой перчинкой (подколы, неловкие темы). */
  edginess: 0 | 1;
}

export interface SubScores {
  fit: number;
  twist: number;
  craft: number;
  fresh: number;
  taste: number;
}

export interface AiVariant {
  text: string;
  technique: TechniqueId | null;
  /** Как назвал приём ИИ, если приём не из нашего списка. */
  techniqueLabel?: string;
  why: string;
}

export interface Evaluation {
  fun: number;
  scores: SubScores;
  techniqueUsed: TechniqueId[];
  works: string[];
  kills: string[];
  mistakes: MistakeId[];
  advice: string;
  hint: string;
  variants: AiVariant[];
  drill?: string;
  /** Модель считает оценку спорной (например, игра слов или редкий контекст). */
  uncertain?: boolean;
  /** Итог ограничен сверху из-за низкой уместности. */
  tasteCapped?: boolean;
}

/** Тон остроумных ответов в разделе «Ответы». */
export type ReplyTone = 'any' | 'friendly' | 'ironic' | 'absurd';

/** Один остроумный ответ на фразу пользователя. */
export interface WittyReply {
  text: string;
  technique: TechniqueId | null;
  /** Как назвал приём ИИ, если приём не из нашего списка. */
  techniqueLabel?: string;
  why: string;
}

export type CompareOutcome = 'v2' | 'v1' | 'tie' | 'unclear';

export interface ComparisonResult {
  outcome: CompareOutcome;
  why: string;
}

export interface Attempt {
  id: string;
  sessionId: string;
  setupId: string;
  round: 1 | 2;
  text: string;
  createdAt: number;
  evaluation: Evaluation;
  /** Например, «gemini-3.5-flash-lite» или «демо». */
  model: string;
  demo?: boolean;
  feedback?: 'agree' | 'disagree' | null;
  saved?: boolean;
  savedAt?: number;
}

export interface TrainingSession {
  id: string;
  setupId: string;
  startedAt: number;
  completedAt?: number;
  attempts: Attempt[];
  comparison?: ComparisonResult & { deltaFun?: number };
  variantsViewed?: boolean;
  demo?: boolean;
}

export type ProviderId = 'gemini' | 'openrouter' | 'deepseek' | 'custom' | 'demo';

export interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface Settings {
  providerId: ProviderId;
  providers: Record<ProviderId, ProviderConfig>;
  /** 0 — только спокойные сетапы, 1 — можно с лёгкой перчинкой. */
  spice: 0 | 1;
  /** Слепое сравнение первой и второй попытки. */
  compare: boolean;
}

export interface SavedJoke {
  id: string;
  text: string;
  setupId: string;
  /** Фраза, на которую придуман ответ в разделе «Ответы». */
  phrase?: string;
  source: 'variant' | 'mine' | 'reply';
  technique: TechniqueId | null;
  techniqueLabel?: string;
  why?: string;
  fun?: number;
  createdAt: number;
}

export type TabId = 'train' | 'replies' | 'collection' | 'progress' | 'techniques' | 'settings';
