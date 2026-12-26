import { MISTAKE_MAP } from '../data/mistakes';
import { CATEGORY_IDS, DEMO_SETUP_IDS, SETUPS, SETUP_MAP } from '../data/setups';
import { TECHNIQUES, TECHNIQUE_MAP } from '../data/techniques';
import type {
  Attempt,
  CategoryId,
  MistakeId,
  Setup,
  SubScores,
  TechniqueId,
  TrainingSession,
} from '../types';
import { clamp, dayKey, startOfDay, weekdayShort } from './utils';

// ── Адаптивный выбор сетапа ─────────────────────────────────────────────────

export interface PickOptions {
  attempts: Attempt[];
  spice: 0 | 1;
  category: CategoryId | 'all';
  demo: boolean;
  currentId?: string | null;
}

function weightedPick<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (total <= 0) return items[Math.floor(Math.random() * items.length)];
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

/**
 * Выбирает следующий сетап: с учётом фильтра, свежести, сложности и слабых мест.
 * Недавно использованные сетапы пропускаются.
 */
export function pickSetup({ attempts, spice, category, demo, currentId }: PickOptions): Setup {
  const basePool = SETUPS.filter((s) => {
    if (demo) return DEMO_SETUP_IDS.includes(s.id);
    if (s.edginess > spice) return false;
    return category === 'all' || s.category === category;
  });
  let pool = basePool;
  if (pool.length === 0) pool = SETUPS.filter((s) => (demo ? DEMO_SETUP_IDS.includes(s.id) : s.edginess <= spice));
  if (pool.length === 0) pool = SETUPS.filter((s) => (demo ? DEMO_SETUP_IDS.includes(s.id) : true));
  if (pool.length <= 1) return pool[0] ?? SETUPS[0];

  const lastIndex = new Map<string, number>();
  const useCount = new Map<string, number>();
  attempts.forEach((a, i) => {
    lastIndex.set(a.setupId, Math.max(lastIndex.get(a.setupId) ?? -1, i));
    useCount.set(a.setupId, (useCount.get(a.setupId) ?? 0) + 1);
  });

  const recent14 = new Set(attempts.slice(-14).map((a) => a.setupId));
  const recent3 = new Set(attempts.slice(-3).map((a) => a.setupId));

  const exclude = (set: Set<string>, withCurrent: boolean) =>
    pool.filter((s) => !set.has(s.id) && !(withCurrent && currentId === s.id));

  let candidates = exclude(recent14, true);
  if (candidates.length === 0) candidates = exclude(recent3, true);
  if (candidates.length === 0) candidates = pool.filter((s) => s.id !== currentId);
  if (candidates.length === 0) candidates = pool;

  // Агрегаты по категориям и общий средний балл.
  const evalAttempts = attempts.filter((a) => SETUP_MAP[a.setupId]);
  const overallAvg = evalAttempts.length
    ? evalAttempts.reduce((sum, a) => sum + a.evaluation.fun, 0) / evalAttempts.length
    : null;
  const catAgg = new Map<string, { sum: number; n: number }>();
  for (const a of evalAttempts) {
    const cat = SETUP_MAP[a.setupId].category;
    const agg = catAgg.get(cat) ?? { sum: 0, n: 0 };
    agg.sum += a.evaluation.fun;
    agg.n += 1;
    catAgg.set(cat, agg);
  }

  // Наименее освоенные приёмы (по числу упоминаний в разборах).
  const techUses = new Map<string, number>();
  for (const a of evalAttempts) {
    for (const t of a.evaluation.techniqueUsed ?? []) techUses.set(t, (techUses.get(t) ?? 0) + 1);
  }

  const weights = candidates.map((s) => {
    let w = 1;
    const used = useCount.get(s.id) ?? 0;
    if (used === 0) w *= 1.8;
    else if (used === 1) w *= 0.85;
    else w *= 0.55;

    if (overallAvg !== null) {
      const agg = catAgg.get(s.category);
      if (agg && agg.n >= 1) {
        const catAvg = agg.sum / agg.n;
        // Подтягиваем отстающие категории и не перегружаем сильные.
        w *= clamp(1 + (overallAvg - catAvg) / 8, 0.7, 1.45);
      }
      if (overallAvg < 5.5 && s.difficulty === 3) w *= 0.55;
      if (overallAvg >= 7.5 && s.difficulty >= 2) w *= 1.25;
    }

    // Слегка повышаем шанс сетапов с редкими приёмами.
    const rareBoost = s.techniques.some((t) => (techUses.get(t) ?? 0) === 0);
    if (rareBoost) w *= 1.2;

    return w;
  });

  return weightedPick(candidates, weights);
}

// ── Статистика ──────────────────────────────────────────────────────────────

export interface DayActivity {
  key: string;
  dayStart: number;
  weekday: string;
  dayNum: number;
  isToday: boolean;
  count: number;
  avgFun: number | null;
}

export interface TechniqueStat {
  id: TechniqueId;
  name: string;
  short: string;
  uses: number;
  avgFun: number | null;
}

export interface CategoryStat {
  id: CategoryId;
  attempts: number;
  avgFun: number;
  finished: number;
}

export interface SessionSummary {
  session: TrainingSession;
  first?: Attempt;
  second?: Attempt;
  bestFun: number;
}

export interface Stats {
  totalAttempts: number;
  totalSessions: number;
  finishedSessions: number;
  avgFun: number | null;
  lastFun: number | null;
  best: { fun: number; text: string; setupId: string; attemptId: string } | null;
  avgV1: number | null;
  avgV2: number | null;
  avgDelta: number | null;
  comparedCount: number;
  improvedCount: number;
  streak: number;
  bestStreak: number;
  todayCount: number;
  subAverages: SubScores | null;
  weakestSub: { key: keyof SubScores; label: string; value: number } | null;
  techniques: TechniqueStat[];
  unusedTechniques: TechniqueStat[];
  weakTechniques: TechniqueStat[];
  categories: CategoryStat[];
  mistakes: Array<{ id: MistakeId; label: string; count: number }>;
  agreement: { agree: number; disagree: number; total: number };
  days: DayActivity[];
  history: SessionSummary[];
  tips: Array<{ title: string; text: string }>;
}

const SUB_LABELS: Record<keyof SubScores, string> = {
  fit: 'Попадание',
  twist: 'Поворот',
  craft: 'Форма',
  fresh: 'Свежесть',
  taste: 'Уместность',
};

const SUB_TECHNIQUE: Record<keyof SubScores, TechniqueId> = {
  fit: 'comeback',
  twist: 'expectation',
  craft: 'understatement',
  fresh: 'frame',
  taste: 'self_irony',
};

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function parseDayKey(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function computeStats(attempts: Attempt[], sessions: TrainingSession[], now = Date.now()): Stats {
  const sortedAttempts = [...attempts].sort((a, b) => a.createdAt - b.createdAt);
  const funValues = sortedAttempts.map((a) => a.evaluation.fun);
  const avgFun = average(funValues);

  // Лучшая попытка.
  let best: Stats['best'] = null;
  for (const a of sortedAttempts) {
    if (!best || a.evaluation.fun >= best.fun) {
      best = { fun: a.evaluation.fun, text: a.text, setupId: a.setupId, attemptId: a.id };
    }
  }

  // Сессии и сравнение попыток.
  const sessionSummaries: SessionSummary[] = sessions.map((session) => {
    const atts = [...(session.attempts ?? [])].sort((a, b) => a.round - b.round);
    const first = atts.find((a) => a.round === 1);
    const second = atts.find((a) => a.round === 2);
    const bestFun = Math.max(first?.evaluation.fun ?? 0, second?.evaluation.fun ?? 0);
    return { session, first, second, bestFun };
  });
  sessionSummaries.sort((a, b) => b.session.startedAt - a.session.startedAt);

  const both = sessionSummaries.filter((s) => s.first && s.second);
  const avgV1 = average(both.map((s) => s.first!.evaluation.fun));
  const avgV2 = average(both.map((s) => s.second!.evaluation.fun));
  const avgDelta = both.length
    ? average(both.map((s) => s.second!.evaluation.fun - s.first!.evaluation.fun))
    : null;
  const improvedCount = both.filter((s) => s.second!.evaluation.fun > s.first!.evaluation.fun).length;
  const finishedSessions = sessions.filter((s) => typeof s.completedAt === 'number').length;

  // Серии дней.
  const activeDays = new Set(sortedAttempts.map((a) => dayKey(a.createdAt)));
  const todayStart = startOfDay(now);
  const today = new Date(todayStart);
  const todayKey = dayKey(todayStart);
  let streak = 0;
  {
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!activeDays.has(todayKey)) cursor.setDate(cursor.getDate() - 1);
    while (activeDays.has(dayKey(cursor.getTime()))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }
  let bestStreak = 0;
  {
    const ordered = [...activeDays].sort();
    let run = 0;
    let prev: number | null = null;
    for (const key of ordered) {
      const ts = parseDayKey(key);
      if (prev !== null && ts - prev === 86_400_000) run += 1;
      else run = 1;
      bestStreak = Math.max(bestStreak, run);
      prev = ts;
    }
  }

  // Активность за 14 дней.
  const byDay = new Map<string, number[]>();
  for (const a of sortedAttempts) {
    const key = dayKey(a.createdAt);
    const list = byDay.get(key) ?? [];
    list.push(a.evaluation.fun);
    byDay.set(key, list);
  }
  const days: DayActivity[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = dayKey(d.getTime());
    const vals = byDay.get(key) ?? [];
    days.push({
      key,
      dayStart: d.getTime(),
      weekday: weekdayShort(d.getTime()),
      dayNum: d.getDate(),
      isToday: key === todayKey,
      count: vals.length,
      avgFun: average(vals),
    });
  }

  // Средние по подшкалам.
  let subAverages: SubScores | null = null;
  let weakestSub: Stats['weakestSub'] = null;
  if (sortedAttempts.length > 0) {
    const keys: Array<keyof SubScores> = ['fit', 'twist', 'craft', 'fresh', 'taste'];
    const sums: SubScores = { fit: 0, twist: 0, craft: 0, fresh: 0, taste: 0 };
    for (const a of sortedAttempts) {
      for (const k of keys) sums[k] += a.evaluation.scores?.[k] ?? 0;
    }
    const n = sortedAttempts.length;
    subAverages = {
      fit: round1(sums.fit / n),
      twist: round1(sums.twist / n),
      craft: round1(sums.craft / n),
      fresh: round1(sums.fresh / n),
      taste: round1(sums.taste / n),
    };
    if (sortedAttempts.length >= 3) {
      let minKey: keyof SubScores = 'twist';
      for (const k of keys) {
        if (subAverages[k] < subAverages[minKey]) minKey = k;
      }
      weakestSub = { key: minKey, label: SUB_LABELS[minKey], value: subAverages[minKey] };
    }
  }

  // Приёмы.
  const techAgg = new Map<TechniqueId, { sum: number; n: number }>();
  for (const a of sortedAttempts) {
    for (const t of a.evaluation.techniqueUsed ?? []) {
      const agg = techAgg.get(t) ?? { sum: 0, n: 0 };
      agg.sum += a.evaluation.fun;
      agg.n += 1;
      techAgg.set(t, agg);
    }
  }
  const techniques: TechniqueStat[] = TECHNIQUES.map((t) => {
    const agg = techAgg.get(t.id);
    return {
      id: t.id,
      name: t.name,
      short: t.short,
      uses: agg?.n ?? 0,
      avgFun: agg && agg.n > 0 ? round1(agg.sum / agg.n) : null,
    };
  });
  const unusedTechniques = techniques.filter((t) => t.uses === 0);
  const weakTechniques = techniques
    .filter((t) => t.uses > 0 && t.avgFun !== null)
    .sort((a, b) => (a.avgFun ?? 0) - (b.avgFun ?? 0) || b.uses - a.uses)
    .slice(0, 3);

  // Категории.
  const catAgg = new Map<CategoryId, { sum: number; n: number }>();
  for (const a of sortedAttempts) {
    const setup = SETUP_MAP[a.setupId];
    if (!setup) continue;
    const agg = catAgg.get(setup.category) ?? { sum: 0, n: 0 };
    agg.sum += a.evaluation.fun;
    agg.n += 1;
    catAgg.set(setup.category, agg);
  }
  const catFinished = new Map<CategoryId, number>();
  for (const s of sessions) {
    if (typeof s.completedAt !== 'number') continue;
    const setup = SETUP_MAP[s.setupId];
    if (!setup) continue;
    catFinished.set(setup.category, (catFinished.get(setup.category) ?? 0) + 1);
  }
  const categories: CategoryStat[] = CATEGORY_IDS.map((id) => {
    const agg = catAgg.get(id);
    return {
      id,
      attempts: agg?.n ?? 0,
      avgFun: agg && agg.n > 0 ? round1(agg.sum / agg.n) : 0,
      finished: catFinished.get(id) ?? 0,
    };
  });

  // Ошибки.
  const mistakeCount = new Map<MistakeId, number>();
  for (const a of sortedAttempts) {
    for (const m of a.evaluation.mistakes ?? []) {
      mistakeCount.set(m, (mistakeCount.get(m) ?? 0) + 1);
    }
  }
  const mistakes = [...mistakeCount.entries()]
    .map(([id, count]) => ({ id, label: MISTAKE_MAP[id]?.label ?? id, count }))
    .sort((a, b) => b.count - a.count);

  // Согласие с тренером.
  let agree = 0;
  let disagree = 0;
  for (const a of sortedAttempts) {
    if (a.feedback === 'agree') agree += 1;
    else if (a.feedback === 'disagree') disagree += 1;
  }

  // Советы.
  const tips: Array<{ title: string; text: string }> = [];
  if (sortedAttempts.length < 3) {
    tips.push({
      title: 'Разогрев',
      text: 'Сделай 3–5 подходов — и здесь появится карта твоих сильных сторон и зон роста.',
    });
  } else if (weakestSub) {
    const tech = TECHNIQUE_MAP[SUB_TECHNIQUE[weakestSub.key]];
    tips.push({
      title: `Проседает: ${weakestSub.label.toLowerCase()} (${round1(weakestSub.value)}/10)`,
      text: `Попробуй приём «${tech.name}»: ${tech.short.charAt(0).toLowerCase()}${tech.short.slice(1)}`,
    });
  }
  if (sortedAttempts.length >= 1) {
    const least = [...techniques]
      .filter((t) => t.uses === 0)
      .sort((a, b) => a.name.localeCompare(b.name));
    const pick = least.length > 0 ? least[0] : null;
    if (pick) {
      const meta = TECHNIQUE_MAP[pick.id];
      tips.push({
        title: `Не пробовал: «${meta.name}»`,
        text: `${meta.short} Например: ${meta.example}`,
      });
    } else if (mistakes.length > 0) {
      const top = mistakes[0];
      tips.push({
        title: `Чаще всего мешает: ${top.label.toLowerCase()}`,
        text: MISTAKE_MAP[top.id].hint,
      });
    }
  }

  return {
    totalAttempts: sortedAttempts.length,
    totalSessions: sessions.length,
    finishedSessions,
    avgFun: avgFun !== null ? round1(avgFun) : null,
    lastFun: sortedAttempts.length ? sortedAttempts[sortedAttempts.length - 1].evaluation.fun : null,
    best,
    avgV1: avgV1 !== null ? round1(avgV1) : null,
    avgV2: avgV2 !== null ? round1(avgV2) : null,
    avgDelta: avgDelta !== null ? round1(avgDelta) : null,
    comparedCount: both.length,
    improvedCount,
    streak,
    bestStreak,
    todayCount: byDay.get(todayKey)?.length ?? 0,
    subAverages,
    weakestSub,
    techniques,
    unusedTechniques,
    weakTechniques,
    categories,
    mistakes,
    agreement: { agree, disagree, total: agree + disagree },
    days,
    history: sessionSummaries,
    tips,
  };
}

export function sessionHasData(session: TrainingSession): boolean {
  return session.attempts.length > 0;
}
