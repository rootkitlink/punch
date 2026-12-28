import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrandMark, IconMoon, IconRefresh, IconSun, IconX } from './components/Icons';
import { Onboarding } from './components/Onboarding';
import { TabBar } from './components/TabBar';
import { CATEGORY_IDS } from './data/setups';
import {
  PROVIDER_PRESETS,
  activeModelLabel,
  configIssue,
  isConfigured,
  loadSettings,
  saveSettings,
} from './lib/config';
import {
  clearAllData,
  isStorageAvailable,
  loadAttempts,
  loadJokes,
  loadSessions,
  putAttempt,
  putJoke,
  putSession,
  removeJoke,
  replaceAllData,
} from './lib/db';
import { computeStats } from './lib/stats';
import { SW_UPDATE_EVENT, applySwUpdate, isUpdateAvailable } from './lib/swUpdate';
import {
  buildExport,
  exportFilename,
  isOnboarded,
  loadCategoryFilter,
  saveCategoryFilter,
  setOnboarded,
  type ParsedImport,
} from './lib/storage';
import { applyTheme, initialTheme, saveTheme, savedTheme, type Theme } from './lib/theme';
import { downloadFile } from './lib/utils';
import { CollectionScreen } from './screens/CollectionScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { RepliesScreen } from './screens/RepliesScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TechniquesScreen } from './screens/TechniquesScreen';
import { TrainScreen } from './screens/TrainScreen';
import type { Attempt, CategoryId, SavedJoke, Settings, TabId, TrainingSession } from './types';

function textKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [jokes, setJokes] = useState<SavedJoke[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const [tab, setTab] = useState<TabId>('train');
  const [dataEpoch, setDataEpoch] = useState(0);
  const [category, setCategory] = useState<CategoryId | 'all'>(() => {
    const raw = loadCategoryFilter();
    return raw === 'all' || CATEGORY_IDS.includes(raw as CategoryId) ? (raw as CategoryId | 'all') : 'all';
  });
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !isOnboarded());
  const [theme, setTheme] = useState<Theme>(() => initialTheme());
  const [updateReady, setUpdateReady] = useState<boolean>(() => isUpdateAvailable());
  const [updateHidden, setUpdateHidden] = useState(false);

  // Новая версия service worker готова к установке — показываем плашку.
  useEffect(() => {
    const onUpdate = (event: Event) => {
      if (!(event as CustomEvent<boolean>).detail) return;
      setUpdateReady(true);
      setUpdateHidden(false);
    };
    window.addEventListener(SW_UPDATE_EVENT, onUpdate);
    return () => window.removeEventListener(SW_UPDATE_EVENT, onUpdate);
  }, []);

  // Тема: применяем к документу и следим за системной, пока пользователь не выбрал вручную.
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
    } catch {
      return;
    }
    const onChange = (event: MediaQueryListEvent) => {
      if (!savedTheme()) setTheme(event.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      saveTheme(next);
      return next;
    });
  }, []);

  // Загрузка локальных данных при старте.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ok = await isStorageAvailable();
      const [s, a, j] = await Promise.all([loadSessions(), loadAttempts(), loadJokes()]);
      if (cancelled) return;
      setStorageOk(ok);
      setSessions(s);
      setAttempts(a);
      setJokes(j);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const changeTab = useCallback((next: TabId) => {
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleSettingsChange = useCallback((next: Settings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleCategoryChange = useCallback((next: CategoryId | 'all') => {
    setCategory(next);
    saveCategoryFilter(next);
  }, []);

  const handleSaveSession = useCallback((session: TrainingSession, newAttempt?: Attempt) => {
    setSessions((prev) => {
      const index = prev.findIndex((s) => s.id === session.id);
      if (index === -1) return [session, ...prev];
      const copy = prev.slice();
      copy[index] = session;
      return copy;
    });
    void putSession(session);
    if (newAttempt) {
      setAttempts((prev) => (prev.some((a) => a.id === newAttempt.id) ? prev : [...prev, newAttempt]));
      void putAttempt(newAttempt);
    }
  }, []);

  const handleUpdateAttempt = useCallback(
    (attempt: Attempt) => {
      setAttempts((prev) => prev.map((a) => (a.id === attempt.id ? attempt : a)));
      void putAttempt(attempt);
      const target = sessions.find((s) => s.attempts.some((a) => a.id === attempt.id));
      if (target) {
        const updated: TrainingSession = {
          ...target,
          attempts: target.attempts.map((a) => (a.id === attempt.id ? attempt : a)),
        };
        setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        void putSession(updated);
      }
    },
    [sessions],
  );

  const savedKeys = useMemo(() => new Set(jokes.map((j) => textKey(j.text))), [jokes]);
  const isJokeSaved = useCallback((text: string) => savedKeys.has(textKey(text)), [savedKeys]);

  const handleSaveJoke = useCallback(
    (joke: SavedJoke) => {
      if (jokes.some((j) => textKey(j.text) === textKey(joke.text))) return;
      setJokes((prev) => [joke, ...prev]);
      void putJoke(joke);
    },
    [jokes],
  );

  const handleRemoveJoke = useCallback((id: string) => {
    setJokes((prev) => prev.filter((j) => j.id !== id));
    void removeJoke(id);
  }, []);

  const handleExport = useCallback(() => {
    const data = buildExport(settings, { sessions, attempts, jokes });
    downloadFile(exportFilename(), JSON.stringify(data, null, 2));
  }, [settings, sessions, attempts, jokes]);

  const handleApplyImport = useCallback(async (parsed: ParsedImport) => {
    await replaceAllData({ sessions: parsed.sessions, attempts: parsed.attempts, jokes: parsed.jokes });
    setSessions(parsed.sessions);
    setAttempts([...parsed.attempts].sort((a, b) => a.createdAt - b.createdAt));
    setJokes([...parsed.jokes].sort((a, b) => b.createdAt - a.createdAt));
    setSettings(parsed.settings);
    saveSettings(parsed.settings);
    setDataEpoch((n) => n + 1);
  }, []);

  const handleResetProgress = useCallback(async () => {
    try {
      await clearAllData();
    } catch (error) {
      console.warn('Не удалось очистить хранилище', error);
    }
    setSessions([]);
    setAttempts([]);
    setJokes([]);
    setDataEpoch((n) => n + 1);
  }, []);

  // Первый запуск: приветствие.
  const finishOnboarding = (goTo: TabId) => {
    setOnboarded(true);
    setShowOnboarding(false);
    changeTab(goTo);
  };

  const handleOnboardingSetup = () => finishOnboarding('settings');

  const handleOnboardingDemo = () => {
    handleSettingsChange({ ...settings, providerId: 'demo' });
    finishOnboarding('train');
  };

  const handleEnableDemo = useCallback(() => {
    handleSettingsChange({ ...settings, providerId: 'demo' });
  }, [settings, handleSettingsChange]);

  const handleOpenSettings = useCallback(() => changeTab('settings'), [changeTab]);
  const handleGoTrain = useCallback(() => changeTab('train'), [changeTab]);
  const handleOpenTechniques = useCallback(() => changeTab('techniques'), [changeTab]);

  const stats = useMemo(() => computeStats(attempts, sessions), [attempts, sessions]);
  const counts = useMemo(
    () => ({ attempts: attempts.length, sessions: sessions.length, jokes: jokes.length }),
    [attempts.length, sessions.length, jokes.length],
  );

  const configured = isConfigured(settings);
  const isDemo = settings.providerId === 'demo';
  const preset = PROVIDER_PRESETS[settings.providerId];
  const issue = configIssue(settings);
  const modelLabel = activeModelLabel(settings);

  const chipTone = isDemo ? 'is-demo' : configured ? 'is-ok' : 'is-warn';
  const chipText = isDemo ? 'демо-режим' : configured ? modelLabel : 'ИИ не подключён';
  const chipTitle = isDemo
    ? 'Демо-режим: разборы по сценарию, без ИИ. Нажми, чтобы подключить ИИ.'
    : configured
      ? `${preset.name} · ${modelLabel}. Нажми, чтобы изменить настройки.`
      : `${issue ?? 'ИИ не подключён'}. Нажми, чтобы настроить.`;

  if (!loaded) {
    return (
      <div className="splash" role="status" aria-live="polite">
        <BrandMark size={72} />
        <div className="splash-name">ПАНЧ</div>
        <div className="splash-sub">загружаю тренажёр…</div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={() => changeTab('train')} aria-label="Панч — к тренировке">
            <BrandMark size={38} />
            <span className="brand-text">
              <span className="brand-name">ПАНЧ</span>
              <span className="brand-sub">тренажёр остроумия</span>
            </span>
          </button>
          <div className="topbar-actions">
            <button type="button" className={`model-chip ${chipTone}`} onClick={handleOpenSettings} title={chipTitle}>
              <span className="status-dot" aria-hidden="true" />
              <span className="model-chip-text">{chipText}</span>
            </button>
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить ночной режим'}
              aria-pressed={theme === 'dark'}
              title={theme === 'dark' ? 'Включить светлую тему' : 'Включить ночной режим'}
            >
              {theme === 'dark' ? <IconSun size={19} /> : <IconMoon size={19} />}
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        {!storageOk && (
          <div className="storage-warning" role="alert">
            Браузер не дал доступ к локальному хранилищу (например, приватный режим). Прогресс не сохранится после
            закрытия вкладки.
          </div>
        )}

        <section hidden={tab !== 'train'}>
          <TrainScreen
            key={`train-${dataEpoch}`}
            settings={settings}
            attempts={attempts}
            category={category}
            onCategoryChange={handleCategoryChange}
            configured={configured}
            onOpenSettings={handleOpenSettings}
            onEnableDemo={handleEnableDemo}
            onSaveSession={handleSaveSession}
            onUpdateAttempt={handleUpdateAttempt}
            isJokeSaved={isJokeSaved}
            onSaveJoke={handleSaveJoke}
          />
        </section>

        <section hidden={tab !== 'replies'}>
          <RepliesScreen
            settings={settings}
            configured={configured}
            onOpenSettings={handleOpenSettings}
            onEnableDemo={handleEnableDemo}
            isJokeSaved={isJokeSaved}
            onSaveJoke={handleSaveJoke}
          />
        </section>

        <section hidden={tab !== 'collection'}>
          <CollectionScreen jokes={jokes} onRemove={handleRemoveJoke} onGoTrain={handleGoTrain} />
        </section>

        <section hidden={tab !== 'techniques'}>
          <TechniquesScreen techniques={stats.techniques} onGoTrain={handleGoTrain} />
        </section>

        <section hidden={tab !== 'progress'}>
          <ProgressScreen stats={stats} onGoTrain={handleGoTrain} onOpenTechniques={handleOpenTechniques} />
        </section>

        <section hidden={tab !== 'settings'}>
          <SettingsScreen
            settings={settings}
            onChange={handleSettingsChange}
            counts={counts}
            theme={theme}
            onToggleTheme={toggleTheme}
            onExport={handleExport}
            onApplyImport={handleApplyImport}
            onResetProgress={handleResetProgress}
            onShowOnboarding={() => setShowOnboarding(true)}
          />
        </section>
      </main>

      <TabBar active={tab} onChange={changeTab} collectionCount={jokes.length} />

      {updateReady && !updateHidden && (
        <div className="update-toast" role="status" aria-live="polite">
          <span className="update-toast-icon" aria-hidden="true">
            <IconRefresh size={18} />
          </span>
          <span className="update-toast-text">
            <strong>Вышла новая версия</strong>
            <span>Обнови, чтобы увидеть изменения</span>
          </span>
          <button type="button" className="update-toast-btn" onClick={applySwUpdate}>
            Обновить
          </button>
          <button
            type="button"
            className="update-toast-close"
            aria-label="Скрыть уведомление"
            onClick={() => setUpdateHidden(true)}
          >
            <IconX size={15} />
          </button>
        </div>
      )}

      {showOnboarding && <Onboarding onSetupAI={handleOnboardingSetup} onTryDemo={handleOnboardingDemo} />}
    </div>
  );
}
