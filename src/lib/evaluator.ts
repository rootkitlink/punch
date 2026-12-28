import { MISTAKES } from '../data/mistakes';
import { TECHNIQUES } from '../data/techniques';
import type {
  AiVariant,
  Attempt,
  ComparisonResult,
  Evaluation,
  MistakeId,
  ReplyTone,
  Settings,
  Setup,
  SubScores,
  TechniqueId,
  WittyReply,
} from '../types';
import { getActiveConfig } from './config';
import {
  LlmError,
  chatCompletion,
  extractJsonObject,
  isValidHttpUrl,
  mixedContentWarning,
  normalizeBaseUrl,
} from './llm';
import {
  COMPARE_SYSTEM_PROMPT,
  EVAL_SYSTEM_PROMPT,
  REPLIES_SYSTEM_PROMPT,
  buildCompareUserPrompt,
  buildEvalUserPrompt,
  buildRepliesUserPrompt,
} from './prompts';

// ── Справочники для нормализации ответа модели ──────────────────────────────

function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

const TECH_ALIASES: Record<string, TechniqueId> = {
  каламбур: 'pun',
  'игра слов и каламбур': 'pun',
  'слом шаблона': 'expectation',
  'обманутое ожидание': 'expectation',
  преувеличение: 'hyperbole',
  'неожиданное сравнение': 'comparison',
  сравнение: 'comparison',
  метафора: 'comparison',
  'смена рамки': 'frame',
  'смена контекста': 'frame',
  'голос персонажа': 'character',
  'правило трех': 'rule_of_three',
  'правило трёх': 'rule_of_three',
  'антишутка': 'anti_joke',
  подкол: 'comeback',
  'укол': 'comeback',
  'ответ на реплику': 'comeback',
  самоирония: 'self_irony',
  'двойной смысл': 'double',
  'двусмысленность': 'double',
  наблюдение: 'observation',
  'бытовая наблюдательность': 'observation',
  абсурд: 'absurd',
  контраст: 'contrast',
  'культурная отсылка': 'reference',
  отсылка: 'reference',
  недосказанность: 'understatement',
};

const TECH_LOOKUP = new Map<string, TechniqueId>();
for (const t of TECHNIQUES) {
  TECH_LOOKUP.set(norm(t.id), t.id);
  TECH_LOOKUP.set(norm(t.name), t.id);
}
for (const [alias, id] of Object.entries(TECH_ALIASES)) TECH_LOOKUP.set(norm(alias), id);

const MISTAKE_LABEL_TO_ID = new Map<string, MistakeId>();
for (const m of MISTAKES) {
  MISTAKE_LABEL_TO_ID.set(norm(m.id), m.id);
  MISTAKE_LABEL_TO_ID.set(norm(m.label), m.id);
}
MISTAKE_LABEL_TO_ID.set('объяснил шутку', 'overexplained');
MISTAKE_LABEL_TO_ID.set('объяснение', 'overexplained');
MISTAKE_LABEL_TO_ID.set('обидно', 'mean');
MISTAKE_LABEL_TO_ID.set('токсично', 'mean');
MISTAKE_LABEL_TO_ID.set('банально', 'cliche');
MISTAKE_LABEL_TO_ID.set('не по теме', 'off_topic');
MISTAKE_LABEL_TO_ID.set('мимо', 'off_topic');

export function matchTechnique(value: unknown): TechniqueId | null {
  if (typeof value !== 'string') return null;
  const key = norm(value);
  if (!key) return null;
  const exact = TECH_LOOKUP.get(key);
  if (exact) return exact;
  for (const [lookup, id] of TECH_LOOKUP) {
    if (lookup.length >= 4 && (key.includes(lookup) || lookup.includes(key))) return id;
  }
  return null;
}

function matchMistake(value: unknown): MistakeId | null {
  if (typeof value !== 'string') return null;
  return MISTAKE_LABEL_TO_ID.get(norm(value)) ?? null;
}

// ── Нормализация ────────────────────────────────────────────────────────────

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  return [value];
}

function toInt(value: unknown, fallback: number, min = 1, max = 10): number {
  const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(n)) return Math.round(Math.min(max, Math.max(min, fallback)));
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > maxLen ? `${text.slice(0, maxLen - 1).trimEnd()}…` : text;
}

function cleanList(value: unknown, maxItems: number, maxItemLen = 320): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of asArray(value)) {
    let text = '';
    if (typeof item === 'string') text = item;
    else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      text = String(obj.text ?? obj.point ?? obj.message ?? '');
    }
    const clean = cleanText(text, maxItemLen).replace(/^[-–•*\d.)\s]+/, '');
    if (!clean) continue;
    const key = norm(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function normalizeEvaluation(raw: unknown, answer: string): Evaluation {
  const obj = asRecord(raw);
  const scoresRaw = asRecord(obj.scores);

  const provisionalFun = toInt(obj.fun, 5, 1, 10);

  let tasteCapped = false;
  let fun = provisionalFun;

  const scores: SubScores = {
    fit: toInt(scoresRaw.fit, provisionalFun, 1, 10),
    twist: toInt(scoresRaw.twist, provisionalFun, 1, 10),
    craft: toInt(scoresRaw.craft, provisionalFun, 1, 10),
    fresh: toInt(scoresRaw.fresh, provisionalFun, 1, 10),
    taste: toInt(scoresRaw.taste, 10, 1, 10),
  };

  if (scores.taste <= 3 && fun > 4) {
    fun = 4;
    tasteCapped = true;
  }

  const techniqueUsed: TechniqueId[] = [];
  for (const item of asArray(obj.technique_used)) {
    const id = matchTechnique(typeof item === 'string' ? item : (item as Record<string, unknown>)?.id ?? (item as Record<string, unknown>)?.name);
    if (id && !techniqueUsed.includes(id)) techniqueUsed.push(id);
    if (techniqueUsed.length >= 3) break;
  }

  const mistakes: MistakeId[] = [];
  for (const item of asArray(obj.mistakes)) {
    const id = matchMistake(item);
    if (id && !mistakes.includes(id)) mistakes.push(id);
    if (mistakes.length >= 5) break;
  }

  const answerKey = norm(answer);

  const variants: AiVariant[] = [];
  for (const item of asArray(obj.variants)) {
    const v = asRecord(item);
    const text = cleanText(v.text, 420).replace(/^[«"„]+|[»"“]+$/g, '').trim();
    if (!text) continue;
    if (norm(text) === answerKey) continue;
    if (text.length < 4) continue;
    const technique = matchTechnique(v.technique);
    const label = technique ? undefined : cleanText(v.technique, 60) || undefined;
    const why = cleanText(v.why, 280);
    variants.push({ text, technique, techniqueLabel: label, why });
    if (variants.length >= 2) break;
  }

  const advice =
    cleanText(obj.advice, 420) || 'Попробуй увести концовку в неожиданную сторону и сократить до одной точной фразы.';
  const hint = cleanText(obj.hint, 280) || 'Что, если посмотреть на ситуацию глазами другого участника?';
  const drill = cleanText(obj.drill, 280);

  const works = cleanList(obj.works, 3);
  const kills = cleanList(obj.kills, 3);

  return {
    fun,
    scores,
    techniqueUsed,
    works,
    kills,
    mistakes,
    advice,
    hint,
    variants,
    drill: drill || undefined,
    uncertain: obj.uncertain === true,
    tasteCapped,
  };
}

// ── Вызовы оценщика ─────────────────────────────────────────────────────────

interface JsonCallOptions {
  system: string;
  user: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
}

async function callJson(settings: Settings, opts: JsonCallOptions): Promise<unknown> {
  const cfg = getActiveConfig(settings);
  const base = {
    baseUrl: cfg.baseUrl,
    apiKey: cfg.apiKey,
    model: cfg.model,
    providerId: settings.providerId,
    messages: [
      { role: 'system' as const, content: opts.system },
      { role: 'user' as const, content: opts.user },
    ],
    maxTokens: opts.maxTokens,
    json: true,
    signal: opts.signal,
    timeoutMs: opts.timeoutMs,
  };

  try {
    const { text } = await chatCompletion({ ...base, temperature: opts.temperature });
    return extractJsonObject(text);
  } catch (error) {
    if (error instanceof LlmError && error.kind === 'format' && !opts.signal?.aborted) {
      // Один повтор «похолоднее»: модели иногда добавляют текст вокруг JSON или ломают его.
      const { text } = await chatCompletion({ ...base, temperature: 0.1 });
      return extractJsonObject(text);
    }
    throw error;
  }
}

export interface EvaluateParams {
  setup: Setup;
  answer: string;
  settings: Settings;
  signal?: AbortSignal;
}

export async function evaluateAnswer({ setup, answer, settings, signal }: EvaluateParams): Promise<Evaluation> {
  const raw = await callJson(settings, {
    system: EVAL_SYSTEM_PROMPT,
    user: buildEvalUserPrompt(setup, answer),
    temperature: 0.3,
    maxTokens: 2600,
    timeoutMs: 90_000,
    signal,
  });
  return normalizeEvaluation(raw, answer);
}

// ── Слепое сравнение двух попыток ───────────────────────────────────────────

interface SingleCompare {
  winner: 'A' | 'B' | 'tie';
  why: string;
}

function parseCompare(raw: unknown): SingleCompare {
  const obj = asRecord(raw);
  const w = String(obj.winner ?? '').trim().toLowerCase();
  let winner: SingleCompare['winner'] = 'tie';
  if (w === 'a' || w.includes('перв') || w.includes('вариант a')) winner = 'A';
  else if (w === 'b' || w.includes('втор') || w.includes('вариант b')) winner = 'B';
  const why = cleanText(obj.why, 360);
  return { winner, why };
}

async function oneCompare(settings: Settings, setup: Setup, a: string, b: string, signal?: AbortSignal): Promise<SingleCompare> {
  const raw = await callJson(settings, {
    system: COMPARE_SYSTEM_PROMPT,
    user: buildCompareUserPrompt(setup, a, b),
    temperature: 0.1,
    maxTokens: 500,
    timeoutMs: 50_000,
    signal,
  });
  return parseCompare(raw);
}

export interface CompareParams {
  setup: Setup;
  first: string;
  second: string;
  settings: Settings;
  signal?: AbortSignal;
}

/**
 * Сравнивает два ответа вслепую в двух порядках (A/B и B/A).
 * Если порядки дают разные результаты — исход «unclear».
 */
export async function compareAttempts({ setup, first, second, settings, signal }: CompareParams): Promise<ComparisonResult> {
  const [r1, r2] = await Promise.allSettled([
    oneCompare(settings, setup, first, second, signal),
    oneCompare(settings, setup, second, first, signal),
  ]);

  const ok1 = r1.status === 'fulfilled' ? r1.value : null;
  const ok2 = r2.status === 'fulfilled' ? r2.value : null;

  if (!ok1 && !ok2) {
    const reason = r1.status === 'rejected' ? r1.reason : r2.status === 'rejected' ? r2.reason : null;
    if (reason) throw reason;
    throw new LlmError('unknown', 'Не удалось сравнить попытки.');
  }

  // Первый вызов: A = first (v1), B = second (v2). Второй: A = second (v2), B = first (v1).
  const mapFirst = (w: SingleCompare['winner']): 'v1' | 'v2' | 'tie' => (w === 'A' ? 'v1' : w === 'B' ? 'v2' : 'tie');
  const mapSecond = (w: SingleCompare['winner']): 'v1' | 'v2' | 'tie' => (w === 'A' ? 'v2' : w === 'B' ? 'v1' : 'tie');

  if (ok1 && ok2) {
    const o1 = mapFirst(ok1.winner);
    const o2 = mapSecond(ok2.winner);
    if (o1 === o2) {
      return { outcome: o1, why: ok1.why || ok2.why };
    }
    return {
      outcome: 'unclear',
      why: 'Варианты близки по силе: при смене порядка судья выбирает то один, то другой. Смотри на баллы и на свой вкус.',
    };
  }

  const only = ok1 ?? ok2!;
  const outcome = ok1 ? mapFirst(only.winner) : mapSecond(only.winner);
  return { outcome, why: only.why };
}

// ── 10 остроумных ответов на фразу ──────────────────────────────────────────

export const REPLY_COUNT = 10;

function cleanReplyText(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') return '';
  let text = value.replace(/\s+/g, ' ').trim();
  // Убираем нумерацию вида «1.», «2)», «— » в начале, если модель её добавила.
  // Важно: число без точки/скобки не трогаем, чтобы не съесть начало реплики вроде «10 из 10».
  text = text.replace(/^(?:\d+[.)]|[-–—•*])\s+/, '');
  text = text.replace(/^[«"„“]+|[»"“]+$/g, '').trim();
  return cleanText(text, maxLen);
}

/** Достаёт до 10 реплик из ответа модели; понимает и объект {"replies": [...]}, и просто массив. */
export function normalizeReplies(raw: unknown): WittyReply[] {
  let items: unknown[] = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else {
    const root = asRecord(raw);
    if (Array.isArray(root.replies)) items = root.replies;
    else if (Array.isArray(root.variants)) items = root.variants;
    else if (Array.isArray(root.answers)) items = root.answers;
  }

  const replies: WittyReply[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    let textRaw: unknown = '';
    let techniqueRaw: unknown = null;
    let whyRaw: unknown = '';
    if (typeof item === 'string') {
      textRaw = item;
    } else {
      const obj = asRecord(item);
      textRaw = obj.text ?? obj.reply ?? obj.answer ?? '';
      techniqueRaw = obj.technique ?? obj.technique_label ?? null;
      whyRaw = obj.why ?? obj.comment ?? obj.note ?? '';
    }

    const text = cleanReplyText(textRaw);
    if (text.length < 3) continue;
    const key = norm(text);
    if (seen.has(key)) continue;
    seen.add(key);

    const technique = matchTechnique(techniqueRaw);
    const label =
      !technique && typeof techniqueRaw === 'string' ? cleanText(techniqueRaw, 60) || undefined : undefined;
    const why = typeof whyRaw === 'string' ? cleanText(whyRaw, 240) : '';

    replies.push({ text, technique, techniqueLabel: label, why });
    if (replies.length >= REPLY_COUNT) break;
  }
  return replies;
}

export interface GenerateRepliesParams {
  phrase: string;
  tone: ReplyTone;
  settings: Settings;
  signal?: AbortSignal;
}

/**
 * Придумывает 10 остроумных ответов на фразу.
 * Если модель вернула меньше 10 реплик — делает один добор и склеивает уникальные.
 */
export async function generateReplies({ phrase, tone, settings, signal }: GenerateRepliesParams): Promise<WittyReply[]> {
  const run = async (temperature: number): Promise<WittyReply[]> => {
    const raw = await callJson(settings, {
      system: REPLIES_SYSTEM_PROMPT,
      user: buildRepliesUserPrompt(phrase, tone, REPLY_COUNT),
      temperature,
      maxTokens: 3200,
      timeoutMs: 90_000,
      signal,
    });
    return normalizeReplies(raw);
  };

  let replies = await run(0.85);
  if (replies.length === 0 && !signal?.aborted) {
    replies = await run(0.7);
  }
  if (replies.length === 0) {
    throw new LlmError('format', 'ИИ не смог придумать ответы на эту фразу. Попробуй переформулировать или нажать ещё раз.');
  }

  if (replies.length < REPLY_COUNT && !signal?.aborted) {
    try {
      const extra = await run(1.0);
      const seen = new Set(replies.map((r) => norm(r.text)));
      for (const item of extra) {
        if (replies.length >= REPLY_COUNT) break;
        const key = norm(item.text);
        if (seen.has(key)) continue;
        seen.add(key);
        replies.push(item);
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      // Первый заход уже дал реплики — показываем их, даже если добор не удался.
    }
  }

  return replies.slice(0, REPLY_COUNT);
}

// ── Проверка подключения и список моделей ───────────────────────────────────

function ensureNetworkConfig(settings: Settings, requireKey: boolean, requireModel: boolean): { baseUrl: string; apiKey: string; model: string } {
  const preset = settings.providerId;
  const cfg = getActiveConfig(settings);
  const base = normalizeBaseUrl(cfg.baseUrl);
  if (!base || !isValidHttpUrl(base)) {
    throw new LlmError('config', 'Base URL указан неверно. Нужен адрес вида https://host/v1.');
  }
  const mixed = mixedContentWarning(base);
  if (mixed) throw new LlmError('config', mixed);
  if (requireKey && preset !== 'custom' && !cfg.apiKey.trim()) {
    throw new LlmError('config', 'Сначала вставь API-ключ.');
  }
  if (requireModel && !cfg.model.trim()) {
    throw new LlmError('config', 'Сначала укажи модель.');
  }
  return { baseUrl: base, apiKey: cfg.apiKey, model: cfg.model };
}

export interface TestResult {
  latencyMs: number;
  model: string;
  reply: string;
}

export async function testConnection(settings: Settings, signal?: AbortSignal): Promise<TestResult> {
  const cfg = ensureNetworkConfig(settings, true, true);
  const { text, latencyMs } = await chatCompletion({
    baseUrl: cfg.baseUrl,
    apiKey: cfg.apiKey,
    model: cfg.model,
    providerId: settings.providerId,
    messages: [
      { role: 'system', content: 'Ты — сервис проверки связи. Отвечай предельно коротко.' },
      { role: 'user', content: 'Это проверка связи. Ответь строго JSON без пояснений: {"ok": true}' },
    ],
    temperature: 0,
    maxTokens: 600,
    json: true,
    signal,
    timeoutMs: 50_000,
  });

  return { latencyMs, model: cfg.model, reply: text };
}

export interface ModelInfo {
  id: string;
  free?: boolean;
}

const GEMINI_EXCLUDE = /(embedding|tts|image|audio|live|native-audio|transcribe|robotics|computer-use|veo|imagen|lyria|learnlm|deep-research|antigravity)/i;

export async function fetchModels(settings: Settings, signal?: AbortSignal): Promise<ModelInfo[]> {
  const cfg = ensureNetworkConfig(settings, false, false);
  const url = `${cfg.baseUrl}/models`;
  const headers: Record<string, string> = {};
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  let response: Response;
  let raw = '';
  try {
    response = await fetch(url, { method: 'GET', headers, signal: controller.signal });
    raw = await response.text();
  } catch {
    if (signal?.aborted) throw new LlmError('aborted', 'Запрос отменён.');
    if (controller.signal.aborted) throw new LlmError('timeout', 'Список моделей не загрузился вовремя.');
    throw new LlmError('network', 'Не удалось получить список моделей.', {
      hint: 'Проверь Base URL и интернет. Если провайдер не поддерживает /models, просто впиши id модели вручную.',
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errObj = asRecord(parsed);
    const err = errObj.error;
    const msg =
      typeof err === 'string'
        ? err
        : err && typeof err === 'object' && typeof (err as Record<string, unknown>).message === 'string'
          ? String((err as Record<string, unknown>).message)
          : raw.slice(0, 300);
    throw new LlmError(
      response.status === 401 || response.status === 403 ? 'auth' : response.status === 404 ? 'model' : 'unknown',
      `Не удалось загрузить модели (${response.status}): ${msg.slice(0, 200)}`,
      { status: response.status, hint: 'Можно вписать id модели вручную.' },
    );
  }

  const data = asRecord(parsed).data;
  if (!Array.isArray(data)) {
    throw new LlmError('format', 'Провайдер вернул список моделей в неожиданном формате. Впиши id модели вручную.');
  }

  const providerId = settings.providerId;
  const models: ModelInfo[] = [];
  const seen = new Set<string>();

  for (const item of data) {
    let id = '';
    let free: boolean | undefined;
    if (typeof item === 'string') id = item;
    else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const rawId = obj.id ?? obj.name ?? obj.model;
      if (typeof rawId === 'string') id = rawId;
      const pricing = asRecord(obj.pricing);
      if (pricing.prompt != null || pricing.completion != null) {
        const p = Number.parseFloat(String(pricing.prompt ?? '1'));
        const c = Number.parseFloat(String(pricing.completion ?? '1'));
        free = Number.isFinite(p) && Number.isFinite(c) && p === 0 && c === 0;
      }
    }
    id = id.replace(/^models\//, '').trim();
    if (!id || seen.has(id)) continue;

    if (providerId === 'gemini') {
      if (!/^gemini/i.test(id) || GEMINI_EXCLUDE.test(id)) continue;
    }
    seen.add(id);
    models.push({ id, free });
  }

  models.sort((a, b) => {
    if (providerId === 'openrouter' && a.free !== b.free) return a.free ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  if (models.length === 0) {
    throw new LlmError('model', 'Провайдер не вернул ни одной подходящей модели. Впиши id модели вручную.');
  }

  return models;
}

/** Для UI: тип попытки в сессии. */
export type { Attempt };
