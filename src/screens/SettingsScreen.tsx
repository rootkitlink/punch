import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  IconCheck,
  IconDownload,
  IconEye,
  IconEyeOff,
  IconInfo,
  IconLock,
  IconRefresh,
  IconUpload,
} from '../components/Icons';
import { PROVIDER_ORDER, PROVIDER_PRESETS, configIssue, getActiveConfig } from '../lib/config';
import { fetchModels, testConnection, type ModelInfo } from '../lib/evaluator';
import { describeLlmError } from '../lib/llm';
import { PROMPT_VERSION } from '../lib/prompts';
import { parseImport, type ParsedImport } from '../lib/storage';
import type { Theme } from '../lib/theme';
import { plural, truncate } from '../lib/utils';
import type { ProviderConfig, Settings } from '../types';

type TestState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; latencyMs: number; reply: string; model: string }
  | { status: 'error'; message: string; hint?: string };

interface ModelsState {
  status: 'idle' | 'loading' | 'ok' | 'error';
  models: ModelInfo[];
  message?: string;
  hint?: string;
}

interface SettingsScreenProps {
  settings: Settings;
  onChange: (next: Settings) => void;
  counts: { attempts: number; sessions: number; jokes: number };
  theme: Theme;
  onToggleTheme: () => void;
  onExport: () => void;
  onApplyImport: (parsed: ParsedImport) => Promise<void>;
  onResetProgress: () => Promise<void>;
  onShowOnboarding: () => void;
}

export function SettingsScreen({
  settings,
  onChange,
  counts,
  theme,
  onToggleTheme,
  onExport,
  onApplyImport,
  onResetProgress,
  onShowOnboarding,
}: SettingsScreenProps) {
  const preset = PROVIDER_PRESETS[settings.providerId];
  const cfg = getActiveConfig(settings);
  const isDemo = settings.providerId === 'demo';

  const [keyVisible, setKeyVisible] = useState(false);
  const [testState, setTestState] = useState<TestState>({ status: 'idle' });
  const [modelsState, setModelsState] = useState<ModelsState>({ status: 'idle', models: [] });
  const [dataMsg, setDataMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<ParsedImport | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const testCtrl = useRef<AbortController | null>(null);
  const modelsCtrl = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      testCtrl.current?.abort();
      modelsCtrl.current?.abort();
    };
  }, []);

  const issue = isDemo ? null : configIssue(settings);
  const ready = issue === null;

  const selectProvider = (id: Settings['providerId']) => {
    if (id === settings.providerId) return;
    testCtrl.current?.abort();
    modelsCtrl.current?.abort();
    setTestState({ status: 'idle' });
    setModelsState({ status: 'idle', models: [] });
    setKeyVisible(false);
    onChange({ ...settings, providerId: id });
  };

  const patchConfig = (patch: Partial<ProviderConfig>, opts?: { keepModels?: boolean }) => {
    onChange({
      ...settings,
      providers: {
        ...settings.providers,
        [settings.providerId]: { ...cfg, ...patch },
      },
    });
    if (testState.status !== 'idle') setTestState({ status: 'idle' });
    if (patch.baseUrl !== undefined && !opts?.keepModels && modelsState.status !== 'idle') {
      setModelsState({ status: 'idle', models: [] });
    }
  };

  const handleTest = async () => {
    testCtrl.current?.abort();
    const ctrl = new AbortController();
    testCtrl.current = ctrl;
    setTestState({ status: 'loading' });
    try {
      const result = await testConnection(settings, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setTestState({ status: 'ok', latencyMs: result.latencyMs, reply: result.reply, model: result.model });
    } catch (error) {
      if (ctrl.signal.aborted) return;
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const d = describeLlmError(error);
      setTestState({ status: 'error', message: d.message, hint: d.hint });
    }
  };

  const handleLoadModels = async () => {
    modelsCtrl.current?.abort();
    const ctrl = new AbortController();
    modelsCtrl.current = ctrl;
    setModelsState({ status: 'loading', models: [] });
    try {
      const models = await fetchModels(settings, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setModelsState({ status: 'ok', models });
      // Если модель ещё не выбрана — подставляем первую из списка (у OpenRouter это бесплатная).
      const latest = getActiveConfig(settings);
      if (!latest.model.trim() && models.length > 0) {
        patchConfig({ model: models[0].id }, { keepModels: true });
      }
    } catch (error) {
      if (ctrl.signal.aborted) return;
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const d = describeLlmError(error);
      setModelsState({ status: 'error', models: [], message: d.message, hint: d.hint });
    }
  };

  const handleExport = () => {
    onExport();
    setDataMsg({ kind: 'ok', text: 'Файл с данными скачан. API-ключи в него не попадают.' });
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDataMsg(null);
    setPendingImport(null);
    try {
      if (file.size > 20 * 1024 * 1024) {
        throw new Error('Файл слишком большой (больше 20 МБ).');
      }
      const text = await file.text();
      const parsed = parseImport(text, settings);
      setPendingImport(parsed);
    } catch (error) {
      setDataMsg({ kind: 'error', text: error instanceof Error ? error.message : 'Не удалось прочитать файл.' });
    }
  };

  const applyImport = async () => {
    if (!pendingImport) return;
    try {
      await onApplyImport(pendingImport);
      setPendingImport(null);
      setTestState({ status: 'idle' });
      setModelsState({ status: 'idle', models: [] });
      setDataMsg({
        kind: 'ok',
        text: `Импортировано: ${pendingImport.counts.attempts} ${plural(pendingImport.counts.attempts, 'попытка', 'попытки', 'попыток')}, ${pendingImport.counts.sessions} ${plural(pendingImport.counts.sessions, 'сессия', 'сессии', 'сессий')}, ${pendingImport.counts.jokes} ${plural(pendingImport.counts.jokes, 'шутка', 'шутки', 'шуток')}. Ключи остались твоими.`,
      });
    } catch {
      setDataMsg({ kind: 'error', text: 'Не удалось сохранить импортированные данные в браузере.' });
    }
  };

  const doReset = async () => {
    await onResetProgress();
    setConfirmReset(false);
    setPendingImport(null);
    setDataMsg({ kind: 'ok', text: 'Прогресс, история и копилка очищены. Настройки и ключи на месте.' });
  };

  const loadingModels = modelsState.status === 'loading';

  return (
    <div className="screen settings-screen">
      <div className="page-head">
        <h1 className="page-title">Настройки</h1>
        <p className="page-lead">Подключи ИИ-тренера, настрой оформление и формат тренировок и управляй своими данными.</p>
      </div>

      {/* ── Провайдер ── */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">ИИ-тренер</h2>
          <span className="panel-sub">провайдер</span>
        </div>
        <div className="provider-list" role="radiogroup" aria-label="Провайдер ИИ">
          {PROVIDER_ORDER.map((id) => {
            const p = PROVIDER_PRESETS[id];
            const active = settings.providerId === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`provider-option ${active ? 'is-active' : ''}`}
                onClick={() => selectProvider(id)}
              >
                <span className="provider-radio" aria-hidden="true" />
                <span className="provider-text">
                  <span className="provider-name">
                    {p.name}
                    {p.badge && <span className="provider-badge">{p.badge}</span>}
                  </span>
                  <span className="provider-tag">{p.tagline}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── Детали провайдера ── */}
      <section className="panel provider-details">
        <div className="panel-head">
          <h2 className="panel-title">{preset.name}</h2>
          {preset.keyUrl && (
            <a className="link-btn" href={preset.keyUrl} target="_blank" rel="noopener noreferrer">
              {preset.keyLabel ?? 'Открыть'} ↗
            </a>
          )}
        </div>

        {!isDemo && (
          <ol className="steps-list">
            {preset.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        )}

        {isDemo ? (
          <ul className="about-list">
            {preset.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        ) : (
          <div className="form-fields">
            <div className="field">
              <label htmlFor="api-key">
                API-ключ {settings.providerId === 'custom' && <span className="field-opt">(если требуется)</span>}
              </label>
              <div className="input-wrap">
                <input
                  id="api-key"
                  className="input"
                  type={keyVisible ? 'text' : 'password'}
                  value={cfg.apiKey}
                  onChange={(e) => patchConfig({ apiKey: e.target.value })}
                  placeholder={settings.providerId === 'custom' ? 'Ключ, если сервер его требует' : 'Вставь ключ сюда…'}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="input-icon-btn"
                  onClick={() => setKeyVisible((v) => !v)}
                  aria-label={keyVisible ? 'Скрыть ключ' : 'Показать ключ'}
                >
                  {keyVisible ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="model">Модель</label>
              <input
                id="model"
                className="input"
                list="models-datalist"
                value={cfg.model}
                onChange={(e) => patchConfig({ model: e.target.value })}
                placeholder={preset.modelPlaceholder}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              {modelsState.models.length > 0 && (
                <datalist id="models-datalist">
                  {modelsState.models.map((m) => (
                    <option key={m.id} value={m.id} />
                  ))}
                </datalist>
              )}
              {modelsState.status === 'ok' && modelsState.models.length > 0 && (
                <>
                  <div className="model-chips">
                    {modelsState.models.slice(0, 18).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`chip-btn ${cfg.model === m.id ? 'is-active' : ''}`}
                        onClick={() => patchConfig({ model: m.id })}
                      >
                        {m.id}
                        {m.free ? ' · бесплатно' : ''}
                      </button>
                    ))}
                  </div>
                  <p className="field-hint">
                    Загружено {modelsState.models.length} {plural(modelsState.models.length, 'модель', 'модели', 'моделей')}
                    {modelsState.models.length > 18 ? ', показаны первые 18' : ''}. Нажми, чтобы выбрать, или впиши id
                    вручную.
                  </p>
                </>
              )}
              {loadingModels && <p className="field-hint">Загружаю список моделей…</p>}
              {modelsState.status === 'error' && (
                <div className="inline-error" role="alert">
                  <strong>{modelsState.message}</strong>
                  {modelsState.hint && <span>{modelsState.hint}</span>}
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor="base-url">Base URL</label>
              <input
                id="base-url"
                className="input"
                value={cfg.baseUrl}
                onChange={(e) => patchConfig({ baseUrl: e.target.value })}
                placeholder="https://host/v1"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              <p className="field-hint">Адрес OpenAI-совместимого API. Обычно менять не нужно.</p>
            </div>

            <div className="settings-btn-row">
              <button
                type="button"
                className="btn btn-primary btn-grow"
                onClick={() => void handleTest()}
                disabled={testState.status === 'loading' || !ready}
              >
                {testState.status === 'loading' ? (
                  'Проверяю…'
                ) : (
                  <>
                    <IconRefresh size={17} /> Проверить подключение
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-grow"
                onClick={() => void handleLoadModels()}
                disabled={loadingModels}
              >
                {loadingModels ? 'Загружаю…' : 'Загрузить модели'}
              </button>
            </div>

            {!ready && issue && <p className="field-hint">{issue}</p>}

            {testState.status === 'ok' && (
              <div className="test-result test-ok" role="status">
                <span className="test-icon">
                  <IconCheck size={18} />
                </span>
                <div>
                  <strong>
                    Связь есть · ответ за {(testState.latencyMs / 1000).toFixed(1).replace('.', ',')} с
                  </strong>
                  <span>Модель: {testState.model}</span>
                  {testState.reply && <span>Ответ: {truncate(testState.reply.replace(/\s+/g, ' '), 120)}</span>}
                </div>
              </div>
            )}

            {testState.status === 'error' && (
              <div className="error-card" role="alert">
                <strong>{testState.message}</strong>
                {testState.hint && <p>{testState.hint}</p>}
              </div>
            )}
          </div>
        )}

        {preset.note && (
          <div className="privacy-note">
            <IconInfo size={16} />
            <p>{preset.note}</p>
          </div>
        )}
      </section>

      {/* ── Оформление ── */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Оформление</h2>
          <span className="panel-sub">тема</span>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">Ночной режим</div>
            <p className="switch-desc">
              Тёмная «Неон-сцена» — основной вид приложения. Выключи, чтобы перейти на светлую сцену; переключается и
              кнопкой с луной в шапке, выбор запоминается на этом устройстве.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            aria-label="Ночной режим"
            className={`switch ${theme === 'dark' ? 'is-on' : ''}`}
            onClick={onToggleTheme}
          >
            <span className="switch-knob" />
          </button>
        </div>
      </section>

      {/* ── Тренировка ── */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Тренировка</h2>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">Перчинка</div>
            <p className="switch-desc">
              Разрешить сетапы с лёгкой перчинкой: подколы и неловкие темы. Выключи, если хочется только спокойных
              ситуаций.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.spice === 1}
            aria-label="Перчинка"
            className={`switch ${settings.spice === 1 ? 'is-on' : ''}`}
            onClick={() => onChange({ ...settings, spice: settings.spice === 1 ? 0 : 1 })}
          >
            <span className="switch-knob" />
          </button>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">Слепое сравнение попыток</div>
            <p className="switch-desc">
              После второй попытки судья дважды сравнивает ответы вслепую (A/B и B/A) — это ещё два быстрых запроса.
              Если выключить, сравним по баллам.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.compare}
            aria-label="Слепое сравнение попыток"
            className={`switch ${settings.compare ? 'is-on' : ''}`}
            onClick={() => onChange({ ...settings, compare: !settings.compare })}
          >
            <span className="switch-knob" />
          </button>
        </div>
      </section>

      {/* ── Данные ── */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Данные</h2>
        </div>
        <p className="data-summary">
          В этом браузере: {counts.attempts} {plural(counts.attempts, 'попытка', 'попытки', 'попыток')} ·{' '}
          {counts.sessions} {plural(counts.sessions, 'сессия', 'сессии', 'сессий')} · {counts.jokes}{' '}
          {plural(counts.jokes, 'шутка', 'шутки', 'шуток')} в копилке.
        </p>

        <div className="settings-btn-row">
          <button type="button" className="btn btn-secondary btn-grow" onClick={handleExport}>
            <IconDownload size={17} /> Экспорт
          </button>
          <button type="button" className="btn btn-secondary btn-grow" onClick={() => fileInputRef.current?.click()}>
            <IconUpload size={17} /> Импорт
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            tabIndex={-1}
            onChange={(e) => void handleFile(e)}
          />
        </div>
        <p className="field-hint">
          Экспорт сохраняет попытки, сессии, копилку и настройки провайдеров — без API-ключей. Импорт заменяет данные в
          браузере.
        </p>

        {pendingImport && (
          <div className="confirm-box">
            <strong>Импортировать файл?</strong>
            <p>
              В файле: {pendingImport.counts.attempts}{' '}
              {plural(pendingImport.counts.attempts, 'попытка', 'попытки', 'попыток')},{' '}
              {pendingImport.counts.sessions} {plural(pendingImport.counts.sessions, 'сессия', 'сессии', 'сессий')},{' '}
              {pendingImport.counts.jokes} {plural(pendingImport.counts.jokes, 'шутка', 'шутки', 'шуток')} в копилке.
              Текущие данные будут заменены, а API-ключи останутся твоими.
            </p>
            <div className="confirm-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void applyImport()}>
                Импортировать
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPendingImport(null)}>
                Отмена
              </button>
            </div>
          </div>
        )}

        {dataMsg && (
          <div className={`notice notice-${dataMsg.kind}`} role="status">
            {dataMsg.text}
          </div>
        )}

        {confirmReset ? (
          <div className="confirm-box confirm-danger">
            <strong>Сбросить весь прогресс?</strong>
            <p>
              Будут удалены все попытки, сессии и копилка. Настройки и API-ключи останутся. Отменить это действие
              нельзя.
            </p>
            <div className="confirm-actions">
              <button type="button" className="btn btn-danger btn-sm" onClick={() => void doReset()}>
                Да, удалить
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmReset(false)}>
                Отмена
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="link-btn link-danger"
            onClick={() => {
              setConfirmReset(true);
              setDataMsg(null);
              setPendingImport(null);
            }}
          >
            Сбросить прогресс
          </button>
        )}

        <div className="data-links">
          <button type="button" className="link-btn" onClick={onShowOnboarding}>
            Показать приветствие ещё раз
          </button>
        </div>
      </section>

      {/* ── О приложении ── */}
      <section className="panel about-panel">
        <div className="panel-head">
          <h2 className="panel-title">Приватность и устройство</h2>
        </div>
        <ul className="about-list">
          <li>
            <IconLock size={15} />
            <span>У «Панча» нет своего сервера: история и настройки лежат только в этом браузере (IndexedDB и localStorage).</span>
          </li>
          <li>
            <IconLock size={15} />
            <span>API-ключ хранится в localStorage и отправляется только выбранному провайдеру ИИ. В экспорт он не попадает.</span>
          </li>
          <li>
            <IconInfo size={15} />
            <span>
              Ответы и сетапы уходят напрямую провайдеру (Google Gemini, OpenRouter, DeepSeek или твой сервер). На
              бесплатном тарифе Gemini Google может использовать запросы для улучшения своих сервисов.
            </span>
          </li>
          <li>
            <IconInfo size={15} />
            <span>Это персональный тренажёр без аккаунтов и рейтингов. Оценка ИИ — не истина, а повод для второй попытки.</span>
          </li>
        </ul>
        <p className="about-version">Панч · версия 0.3.0 · промпт {PROMPT_VERSION}</p>
      </section>
    </div>
  );
}
