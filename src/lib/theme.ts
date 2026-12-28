export type Theme = 'light' | 'dark';

const THEME_KEY = 'punch.theme.v1';

export const THEME_META_COLOR: Record<Theme, string> = {
  light: '#f6f1fb',
  dark: '#090914',
};

function parseTheme(value: string | null | undefined): Theme | null {
  return value === 'light' || value === 'dark' ? value : null;
}

/** Сохранённый пользователем выбор темы; null — пользователь ещё не переключал вручную. */
export function savedTheme(): Theme | null {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return null;
  }
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* приватный режим или переполненное хранилище — просто не сохраняем */
  }
}

export function systemTheme(): Theme {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'dark';
  }
}

/** Тема для первого рендера: сохранённый выбор → тема из инлайн-скрипта → тёмная «неоновая сцена» по умолчанию. */
export function initialTheme(): Theme {
  const saved = savedTheme();
  if (saved) return saved;
  const fromMarkup = parseTheme(typeof document !== 'undefined' ? document.documentElement.dataset.theme : null);
  return fromMarkup ?? 'dark';
}

/** Применяет тему к документу и синхронизирует цвет системной панели браузера. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_META_COLOR[theme]);
}
