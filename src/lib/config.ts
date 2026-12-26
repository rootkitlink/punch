import type { ProviderConfig, ProviderId, Settings } from '../types';
import { isValidHttpUrl, mixedContentWarning, normalizeBaseUrl } from './llm';

export interface ProviderPreset {
  id: ProviderId;
  name: string;
  badge?: string;
  tagline: string;
  baseUrl: string;
  defaultModel: string;
  modelPlaceholder: string;
  keyRequired: boolean;
  keyLabel?: string;
  keyUrl?: string;
  steps: string[];
  note?: string;
}

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';
const DEEPSEEK_BASE = 'https://api.deepseek.com/v1';

export const PROVIDER_ORDER: ProviderId[] = ['gemini', 'openrouter', 'deepseek', 'custom', 'demo'];

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    badge: 'бесплатно',
    tagline: 'Бесплатный ключ за пару минут, щедрый бесплатный тариф',
    baseUrl: GEMINI_BASE,
    defaultModel: 'gemini-3.5-flash-lite',
    modelPlaceholder: 'например, gemini-3.5-flash-lite',
    keyRequired: true,
    keyLabel: 'Открыть Google AI Studio',
    keyUrl: 'https://aistudio.google.com/apikey',
    steps: [
      'Открой Google AI Studio (aistudio.google.com/apikey) и войди в Google-аккаунт. Из России может понадобиться VPN.',
      'Нажми «Create API key» и скопируй ключ.',
      'Вставь ключ в поле ниже и нажми «Проверить подключение».',
      'Если модель не отвечает, нажми «Загрузить модели» и выбери другую — например, gemini-3.8-flash или gemini-helium.',
    ],
    note: 'На бесплатном тарифе Google может использовать запросы для улучшения своих сервисов. Лимиты бесплатного тарифа смотри в AI Studio. Запросы идут напрямую из браузера — CORS поддерживается.',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    badge: 'есть бесплатные модели',
    tagline: 'Сотни моделей по одному ключу, часть — бесплатные',
    baseUrl: OPENROUTER_BASE,
    defaultModel: '',
    modelPlaceholder: 'выбери из списка или впиши id модели',
    keyRequired: true,
    keyLabel: 'Открыть OpenRouter',
    keyUrl: 'https://openrouter.ai/settings/keys',
    steps: [
      'Зарегистрируйся на openrouter.ai — для бесплатных моделей карта не нужна.',
      'Создай ключ в разделе Keys и скопируй его.',
      'Вставь ключ, нажми «Загрузить модели» и выбери модель с пометкой «бесплатная» (обычно её id заканчивается на :free).',
      'Нажми «Проверить подключение».',
    ],
    note: 'У бесплатных моделей бывают очереди и суточные лимиты. Если OpenRouter не открывается из твоего региона, попробуй Google Gemini.',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek API',
    badge: 'дёшево',
    tagline: 'Официальный API DeepSeek: платный, но очень недорогой',
    baseUrl: DEEPSEEK_BASE,
    defaultModel: 'deepseek-chat',
    modelPlaceholder: 'например, deepseek-chat',
    keyRequired: true,
    keyLabel: 'Открыть DeepSeek Platform',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    steps: [
      'Пополни баланс на platform.deepseek.com — пары долларов хватит на сотни разборов.',
      'Создай API-ключ и скопируй его.',
      'Вставь ключ и нажми «Проверить подключение». Если id модели изменился, нажми «Загрузить модели».',
    ],
    note: 'Бесплатных моделей здесь нет, но один разбор стоит доли цента. Запасной вариант, если бесплатные сервисы недоступны.',
  },
  custom: {
    id: 'custom',
    name: 'Свой API',
    tagline: 'Любой OpenAI-совместимый сервер',
    baseUrl: '',
    defaultModel: '',
    modelPlaceholder: 'id модели у твоего провайдера',
    keyRequired: false,
    steps: [
      'Укажи Base URL вида https://host/v1 (без /chat/completions).',
      'Впиши id модели.',
      'Ключ можно не указывать, если сервер его не требует (например, локальный Ollama или LM Studio).',
      'Сервер должен разрешать запросы из браузера (CORS).',
    ],
    note: 'Подойдёт прокси на YandexGPT, GigaChat, корпоративный шлюз или собственный сервер. На GitHub Pages (HTTPS) браузер не пустит запрос к http:// кроме localhost.',
  },
  demo: {
    id: 'demo',
    name: 'Демо-режим',
    badge: 'без ключа',
    tagline: 'Посмотреть интерфейс и цикл тренировки без ИИ',
    baseUrl: '',
    defaultModel: 'demo',
    modelPlaceholder: 'demo',
    keyRequired: false,
    steps: [
      'В демо-режиме разборы показывает не ИИ, а заранее заготовленный сценарий на пяти сетапах.',
      'Он нужен, чтобы познакомиться с интерфейсом и понять цикл «ответ → разбор → дожми».',
      'Для настоящих оценок выбери провайдера с ИИ и вставь бесплатный ключ.',
    ],
    note: 'Демо-оценки не зависят от твоего текста.',
  },
};

function presetConfig(id: ProviderId): ProviderConfig {
  const p = PROVIDER_PRESETS[id];
  return { baseUrl: p.baseUrl, apiKey: '', model: p.defaultModel };
}

export function defaultSettings(): Settings {
  return {
    providerId: 'gemini',
    providers: {
      gemini: presetConfig('gemini'),
      openrouter: presetConfig('openrouter'),
      deepseek: presetConfig('deepseek'),
      custom: presetConfig('custom'),
      demo: presetConfig('demo'),
    },
    spice: 1,
    compare: true,
  };
}

const STORAGE_KEY = 'punch.settings.v1';

export function loadSettings(): Settings {
  const base = defaultSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Settings> | null;
    if (!parsed || typeof parsed !== 'object') return base;
    const providerId: ProviderId =
      typeof parsed.providerId === 'string' && PROVIDER_ORDER.includes(parsed.providerId as ProviderId)
        ? (parsed.providerId as ProviderId)
        : base.providerId;
    const providers = { ...base.providers };
    for (const id of PROVIDER_ORDER) {
      const incoming = (parsed.providers as Record<string, Partial<ProviderConfig>> | undefined)?.[id];
      if (incoming && typeof incoming === 'object') {
        providers[id] = {
          baseUrl: typeof incoming.baseUrl === 'string' ? incoming.baseUrl : providers[id].baseUrl,
          apiKey: typeof incoming.apiKey === 'string' ? incoming.apiKey : providers[id].apiKey,
          model: typeof incoming.model === 'string' ? incoming.model : providers[id].model,
        };
      }
    }
    return {
      providerId,
      providers,
      spice: parsed.spice === 0 ? 0 : 1,
      compare: parsed.compare !== false,
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* приватный режим или переполненное хранилище — просто не сохраняем */
  }
}

export function getActiveConfig(settings: Settings): ProviderConfig {
  return settings.providers[settings.providerId] ?? presetConfig(settings.providerId);
}

/** Проверка, что настройки готовы к вызову ИИ. Возвращает текст проблемы или null. */
export function configIssue(settings: Settings): string | null {
  if (settings.providerId === 'demo') return null;
  const preset = PROVIDER_PRESETS[settings.providerId];
  const cfg = getActiveConfig(settings);
  const base = normalizeBaseUrl(cfg.baseUrl);
  if (!base) return 'Укажи Base URL провайдера в настройках.';
  if (!isValidHttpUrl(base)) return 'Base URL выглядит некорректно. Нужен адрес вида https://host/v1.';
  const mixed = mixedContentWarning(base);
  if (mixed) return mixed;
  if (!cfg.model.trim()) return 'Выбери модель в настройках.';
  if (preset.keyRequired && !cfg.apiKey.trim()) return 'Вставь API-ключ в настройках.';
  return null;
}

export function isConfigured(settings: Settings): boolean {
  return configIssue(settings) === null;
}

export function activeModelLabel(settings: Settings): string {
  if (settings.providerId === 'demo') return 'демо';
  return getActiveConfig(settings).model.trim() || 'модель не выбрана';
}
