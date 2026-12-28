import { PROVIDER_ORDER, defaultSettings } from './config';
import type { Attempt, ProviderId, SavedJoke, Settings, TrainingSession } from '../types';

const ONBOARDING_KEY = 'punch.onboarding.v1';
const FILTER_KEY = 'punch.filter.v1';

export function isOnboarded(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOnboarded(value: boolean): void {
  try {
    if (value) localStorage.setItem(ONBOARDING_KEY, '1');
    else localStorage.removeItem(ONBOARDING_KEY);
  } catch {
    /* ignore */
  }
}

export function loadCategoryFilter(): string {
  try {
    return localStorage.getItem(FILTER_KEY) ?? 'all';
  } catch {
    return 'all';
  }
}

export function saveCategoryFilter(value: string): void {
  try {
    localStorage.setItem(FILTER_KEY, value);
  } catch {
    /* ignore */
  }
}

// ── Экспорт / импорт ────────────────────────────────────────────────────────

export const EXPORT_APP = 'punch-trainer';
export const EXPORT_VERSION = 1;

export interface ExportSettings {
  providerId: ProviderId;
  spice: 0 | 1;
  compare: boolean;
  providers: Record<ProviderId, { baseUrl: string; model: string }>;
}

export interface ExportFile {
  app: typeof EXPORT_APP;
  exportVersion: number;
  exportedAt: string;
  settings: ExportSettings;
  sessions: TrainingSession[];
  attempts: Attempt[];
  jokes: SavedJoke[];
}

/** Экспорт без API-ключей: ключи никогда не покидают браузер вместе с файлом. */
export function buildExport(settings: Settings, data: { sessions: TrainingSession[]; attempts: Attempt[]; jokes: SavedJoke[] }): ExportFile {
  const providers = {} as ExportSettings['providers'];
  for (const id of PROVIDER_ORDER) {
    const cfg = settings.providers[id];
    providers[id] = { baseUrl: cfg.baseUrl, model: cfg.model };
  }
  return {
    app: EXPORT_APP,
    exportVersion: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    settings: {
      providerId: settings.providerId,
      spice: settings.spice,
      compare: settings.compare,
      providers,
    },
    sessions: data.sessions,
    attempts: data.attempts,
    jokes: data.jokes,
  };
}

export interface ParsedImport {
  settings: Settings;
  sessions: TrainingSession[];
  attempts: Attempt[];
  jokes: SavedJoke[];
  counts: { sessions: number; attempts: number; jokes: number };
}

function isObj(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Разбирает и проверяет файл импорта. Ключи из текущих настроек сохраняются,
 * если в файле их нет (а их там нет всегда — экспорт их не содержит).
 */
export function parseImport(text: string, currentSettings: Settings): ParsedImport {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Файл не похож на JSON. Выбери файл, сохранённый кнопкой «Экспорт».');
  }
  if (!isObj(raw) || raw.app !== EXPORT_APP) {
    throw new Error('Это не файл «Панча». Выбери файл, сохранённый кнопкой «Экспорт».');
  }
  if (typeof raw.exportVersion !== 'number' || raw.exportVersion > EXPORT_VERSION) {
    throw new Error('Файл создан более новой версией приложения. Обнови страницу и попробуй снова.');
  }

  const attemptsIn = Array.isArray(raw.attempts) ? raw.attempts : [];
  const sessionsIn = Array.isArray(raw.sessions) ? raw.sessions : [];
  const jokesIn = Array.isArray(raw.jokes) ? raw.jokes : [];

  const attempts: Attempt[] = [];
  for (const item of attemptsIn) {
    if (
      isObj(item) &&
      typeof item.id === 'string' &&
      typeof item.sessionId === 'string' &&
      typeof item.setupId === 'string' &&
      typeof item.text === 'string' &&
      (item.round === 1 || item.round === 2) &&
      typeof item.createdAt === 'number' &&
      isObj(item.evaluation) &&
      typeof item.evaluation.fun === 'number'
    ) {
      attempts.push(item as unknown as Attempt);
    }
  }

  const sessions: TrainingSession[] = [];
  for (const item of sessionsIn) {
    if (isObj(item) && typeof item.id === 'string' && typeof item.setupId === 'string' && typeof item.startedAt === 'number') {
      sessions.push({
        ...(item as unknown as TrainingSession),
        attempts: Array.isArray(item.attempts) ? (item.attempts as unknown as Attempt[]) : [],
      });
    }
  }

  const jokes: SavedJoke[] = [];
  for (const item of jokesIn) {
    if (
      isObj(item) &&
      typeof item.id === 'string' &&
      typeof item.text === 'string' &&
      typeof item.setupId === 'string' &&
      typeof item.createdAt === 'number'
    ) {
      jokes.push({
        ...(item as unknown as SavedJoke),
        source: item.source === 'mine' ? 'mine' : item.source === 'reply' ? 'reply' : 'variant',
        technique: typeof item.technique === 'string' ? (item.technique as SavedJoke['technique']) : null,
        phrase: typeof item.phrase === 'string' && item.phrase.trim() ? item.phrase : undefined,
      });
    }
  }

  // Настройки: берём из файла, но ключи оставляем текущие.
  const base = defaultSettings();
  const nextSettings: Settings = {
    ...currentSettings,
    spice: currentSettings.spice,
    compare: currentSettings.compare,
    providers: { ...currentSettings.providers },
  };
  if (isObj(raw.settings)) {
    const s = raw.settings;
    const pid = s.providerId;
    if (typeof pid === 'string' && PROVIDER_ORDER.includes(pid as ProviderId)) {
      nextSettings.providerId = pid as ProviderId;
    }
    nextSettings.spice = s.spice === 0 ? 0 : 1;
    nextSettings.compare = s.compare !== false;
    if (isObj(s.providers)) {
      for (const id of PROVIDER_ORDER) {
        const incoming = (s.providers as Record<string, unknown>)[id];
        if (!isObj(incoming)) continue;
        nextSettings.providers[id] = {
          baseUrl: typeof incoming.baseUrl === 'string' ? incoming.baseUrl : base.providers[id].baseUrl,
          model: typeof incoming.model === 'string' ? incoming.model : base.providers[id].model,
          apiKey: currentSettings.providers[id].apiKey,
        };
      }
    }
  }

  return {
    settings: nextSettings,
    sessions,
    attempts,
    jokes,
    counts: { sessions: sessions.length, attempts: attempts.length, jokes: jokes.length },
  };
}

export function exportFilename(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `punch-backup-${y}-${m}-${d}.json`;
}
