import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  BrandMark,
  IconArrowRight,
  IconBookmark,
  IconBulb,
  IconCopy,
  IconInfo,
  IconLayers,
  IconRefresh,
  IconSliders,
} from '../components/Icons';
import { REPLY_TONES, REPLY_TONE_MAP } from '../data/tones';
import { TECHNIQUE_MAP } from '../data/techniques';
import { DEMO_REPLY_PHRASE, demoReplies } from '../lib/demo';
import { REPLY_COUNT, generateReplies } from '../lib/evaluator';
import { LlmError, describeLlmError } from '../lib/llm';
import { copyText, plural, sleep, uid } from '../lib/utils';
import type { ReplyTone, SavedJoke, Settings, WittyReply } from '../types';

interface RepliesScreenProps {
  settings: Settings;
  configured: boolean;
  onOpenSettings: () => void;
  onEnableDemo: () => void;
  isJokeSaved: (text: string) => boolean;
  onSaveJoke: (joke: SavedJoke) => void;
}

type Status = 'idle' | 'loading' | 'done';

interface UiError {
  message: string;
  hint?: string;
}

const EXAMPLES = [
  'Я решил начать бегать',
  'Начальник: зайди ко мне после планёрки',
  'Ты где? Мы уже сели за стол',
  'Мне кажется, ты поправился',
];

const LOADING_MESSAGES = [
  'Придумываю десять разных углов…',
  'Подбираю приёмы и повороты…',
  'Отсеиваю банальности…',
  'Шлифую формулировки…',
];

const DEMO_LOADING = ['Демо-режим: показываю заготовленные ответы…', 'Ещё пара секунд…'];

function normPhrase(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`.,!?…;:—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function growTextarea(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(260, Math.max(96, el.scrollHeight))}px`;
}

export function RepliesScreen({
  settings,
  configured,
  onOpenSettings,
  onEnableDemo,
  isJokeSaved,
  onSaveJoke,
}: RepliesScreenProps) {
  const isDemo = settings.providerId === 'demo';

  const [phrase, setPhrase] = useState(() => (settings.providerId === 'demo' ? DEMO_REPLY_PHRASE : ''));
  const [tone, setTone] = useState<ReplyTone>('any');
  const [status, setStatus] = useState<Status>('idle');
  const [replies, setReplies] = useState<WittyReply[]>([]);
  const [resultPhrase, setResultPhrase] = useState('');
  const [resultDemo, setResultDemo] = useState(false);
  const [error, setError] = useState<UiError | null>(null);
  const [demoNotice, setDemoNotice] = useState(false);
  const [loadingIdx, setLoadingIdx] = useState(0);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const loading = status === 'loading';

  // В демо-режиме подставляем пример, если поле пустое.
  useEffect(() => {
    setDemoNotice(false);
    setError(null);
    if (isDemo) {
      setPhrase((prev) => (prev.trim() === '' ? DEMO_REPLY_PHRASE : prev));
    }
  }, [isDemo]);

  // Ротация фраз в лоадере.
  useEffect(() => {
    if (!loading) return;
    setLoadingIdx(0);
    const id = window.setInterval(() => setLoadingIdx((i) => i + 1), 2300);
    return () => window.clearInterval(id);
  }, [loading]);

  // Отмена запроса и таймера копирования при размонтировании.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const flashCopy = (value: number | 'all') => {
    setCopiedAll(value === 'all');
    setCopiedIdx(typeof value === 'number' ? value : null);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setCopiedAll(false);
      setCopiedIdx(null);
    }, 1600);
  };

  const run = async () => {
    const text = phrase.trim();
    if (text.length < 2 || !configured || status === 'loading') return;

    setError(null);
    setDemoNotice(false);

    if (isDemo) {
      if (normPhrase(text) !== normPhrase(DEMO_REPLY_PHRASE)) {
        setDemoNotice(true);
        // Подсказка показывается под формой — если пользователь был внизу у результатов, прокручиваем к ней.
        window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        return;
      }
      const hadReplies = replies.length > 0;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus('loading');
      try {
        await sleep(900, controller.signal);
        if (controller.signal.aborted) {
          if (abortRef.current === controller) setStatus(hadReplies ? 'done' : 'idle');
          return;
        }
        setReplies(demoReplies());
        setResultPhrase(text);
        setResultDemo(true);
        setStatus('done');
        window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      } catch {
        // Статус возвращаем только если этот запрос всё ещё актуален (не отменён новым запуском).
        if (abortRef.current === controller) setStatus(hadReplies ? 'done' : 'idle');
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
      return;
    }

    const hadReplies = replies.length > 0;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('loading');
    try {
      const list = await generateReplies({ phrase: text, tone, settings, signal: controller.signal });
      if (controller.signal.aborted) {
        if (abortRef.current === controller) setStatus(hadReplies ? 'done' : 'idle');
        return;
      }
      setReplies(list);
      setResultPhrase(text);
      setResultDemo(false);
      setStatus('done');
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch (err) {
      // Если пользователь уже запустил новый запрос, старый не должен трогать состояние.
      if (abortRef.current !== controller) return;
      const aborted =
        controller.signal.aborted ||
        (err instanceof LlmError && err.kind === 'aborted') ||
        (err instanceof DOMException && err.name === 'AbortError');
      if (aborted) {
        setStatus(hadReplies ? 'done' : 'idle');
        return;
      }
      const described = describeLlmError(err);
      setError({ message: described.message, hint: described.hint });
      setStatus(hadReplies ? 'done' : 'idle');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const cancelLoading = () => {
    abortRef.current?.abort();
  };

  const applyExample = (value: string) => {
    setPhrase(value);
    setDemoNotice(false);
    requestAnimationFrame(() => growTextarea(taRef.current));
  };

  const editPhrase = () => {
    abortRef.current?.abort();
    setStatus('idle');
    setReplies([]);
    setResultPhrase('');
    setError(null);
    setDemoNotice(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => taRef.current?.focus(), 250);
  };

  const copyAll = async () => {
    if (replies.length === 0) return;
    const ok = await copyText(replies.map((reply, index) => `${index + 1}. ${reply.text}`).join('\n'));
    if (ok) flashCopy('all');
  };

  const copyOne = async (index: number, text: string) => {
    const ok = await copyText(text);
    if (ok) flashCopy(index);
  };

  const saveReply = (reply: WittyReply) => {
    onSaveJoke({
      id: uid('joke'),
      text: reply.text,
      setupId: '',
      phrase: resultPhrase || phrase.trim(),
      source: 'reply',
      technique: reply.technique,
      techniqueLabel: reply.techniqueLabel,
      why: reply.why || undefined,
      createdAt: Date.now(),
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run();
  };

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void run();
    }
  };

  const textLen = phrase.trim().length;
  const canSubmit = configured && textLen >= 2 && !loading;
  const messages = isDemo ? DEMO_LOADING : LOADING_MESSAGES;
  const loadingTitle = messages[loadingIdx % messages.length];
  const toneMeta = REPLY_TONE_MAP[tone];

  return (
    <div className="screen replies-screen">
      <div className="page-head">
        <h1 className="page-title">Ответы на фразу</h1>
        <p className="page-lead">
          Введи фразу — реплику, сообщение или тему — и получи 10 разных остроумных ответов с юмором. Каждый с
          приёмом и коротким пояснением, почему это смешно.
        </p>
      </div>

      {!configured && !isDemo && (
        <div className="banner" role="note">
          <div className="banner-icon">
            <IconInfo size={20} />
          </div>
          <div className="banner-body">
            <strong>ИИ пока не подключён</strong>
            <p>Вставь бесплатный ключ Gemini в настройках — или включи демо-режим, чтобы посмотреть заготовленные ответы.</p>
            <div className="banner-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenSettings}>
                Настроить
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onEnableDemo}>
                Включить демо
              </button>
            </div>
          </div>
        </div>
      )}

      {isDemo && (
        <div className="demo-strip">
          <span className="demo-dot" />
          <span>
            Демо-режим: 10 заготовленных ответов на фразу «{DEMO_REPLY_PHRASE}». ИИ выключен.
          </span>
          <button type="button" className="link-btn" onClick={onOpenSettings}>
            Подключить ИИ
          </button>
        </div>
      )}

      <form className="panel phrase-form" ref={formRef} onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="reply-phrase">
          Твоя фраза
        </label>
        <textarea
          id="reply-phrase"
          ref={taRef}
          className="textarea"
          value={phrase}
          onChange={(e) => {
            setPhrase(e.target.value);
            setDemoNotice(false);
            growTextarea(e.currentTarget);
          }}
          onKeyDown={handleKey}
          placeholder="Например: «Я решил начать бегать» или сообщение, на которое не знаешь, что ответить…"
          rows={3}
          maxLength={500}
          autoCapitalize="sentences"
          spellCheck
        />
        <div className="form-foot">
          <span className="form-meta">
            {textLen > 0
              ? `${textLen} ${plural(textLen, 'знак', 'знака', 'знаков')}`
              : 'Короткая фраза — тоже фраза'}
          </span>
          <span className="kbd-hint">Ctrl + Enter</span>
        </div>

        <div className="tone-picker">
          <span className="field-label" id="tone-label">
            Тон ответов
          </span>
          <div className="tone-chips" role="group" aria-labelledby="tone-label">
            {REPLY_TONES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chip-filter ${tone === item.id ? 'is-active' : ''}`}
                aria-pressed={tone === item.id}
                title={item.hint}
                onClick={() => setTone(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="tone-hint">{toneMeta.hint}</p>
        </div>

        {!isDemo && (
          <div className="examples-row">
            <span className="examples-label">Примеры</span>
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                className="example-chip"
                onClick={() => applyExample(example)}
              >
                {example}
              </button>
            ))}
          </div>
        )}

        {!configured && !isDemo && (
          <p className="form-note">Чтобы придумать ответы, подключи ИИ или включи демо-режим.</p>
        )}

        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!canSubmit}>
          {loading ? 'Придумываю ответы…' : `Придумать ${REPLY_COUNT} ответов`} <IconArrowRight size={19} />
        </button>
      </form>

      {demoNotice && !loading && (
        <div className="hint-box" role="note">
          <div className="hint-label">
            <IconBulb size={15} /> Демо-режим
          </div>
          <p className="hint-text">
            ИИ выключен, поэтому здесь работает только заготовленный пример «{DEMO_REPLY_PHRASE}». Чтобы получать
            ответы на свои фразы, подключи ИИ.
          </p>
          <div className="error-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => applyExample(DEMO_REPLY_PHRASE)}
            >
              Подставить пример
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
              <IconSliders size={15} /> Подключить ИИ
            </button>
          </div>
        </div>
      )}

      {error && !loading && (
        <div className="error-card" role="alert">
          <strong>{error.message}</strong>
          {error.hint && <p>{error.hint}</p>}
          <div className="error-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void run()}>
              <IconRefresh size={15} /> Повторить
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
              <IconSliders size={15} /> Настройки
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div className="loading-card" role="status" aria-live="polite">
          <div className="loading-burst">
            <BrandMark size={54} />
          </div>
          <div className="loading-title">{loadingTitle}</div>
          <div className="loading-sub">
            {isDemo ? 'Демо-ответы появятся через пару секунд' : 'Обычно занимает 5–20 секунд'}
          </div>
          <div className="skeleton-lines" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={cancelLoading}>
            Отменить
          </button>
        </div>
      )}

      {status === 'done' && replies.length > 0 && (
        <div className="result-zone" ref={resultRef}>
          <div className="setup-recap">
            <span className="recap-tag">Фраза</span>
            <p>{resultPhrase}</p>
          </div>

          <div className="replies-head-row">
            <div className="section-head">
              <div className="replies-title-line">
                <h2 className="section-title">
                  {replies.length} {plural(replies.length, 'остроумный ответ', 'остроумных ответа', 'остроумных ответов')}
                </h2>
                {resultDemo && <span className="note-chip">демо-ответы</span>}
              </div>
              <p className="section-sub">
                Выбери, что заходит: скопируй реплику или сохрани в копилку. В чипе — приём, который делает её смешной.
              </p>
            </div>
            <button type="button" className="chip-btn" onClick={() => void copyAll()}>
              <IconCopy size={15} /> {copiedAll ? 'Скопировано' : 'Скопировать все'}
            </button>
          </div>

          <div className="replies-list">
            {replies.map((reply, index) => {
              const saved = isJokeSaved(reply.text);
              const techniqueName = reply.technique
                ? TECHNIQUE_MAP[reply.technique]?.name
                : reply.techniqueLabel || null;
              return (
                <article className="reply-card" key={`${index}-${reply.text.slice(0, 24)}`}>
                  <div className="reply-top">
                    <span className="reply-num">{String(index + 1).padStart(2, '0')}</span>
                    {techniqueName && (
                      <span className="chip chip-yellow">
                        <IconLayers size={13} /> {techniqueName}
                      </span>
                    )}
                  </div>
                  <p className="reply-text">{reply.text}</p>
                  {reply.why && <p className="reply-why">{reply.why}</p>}
                  <div className="reply-actions">
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => void copyOne(index, reply.text)}
                    >
                      <IconCopy size={15} />
                      {copiedIdx === index ? 'Скопировано' : 'Копировать'}
                    </button>
                    <button
                      type="button"
                      className={`chip-btn ${saved ? 'is-saved' : ''}`}
                      onClick={() => saveReply(reply)}
                      disabled={saved}
                    >
                      <IconBookmark size={15} />
                      {saved ? 'В копилке' : 'Сохранить'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="next-row">
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              disabled={!configured || loading}
              onClick={() => void run()}
            >
              <IconRefresh size={18} /> Ещё 10 вариантов
            </button>
            <button type="button" className="btn btn-ghost btn-block" onClick={editPhrase}>
              Изменить фразу
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
