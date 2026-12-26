import type { ProviderId } from '../types';

export type LlmErrorKind =
  | 'config'
  | 'auth'
  | 'billing'
  | 'rate'
  | 'model'
  | 'network'
  | 'server'
  | 'timeout'
  | 'aborted'
  | 'format'
  | 'unknown';

export class LlmError extends Error {
  kind: LlmErrorKind;
  status?: number;
  hint?: string;
  detail?: string;

  constructor(kind: LlmErrorKind, message: string, opts?: { status?: number; hint?: string; detail?: string }) {
    super(message);
    this.name = 'LlmError';
    this.kind = kind;
    this.status = opts?.status;
    this.hint = opts?.hint;
    this.detail = opts?.detail;
  }
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  providerId?: ProviderId;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ChatResult {
  text: string;
  latencyMs: number;
}

/** Приводит Base URL к виду https://host/v1 (без /chat/completions и хвостового слэша). */
export function normalizeBaseUrl(raw: string): string {
  let url = raw.trim().replace(/\/+$/, '');
  url = url.replace(/\/chat\/completions$/i, '');
  url = url.replace(/\/+$/, '');
  return url;
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Предупреждение о mixed content: страница на HTTPS не сможет вызвать HTTP-эндпоинт (кроме localhost). */
export function mixedContentWarning(baseUrl: string): string | null {
  if (typeof location === 'undefined' || location.protocol !== 'https:') return null;
  try {
    const u = new URL(baseUrl);
    if (u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') return null;
    return 'Сайт открыт по HTTPS, поэтому браузер заблокирует запрос к HTTP-адресу. Используй https:// или localhost.';
  } catch {
    return null;
  }
}

class JsonModeUnsupported extends Error {}

function readErrorText(raw: string, json: unknown): string {
  if (json && typeof json === 'object') {
    const obj = json as Record<string, unknown>;
    const err = obj.error;
    if (typeof err === 'string') return err;
    if (err && typeof err === 'object') {
      const e = err as Record<string, unknown>;
      const msg = e.message ?? e.msg ?? e.detail;
      if (typeof msg === 'string' && msg.trim()) return msg;
      try {
        return JSON.stringify(err);
      } catch {
        /* ignore */
      }
    }
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
    if (typeof obj.detail === 'string') return obj.detail;
  }
  return raw.trim().slice(0, 500);
}

function mapHttpError(status: number, errText: string, providerId?: ProviderId, retryAfter?: string | null): LlmError {
  const detail = errText.slice(0, 500);
  if (status === 401) {
    return new LlmError('auth', 'Ключ не подошёл (401). Проверь, что скопировал его целиком и без пробелов.', {
      status,
      hint: 'Если ключ новый, подожди минуту: иногда он активируется не сразу.',
      detail,
    });
  }
  if (status === 402) {
    return new LlmError('billing', 'У провайдера закончились средства или лимит тарифа (402).', {
      status,
      hint: 'Выбери бесплатную модель или другого провайдера в настройках.',
      detail,
    });
  }
  if (status === 403) {
    const region = /region|country|location|territor|unsupported/i.test(errText);
    return new LlmError(
      'auth',
      region
        ? 'Провайдер недоступен из твоего региона (403).'
        : 'Доступ запрещён (403). Возможно, ключ не имеет прав на эту модель или запросы из браузера запрещены.',
      {
        status,
        hint: region ? 'Попробуй другого провайдера или включи VPN.' : 'Проверь ключ и выбранную модель.',
        detail,
      },
    );
  }
  if (status === 404) {
    return new LlmError('model', 'Модель или адрес API не найдены (404).', {
      status,
      hint: 'Проверь Base URL и id модели. Список моделей можно загрузить в настройках.',
      detail,
    });
  }
  if (status === 429) {
    const ra = retryAfter ? ` Повтори попытку через ${retryAfter} с.` : ' Подожди минуту и попробуй снова.';
    const freeLimit = /free|бесплат/i.test(errText); // частый случай у бесплатных моделей
    return new LlmError(
      'rate',
      `Лимит запросов исчерпан (429).${ra}`,
      {
        status,
        hint:
          providerId === 'openrouter' || freeLimit
            ? 'У бесплатных моделей бывают суточные лимиты. Можно выбрать другую модель или вернуться позже.'
            : 'Можно выбрать модель с большим лимитом или вернуться позже.',
        detail,
      },
    );
  }
  if (status >= 500) {
    return new LlmError('server', `Сервис ИИ временно недоступен (${status}). Попробуй ещё раз через минуту.`, {
      status,
      detail,
    });
  }
  return new LlmError('unknown', `Сервис ИИ вернул ошибку ${status}.`, { status, detail });
}

function extractContent(json: unknown): { text: string; finishReason?: string } {
  if (!json || typeof json !== 'object') {
    throw new LlmError('format', 'Сервис ИИ вернул пустой ответ. Попробуй ещё раз.');
  }
  const data = json as Record<string, unknown>;
  const choices = data.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new LlmError('format', 'В ответе ИИ нет ни одного варианта ответа. Попробуй ещё раз.');
  }
  const choice = choices[0] as Record<string, unknown>;
  const message = (choice.message ?? {}) as Record<string, unknown>;
  const content = message.content;

  let text = '';
  if (typeof content === 'string') {
    text = content;
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') {
          const p = part as Record<string, unknown>;
          const value = p.text ?? p.content ?? '';
          return typeof value === 'string' ? value : '';
        }
        return '';
      })
      .join('');
  }

  const finishReason = typeof choice.finish_reason === 'string' ? choice.finish_reason : undefined;
  return { text: text.trim(), finishReason };
}

async function requestOnce(options: ChatOptions, jsonMode: boolean): Promise<ChatResult> {
  const base = normalizeBaseUrl(options.baseUrl);
  if (!isValidHttpUrl(base)) {
    throw new LlmError('config', 'Base URL указан неверно. Нужен адрес вида https://host/v1.');
  }
  if (!options.model.trim()) {
    throw new LlmError('config', 'Не указана модель. Выбери её в настройках.');
  }

  const url = `${base}/chat/completions`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const key = options.apiKey.trim();
  if (key) headers.Authorization = `Bearer ${key}`;

  const body: Record<string, unknown> = {
    model: options.model.trim(),
    messages: options.messages,
    temperature: options.temperature ?? 0.3,
    max_tokens: options.maxTokens ?? 1500,
    stream: false,
  };
  if (jsonMode) body.response_format = { type: 'json_object' };

  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = options.timeoutMs ?? 90_000;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const external = options.signal;
  const onAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onAbort, { once: true });
  }

  const startedAt = performance.now();
  let response: Response;
  let raw = '';
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
      mode: 'cors',
    });
    raw = await response.text();
  } catch (error) {
    if (external?.aborted) {
      throw new LlmError('aborted', 'Запрос отменён.');
    }
    if (timedOut) {
      throw new LlmError('timeout', 'ИИ-тренер не ответил вовремя. Попробуй ещё раз — иногда модель просто задумывается.', {
        hint: 'Если это повторяется, выбери модель побыстрее или другого провайдера.',
      });
    }
    throw new LlmError('network', 'Не удалось связаться с сервисом ИИ.', {
      hint: 'Проверь интернет и Base URL. Возможно, провайдер блокирует запросы из браузера (CORS) или из твоего региона.',
      detail: error instanceof Error ? error.message : String(error),
    });
  } finally {
    clearTimeout(timer);
    external?.removeEventListener('abort', onAbort);
  }

  let parsed: unknown = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errText = readErrorText(raw, parsed);
    if (jsonMode && (response.status === 400 || response.status === 422) && /response_format|json_object|json mode|response format|structured/i.test(errText)) {
      throw new JsonModeUnsupported(errText);
    }
    throw mapHttpError(response.status, errText, options.providerId, response.headers.get('retry-after'));
  }

  if (parsed === null) {
    throw new LlmError('format', 'Сервис ИИ вернул ответ, который не удалось прочитать. Попробуй ещё раз.', {
      detail: raw.slice(0, 300),
    });
  }

  const data = parsed as Record<string, unknown>;
  if (data.error) {
    const errText = readErrorText(raw, parsed);
    throw new LlmError('server', `Сервис ИИ сообщил об ошибке: ${errText.slice(0, 200)}`, { detail: errText });
  }

  const { text, finishReason } = extractContent(parsed);
  if (!text) {
    if (finishReason === 'length' || finishReason === 'max_tokens') {
      throw new LlmError('format', 'Ответ модели обрезался по лимиту токенов. Попробуй ещё раз или выбери модель без долгих размышлений.', {
        hint: 'У reasoning-моделей много токенов уходит на размышления. Flash-Lite или другая лёгкая модель отвечает быстрее.',
      });
    }
    throw new LlmError('format', 'ИИ вернул пустой ответ. Попробуй ещё раз или выбери другую модель.');
  }

  return { text, latencyMs: Math.round(performance.now() - startedAt) };
}

/** Один вызов чата. Если провайдер не поддерживает response_format — автоматически повторяет без него. */
export async function chatCompletion(options: ChatOptions): Promise<ChatResult> {
  if (options.json) {
    try {
      return await requestOnce(options, true);
    } catch (error) {
      if (error instanceof JsonModeUnsupported) {
        return await requestOnce(options, false);
      }
      throw error;
    }
  }
  return requestOnce(options, false);
}

/** Достаёт первый сбалансированный JSON-объект из текста (в т.ч. из ```json ... ```). */
export function extractJsonObject(raw: string): unknown {
  let text = raw.replace(/^\uFEFF/, '').trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const start = text.indexOf('{');
  if (start === -1) {
    throw new LlmError('format', 'ИИ ответил не в формате JSON. Попробуй ещё раз.');
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  const candidate = end !== -1 ? text.slice(start, end + 1) : text.slice(start);
  try {
    return JSON.parse(candidate);
  } catch {
    /* попробуем убрать висячие запятые */
  }
  try {
    return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'));
  } catch {
    throw new LlmError('format', 'Не получилось разобрать JSON от ИИ. Попробуй ещё раз.', {
      detail: candidate.slice(0, 300),
    });
  }
}

/** Понятный текст ошибки для пользователя. */
export function describeLlmError(error: unknown): { message: string; hint?: string } {
  if (error instanceof LlmError) return { message: error.message, hint: error.hint };
  if (error instanceof DOMException && error.name === 'AbortError') {
    return { message: 'Запрос отменён.' };
  }
  return { message: error instanceof Error ? error.message : 'Что-то пошло не так. Попробуй ещё раз.' };
}
