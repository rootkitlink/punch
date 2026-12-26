import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { BrandMark, IconArrowRight, IconBulb, IconChevron, IconInfo, IconRefresh, IconShuffle, IconSliders } from '../components/Icons';
import { ResultCard } from '../components/ResultCard';
import { VariantsBlock } from '../components/VariantsBlock';
import { CATEGORY_IDS, CATEGORY_META, DEMO_SETUP_IDS, KIND_META } from '../data/setups';
import { TECHNIQUE_MAP } from '../data/techniques';
import { activeModelLabel } from '../lib/config';
import { demoCompare, demoEvaluate } from '../lib/demo';
import { compareAttempts, evaluateAnswer } from '../lib/evaluator';
import { LlmError, describeLlmError } from '../lib/llm';
import { pickSetup } from '../lib/stats';
import { plural, sleep, uid } from '../lib/utils';
import type {
  AiVariant,
  Attempt,
  CategoryId,
  CompareOutcome,
  ComparisonResult,
  Evaluation,
  SavedJoke,
  Settings,
  Setup,
  TrainingSession,
} from '../types';

type Stage = 'idle' | 'eval1' | 'result1' | 'eval2' | 'result2';

interface UiError {
  message: string;
  hint?: string;
  kind?: string;
  round: 1 | 2;
}

interface TrainScreenProps {
  settings: Settings;
  attempts: Attempt[];
  category: CategoryId | 'all';
  onCategoryChange: (category: CategoryId | 'all') => void;
  configured: boolean;
  onOpenSettings: () => void;
  onEnableDemo: () => void;
  onSaveSession: (session: TrainingSession, newAttempt?: Attempt) => void;
  onUpdateAttempt: (attempt: Attempt) => void;
  isJokeSaved: (text: string) => boolean;
  onSaveJoke: (joke: SavedJoke) => void;
}

function fitsPool(setup: Setup, isDemo: boolean, spice: 0 | 1, category: CategoryId | 'all'): boolean {
  if (isDemo) return DEMO_SETUP_IDS.includes(setup.id);
  if (setup.edginess > spice) return false;
  return category === 'all' || setup.category === category;
}

function growTextarea(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(280, Math.max(112, el.scrollHeight))}px`;
}

const LOADING_ROUND1 = [
  'Читаю твой ответ…',
  'Сверяю с типичным ответом…',
  'Ищу поворот и лишние слова…',
  'Считаю баллы…',
];

function loadingMessages(round: 1 | 2, compare: boolean, isDemo: boolean): string[] {
  if (isDemo) return ['Демо-режим: показываю заготовленный разбор…', 'Ещё пара секунд…'];
  if (round === 1) return LOADING_ROUND1;
  return compare
    ? ['Оцениваю вторую попытку…', 'Судья сравнивает варианты вслепую…', 'Почти готово…']
    : ['Оцениваю вторую попытку…', 'Считаю баллы…'];
}

export function TrainScreen({
  settings,
  attempts,
  category,
  onCategoryChange,
  configured,
  onOpenSettings,
  onEnableDemo,
  onSaveSession,
  onUpdateAttempt,
  isJokeSaved,
  onSaveJoke,
}: TrainScreenProps) {
  const isDemo = settings.providerId === 'demo';

  const [setup, setSetup] = useState<Setup | null>(() =>
    pickSetup({ attempts, spice: settings.spice, category, demo: settings.providerId === 'demo' }),
  );
  const [stage, setStage] = useState<Stage>('idle');
  const [answer, setAnswer] = useState('');
  const [session, setSession] = useState<TrainingSession | null>(null);
  const [round1, setRound1] = useState<Attempt | null>(null);
  const [round2, setRound2] = useState<Attempt | null>(null);
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [compareFailed, setCompareFailed] = useState(false);
  const [variantsVisible, setVariantsVisible] = useState(false);
  const [error, setError] = useState<UiError | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [loadingIdx, setLoadingIdx] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const ta2Ref = useRef<HTMLTextAreaElement | null>(null);

  const loading = stage === 'eval1' || stage === 'eval2';

  // Если сменили категорию / перчинку / провайдера, а мы на паузе — подбираем подходящий сетап.
  useEffect(() => {
    if (stage !== 'idle') return;
    if (setup && fitsPool(setup, isDemo, settings.spice, category)) return;
    setSetup(
      pickSetup({
        attempts,
        spice: settings.spice,
        category,
        demo: isDemo,
        currentId: setup?.id ?? null,
      }),
    );
    setShowHint(false);
    // Намеренно реагируем только на смену фильтров/провайдера.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, settings.spice, category]);

  // Прокрутка к результату и сброс высоты textarea при смене этапа.
  useEffect(() => {
    for (const el of [taRef.current, ta2Ref.current]) {
      if (el && el.value === '') el.style.height = '';
    }
    if (stage === 'result1' || stage === 'result2') {
      const timer = window.setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return () => window.clearTimeout(timer);
    }
  }, [stage]);

  // Ротация фраз в лоадере.
  useEffect(() => {
    if (!loading) return;
    setLoadingIdx(0);
    const id = window.setInterval(() => setLoadingIdx((i) => i + 1), 2300);
    return () => window.clearInterval(id);
  }, [loading, stage]);

  // Отмена запроса при размонтировании.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const resetSessionState = () => {
    setSession(null);
    setRound1(null);
    setRound2(null);
    setComparison(null);
    setCompareFailed(false);
    setVariantsVisible(false);
    setError(null);
    setShowHint(false);
  };

  const nextSetup = () => {
    abortRef.current?.abort();
    const prevId = setup?.id ?? null;
    resetSessionState();
    setAnswer('');
    setStage('idle');
    setSetup(
      pickSetup({
        attempts,
        spice: settings.spice,
        category,
        demo: isDemo,
        currentId: prevId,
      }),
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const runRound = async (round: 1 | 2) => {
    if (!setup) return;
    const text = answer.trim();
    if (text.length < 2) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setStage(round === 1 ? 'eval1' : 'eval2');

    try {
      if (round === 1) {
        let evaluation: Evaluation;
        if (isDemo) {
          await sleep(1000, controller.signal);
          evaluation = demoEvaluate(setup, text, 1);
        } else {
          evaluation = await evaluateAnswer({ setup, answer: text, settings, signal: controller.signal });
        }
        if (controller.signal.aborted) return;
        const now = Date.now();
        const sessionId = uid('ses');
        const attempt: Attempt = {
          id: uid('att'),
          sessionId,
          setupId: setup.id,
          round: 1,
          text,
          createdAt: now,
          evaluation,
          model: isDemo ? 'демо' : activeModelLabel(settings),
          demo: isDemo || undefined,
        };
        const newSession: TrainingSession = {
          id: sessionId,
          setupId: setup.id,
          startedAt: now,
          attempts: [attempt],
          demo: isDemo || undefined,
        };
        setSession(newSession);
        setRound1(attempt);
        setAnswer('');
        setStage('result1');
        onSaveSession(newSession, attempt);
        return;
      }

      // Вторая попытка: оценка и слепое сравнение идут параллельно.
      const prev = round1;
      const activeSession = session;
      if (!prev || !activeSession) {
        setStage('result1');
        return;
      }
      const wantCompare = settings.compare;
      const evalPromise: Promise<Evaluation> = isDemo
        ? sleep(1100, controller.signal).then(() => demoEvaluate(setup, text, 2))
        : evaluateAnswer({ setup, answer: text, settings, signal: controller.signal });
      const comparePromise: Promise<ComparisonResult | undefined> = wantCompare
        ? isDemo
          ? sleep(1100, controller.signal).then(() => demoCompare())
          : compareAttempts({ setup, first: prev.text, second: text, settings, signal: controller.signal })
        : Promise.resolve(undefined);

      const [evalRes, cmpRes] = await Promise.allSettled([evalPromise, comparePromise]);
      if (controller.signal.aborted) return;
      if (evalRes.status === 'rejected') throw evalRes.reason;

      const evaluation = evalRes.value;
      const now = Date.now();
      const attempt: Attempt = {
        id: uid('att'),
        sessionId: activeSession.id,
        setupId: setup.id,
        round: 2,
        text,
        createdAt: now,
        evaluation,
        model: isDemo ? 'демо' : activeModelLabel(settings),
        demo: isDemo || undefined,
      };
      const comparisonResult = cmpRes.status === 'fulfilled' ? cmpRes.value : undefined;
      const updated: TrainingSession = {
        ...activeSession,
        attempts: [...activeSession.attempts, attempt],
        comparison: comparisonResult
          ? { ...comparisonResult, deltaFun: evaluation.fun - prev.evaluation.fun }
          : undefined,
        completedAt: now,
      };
      setRound2(attempt);
      setComparison(comparisonResult ?? null);
      setCompareFailed(wantCompare && !comparisonResult);
      setSession(updated);
      setAnswer('');
      setStage('result2');
      onSaveSession(updated, attempt);
    } catch (err) {
      const aborted =
        controller.signal.aborted ||
        (err instanceof LlmError && err.kind === 'aborted') ||
        (err instanceof DOMException && err.name === 'AbortError');
      if (aborted) {
        setStage(round === 1 ? 'idle' : 'result1');
        return;
      }
      const described = describeLlmError(err);
      setError({
        message: described.message,
        hint: described.hint,
        kind: err instanceof LlmError ? err.kind : undefined,
        round,
      });
      setStage(round === 1 ? 'idle' : 'result1');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const cancelLoading = () => {
    abortRef.current?.abort();
  };

  const revealVariants = () => {
    if (!session || !round1) return;
    const updated: TrainingSession = { ...session, completedAt: Date.now(), variantsViewed: true };
    setSession(updated);
    setVariantsVisible(true);
    onSaveSession(updated);
    window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
  };

  const setFeedback = (attempt: Attempt, value: 'agree' | 'disagree' | null) => {
    const updated: Attempt = { ...attempt, feedback: value };
    if (round1?.id === attempt.id) setRound1(updated);
    if (round2?.id === attempt.id) setRound2(updated);
    if (session) {
      const nextSession: TrainingSession = {
        ...session,
        attempts: session.attempts.map((a) => (a.id === attempt.id ? updated : a)),
      };
      setSession(nextSession);
      onSaveSession(nextSession);
    }
    onUpdateAttempt(updated);
  };

  const saveAttemptJoke = (attempt: Attempt) => {
    onSaveJoke({
      id: uid('joke'),
      text: attempt.text,
      setupId: attempt.setupId,
      source: 'mine',
      technique: attempt.evaluation.techniqueUsed[0] ?? null,
      fun: attempt.evaluation.fun,
      createdAt: Date.now(),
    });
  };

  const saveVariantJoke = (variant: AiVariant) => {
    if (!setup) return;
    onSaveJoke({
      id: uid('joke'),
      text: variant.text,
      setupId: setup.id,
      source: 'variant',
      technique: variant.technique,
      techniqueLabel: variant.techniqueLabel,
      why: variant.why || undefined,
      createdAt: Date.now(),
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runRound(1);
  };

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>, round: 1 | 2) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void runRound(round);
    }
  };

  if (!setup) return null;

  const textLen = answer.trim().length;
  const canSubmit = configured && textLen >= 2;
  const round2Loading = stage === 'eval2';
  const messages = loadingMessages(stage === 'eval2' ? 2 : 1, settings.compare, isDemo);
  const loadingTitle = messages[loadingIdx % messages.length];

  const showSetupStage = stage === 'idle' || stage === 'eval1';
  const showResultStage = stage === 'result1' || stage === 'eval2' || stage === 'result2';

  const finalVariants =
    round2 && round1
      ? round2.evaluation.variants.length > 0
        ? round2.evaluation.variants
        : round1.evaluation.variants
      : [];

  const delta = round1 && round2 ? round2.evaluation.fun - round1.evaluation.fun : 0;

  let h2hTitle = '';
  let h2hTone: 'good' | 'meh' | 'neutral' = 'neutral';
  let h2hSub = '';
  if (stage === 'result2' && round1 && round2) {
    if (comparison) {
      const outcome: CompareOutcome = comparison.outcome;
      if (outcome === 'v2') {
        h2hTitle = 'Вторая попытка смешнее';
        h2hTone = 'good';
      } else if (outcome === 'v1') {
        h2hTitle = 'Первая была сильнее';
        h2hTone = 'meh';
      } else if (outcome === 'tie') {
        h2hTitle = 'Ничья';
      } else {
        h2hTitle = 'Спорно';
      }
    } else {
      h2hTitle = delta > 0 ? 'Вторая попытка выросла в баллах' : delta < 0 ? 'Вторая попытка просела' : 'Баллы не изменились';
      h2hTone = delta > 0 ? 'good' : delta < 0 ? 'meh' : 'neutral';
      if (compareFailed) {
        h2hSub = 'Слепое сравнение не удалось — ориентируйся на баллы и свой вкус.';
      } else if (!settings.compare) {
        h2hSub = 'Слепое сравнение выключено в настройках — сравниваем по баллам.';
      }
    }
  }

  return (
    <div className="screen train-screen">
      {showSetupStage && (
        <>
          {!configured && !isDemo && (
            <div className="banner" role="note">
              <div className="banner-icon">
                <IconInfo size={20} />
              </div>
              <div className="banner-body">
                <strong>ИИ-тренер пока не подключён</strong>
                <p>Вставь бесплатный ключ Gemini в настройках — или включи демо-режим, чтобы осмотреться.</p>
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

          {isDemo ? (
            <div className="demo-strip">
              <span className="demo-dot" />
              <span>
                Демо-режим: 5 сетапов и заготовленные разборы. Оценки не зависят от твоего текста.
              </span>
              <button type="button" className="link-btn" onClick={onOpenSettings}>
                Подключить ИИ
              </button>
            </div>
          ) : (
            <div className="chips-scroll" role="group" aria-label="Категория сетапов">
              <button
                type="button"
                className={`chip-filter ${category === 'all' ? 'is-active' : ''}`}
                onClick={() => onCategoryChange('all')}
              >
                Все
              </button>
              {CATEGORY_IDS.map((id) => (
                <button
                  type="button"
                  key={id}
                  className={`chip-filter ${category === id ? 'is-active' : ''}`}
                  onClick={() => onCategoryChange(id)}
                >
                  {CATEGORY_META[id].label}
                </button>
              ))}
            </div>
          )}

          <section className="setup-card" aria-label="Сетап">
            <div className="setup-top">
              <span className="sticker sticker-yellow">{KIND_META[setup.kind].label}</span>
              <span className="setup-meta">
                {CATEGORY_META[setup.category].label} · сложность{' '}
                <span className="diff-dots" aria-label={`Сложность ${setup.difficulty} из 3`}>
                  {'●'.repeat(setup.difficulty)}
                  <span className="diff-off">{'●'.repeat(3 - setup.difficulty)}</span>
                </span>
              </span>
            </div>
            {setup.context && <p className="setup-context">{setup.context}</p>}
            <p className="setup-text">{setup.text}</p>

            {stage === 'idle' && (
              <div className="setup-foot">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowHint((v) => !v)}
                  aria-expanded={showHint}
                >
                  <IconBulb size={16} /> {showHint ? 'Скрыть приёмы' : 'С чего начать?'}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={nextSetup}>
                  <IconShuffle size={16} /> Другой сетап
                </button>
              </div>
            )}

            {showHint && stage === 'idle' && (
              <div className="hint-box hint-box-inline">
                <div className="hint-label">
                  <IconBulb size={15} /> Приёмы, которые здесь хорошо работают
                </div>
                <ul className="hint-tech-list">
                  {setup.techniques.map((id) => (
                    <li key={id}>
                      <strong>{TECHNIQUE_MAP[id].name}.</strong> {TECHNIQUE_MAP[id].short}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {stage === 'eval1' ? (
            <div className="loading-card" role="status" aria-live="polite">
              <div className="loading-burst">
                <BrandMark size={54} />
              </div>
              <div className="loading-title">{loadingTitle}</div>
              <div className="loading-sub">
                {isDemo ? 'Демо-разбор появится через пару секунд' : 'Обычно занимает 5–15 секунд'}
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
          ) : (
            <form className="answer-form" onSubmit={handleSubmit}>
              {error && error.round === 1 && (
                <div className="error-card" role="alert">
                  <strong>{error.message}</strong>
                  {error.hint && <p>{error.hint}</p>}
                  <div className="error-actions">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runRound(1)}>
                      <IconRefresh size={15} /> Повторить
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
                      <IconSliders size={15} /> Настройки
                    </button>
                  </div>
                </div>
              )}

              <label className="field-label" htmlFor="answer-1">
                Твой ответ
              </label>
              <textarea
                id="answer-1"
                ref={taRef}
                className="textarea"
                value={answer}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  growTextarea(e.currentTarget);
                }}
                onKeyDown={(e) => handleKey(e, 1)}
                placeholder="Одна-две фразы. Коротко и с поворотом…"
                rows={3}
                maxLength={600}
                autoCapitalize="sentences"
                spellCheck
              />
              <div className="form-foot">
                <span className="form-meta">
                  {textLen > 0
                    ? `${textLen} ${plural(textLen, 'знак', 'знака', 'знаков')}${textLen > 360 ? ' · длинновато' : ''}`
                    : 'Коротко = смешнее'}
                </span>
                <span className="kbd-hint">Ctrl + Enter</span>
              </div>
              {!configured && !isDemo && (
                <p className="form-note">Чтобы оценить ответ, подключи ИИ или включи демо-режим.</p>
              )}
              <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!canSubmit}>
                Оценить ответ <IconArrowRight size={19} />
              </button>
            </form>
          )}
        </>
      )}

      {showResultStage && round1 && (
        <div className="result-zone" ref={resultRef}>
          <div className="setup-recap">
            <span className="recap-tag">{KIND_META[setup.kind].label}</span>
            <p>{setup.text}</p>
          </div>

          {stage === 'result2' && round2 ? (
            <>
              <div className={`h2h-card h2h-${h2hTone}`}>
                <div className="h2h-kicker">Попытка 1 → Попытка 2</div>
                <h3 className="h2h-title">{h2hTitle}</h3>
                <div className="h2h-scores">
                  <div className="h2h-score">
                    <span>1-я</span>
                    <strong>{round1.evaluation.fun}</strong>
                  </div>
                  <IconArrowRight size={20} />
                  <div className="h2h-score">
                    <span>2-я</span>
                    <strong>{round2.evaluation.fun}</strong>
                  </div>
                  {delta !== 0 && (
                    <span className={`h2h-delta ${delta > 0 ? 'is-up' : 'is-down'}`}>
                      {delta > 0 ? `+${delta}` : delta}
                    </span>
                  )}
                </div>
                <p className="h2h-why">{comparison ? comparison.why : h2hSub}</p>
                {comparison && h2hSub && <p className="h2h-why h2h-extra">{h2hSub}</p>}
              </div>

              <ResultCard
                attempt={round2}
                heading="Вторая попытка"
                isSaved={isJokeSaved(round2.text)}
                onSave={() => saveAttemptJoke(round2)}
                onFeedback={(v) => setFeedback(round2, v)}
              />

              <details className="first-details">
                <summary>
                  <span>
                    Первая попытка — <strong>{round1.evaluation.fun}/10</strong>
                  </span>
                  <IconChevron size={18} />
                </summary>
                <div className="first-details-body">
                  <ResultCard
                    attempt={round1}
                    heading="Первая попытка"
                    isSaved={isJokeSaved(round1.text)}
                    onSave={() => saveAttemptJoke(round1)}
                    onFeedback={(v) => setFeedback(round1, v)}
                  />
                </div>
              </details>

              <VariantsBlock
                variants={finalVariants}
                title="Варианты от ИИ — как можно было ответить"
                isSaved={isJokeSaved}
                onSave={saveVariantJoke}
              />

              <div className="next-row">
                <button type="button" className="btn btn-primary btn-lg btn-block" onClick={nextSetup}>
                  <IconShuffle size={18} /> Новый сетап
                </button>
              </div>
            </>
          ) : (
            <>
              <ResultCard
                attempt={round1}
                heading="Первая попытка"
                isSaved={isJokeSaved(round1.text)}
                onSave={() => saveAttemptJoke(round1)}
                onFeedback={(v) => setFeedback(round1, v)}
              />

              {stage === 'eval2' || round2Loading ? (
                <div className="loading-card" role="status" aria-live="polite">
                  <div className="loading-burst">
                    <BrandMark size={54} />
                  </div>
                  <div className="loading-title">{loadingTitle}</div>
                  <div className="loading-sub">
                    {isDemo
                      ? 'Демо-режим: показываю заготовленный разбор…'
                      : settings.compare
                        ? 'Оцениваю ответ и сравниваю попытки вслепую'
                        : 'Оцениваю вторую попытку'}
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
              ) : variantsVisible ? (
                <>
                  <VariantsBlock
                    variants={round1.evaluation.variants}
                    title="Варианты от ИИ — как можно было ответить"
                    isSaved={isJokeSaved}
                    onSave={saveVariantJoke}
                  />
                  <div className="next-row">
                    <button type="button" className="btn btn-primary btn-lg btn-block" onClick={nextSetup}>
                      <IconShuffle size={18} /> Новый сетап
                    </button>
                  </div>
                </>
              ) : (
                <section className="round2-card" aria-label="Вторая попытка">
                  <div className="round2-head">
                    <span className="sticker sticker-coral">Дожми</span>
                    <h3 className="round2-title">Вторая попытка</h3>
                  </div>
                  <div className="hint-box">
                    <div className="hint-label">
                      <IconBulb size={15} /> Подсказка тренера
                    </div>
                    <p className="hint-text">{round1.evaluation.hint}</p>
                  </div>

                  {error && error.round === 2 && (
                    <div className="error-card" role="alert">
                      <strong>{error.message}</strong>
                      {error.hint && <p>{error.hint}</p>}
                      <div className="error-actions">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runRound(2)}>
                          <IconRefresh size={15} /> Повторить
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
                          <IconSliders size={15} /> Настройки
                        </button>
                      </div>
                    </div>
                  )}

                  <label className="field-label" htmlFor="answer-2">
                    Перепиши ответ смешнее
                  </label>
                  <textarea
                    id="answer-2"
                    ref={ta2Ref}
                    className="textarea"
                    value={answer}
                    onChange={(e) => {
                      setAnswer(e.target.value);
                      growTextarea(e.currentTarget);
                    }}
                    onKeyDown={(e) => handleKey(e, 2)}
                    placeholder="Используй подсказку или придумай свой поворот…"
                    rows={3}
                    maxLength={600}
                    autoCapitalize="sentences"
                    spellCheck
                  />
                  <div className="form-foot">
                    <span className="form-meta">
                      {textLen > 0
                        ? `${textLen} ${plural(textLen, 'знак', 'знака', 'знаков')}`
                        : 'Можно оставить первую попытку — но попробуй сделать смешнее'}
                    </span>
                    <span className="kbd-hint">Ctrl + Enter</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg btn-block"
                    disabled={!canSubmit}
                    onClick={() => void runRound(2)}
                  >
                    Оценить вторую попытку <IconArrowRight size={19} />
                  </button>
                  <button type="button" className="btn btn-ghost btn-block skip-btn" onClick={revealVariants}>
                    Пропустить и посмотреть варианты ИИ
                  </button>
                  {settings.compare && (
                    <p className="compare-note">
                      Тренер оценит вторую попытку и вслепую сравнит её с первой — два быстрых запроса вместо одного.
                    </p>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
