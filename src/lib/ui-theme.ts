/**
 * Тема интерфейса (карточка t_8018b91c): «как в системе» (по умолчанию), светлая или тёмная.
 *
 * Inline-скрипт в `<head>` до первой отрисовки ставит на `<html>` действующую тему —
 * `data-ui-theme="light" | "dark"`: ручной выбор из хранилища, иначе `prefers-color-scheme`
 * (без `matchMedia` — тёмная, как в tokens.css). Он же синхронизирует `<meta name="theme-color">`.
 * В режиме «как в системе» тема меняется вслед за системной схемой на открытой странице.
 *
 * Светлые токены в tokens.css: `:root[data-ui-theme="light"]` (с JS решает атрибут) и
 * `@media (prefers-color-scheme: light)` для `:root` без атрибута (без JS — системная схема).
 */
import { createSafeStorage, type StorageBackend } from './safe-storage';
import { serializeForInlineScript, type UiKey, type UiStorageFactory } from './ui-locale';

export const UI_THEME_MODES = ['system', 'light', 'dark'] as const;
export type UiThemeMode = (typeof UI_THEME_MODES)[number];
export type UiTheme = Exclude<UiThemeMode, 'system'>;

export const UI_THEME_STORAGE_KEY = 'twow:ui-theme';
/** Цвет панели браузера: тёмный — как в манифесте PWA, светлый — фон светлой темы. */
export const UI_THEME_COLORS: Readonly<Record<UiTheme, string>> = {
  dark: '#14201a',
  light: '#f4f1ea',
};
/** Подписи режимов в селекте — ключи словаря интерфейса. */
export const UI_THEME_LABELS = {
  system: 'theme.system',
  light: 'theme.light',
  dark: 'theme.dark',
} as const satisfies Record<UiThemeMode, UiKey>;

export interface UiThemeConfig {
  readonly storageKey: string;
  readonly colors: Readonly<Record<string, string>>;
}

/** Минимум окружения браузера, который нужен рантайму (в unit-тестах — подмена). */
export interface UiThemeHost {
  readonly document: Document;
  readonly localStorage?: StorageBackend | undefined;
  readonly matchMedia?: ((query: string) => MediaQueryList) | undefined;
}

export interface UiThemeRuntime {
  /** `system`, `light` или `dark`. */
  readonly mode: string;
  /** Подключить селект. Вызывается один раз сразу после разметки оболочки. */
  mount(): void;
  /** Сменить режим на месте: ручной сохраняется, `system` снимает сохранение. */
  setMode(next: string): void;
}

/**
 * Рантайм темы. Функция **самодостаточна**: она попадает в inline-скрипт через `toString()`,
 * поэтому обращается только к аргументам и глобальным объектам браузера. `localStorage` —
 * только через `createStorage` (`createSafeStorage` без пробы записи, как у языка).
 */
export function installUiTheme(
  cfg: UiThemeConfig,
  host: UiThemeHost,
  createStorage: UiStorageFactory,
): UiThemeRuntime {
  const doc = host.document;
  const isManual = (value: unknown): value is 'light' | 'dark' =>
    value === 'light' || value === 'dark';

  const storage = createStorage(() => host.localStorage, false);
  /** Сохранённый ручной выбор или «как в системе». Без хранилища — выбор из памяти. */
  const savedMode = (): string => {
    const saved = storage.get(cfg.storageKey);
    return isManual(saved) ? saved : 'system';
  };
  let mode = savedMode();

  let system: MediaQueryList | undefined;
  try {
    system = host.matchMedia?.('(prefers-color-scheme: light)');
  } catch {
    // Системная схема неизвестна — тёмная тема.
  }

  const select = () => doc.querySelector<HTMLSelectElement>('[data-ui-theme-select]');

  const apply = () => {
    const theme = isManual(mode) ? mode : system?.matches ? 'light' : 'dark';
    doc.documentElement.setAttribute('data-ui-theme', theme);
    const color = cfg.colors[theme];
    if (color) {
      doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
        meta.content = color;
      });
    }
    // Браузер мог восстановить в селекте значение из истории.
    const el = select();
    if (el && el.value !== mode) el.value = mode;
  };

  const setMode = (next: string) => {
    if (next !== 'system' && !isManual(next)) return;
    mode = next;
    // Не сохранилось — режим всё равно действует до перезагрузки.
    if (isManual(next)) storage.set(cfg.storageKey, next);
    else storage.remove(cfg.storageKey);
    apply();
  };

  apply();
  try {
    if (typeof system?.addEventListener === 'function') system.addEventListener('change', apply);
    // Старый MediaQueryList (Safari < 14) — устаревший addListener.
    else if (typeof system?.addListener === 'function') system.addListener(apply);
  } catch {
    // Подписаться не удалось: тема просто не меняется на лету.
  }

  const mount = () => {
    const el = select();
    el?.addEventListener('change', () => setMode(el.value));
    // Возврат из bfcache: режим могли сменить в другой вкладке. Хранилище только читается.
    doc.defaultView?.addEventListener('pageshow', (event) => {
      if (event.persisted) mode = savedMode();
      apply();
    });
    apply();
  };

  return {
    get mode() {
      return mode;
    },
    mount,
    setMode,
  };
}

export function uiThemeConfig(): UiThemeConfig {
  return { storageKey: UI_THEME_STORAGE_KEY, colors: UI_THEME_COLORS };
}

/** Глобальная переменная, через которую скрипт в `<head>` передаёт рантайм скрипту в `<body>`. */
const GLOBAL = '__twowUiTheme';

/**
 * Inline-скрипт для `<head>` после `<meta name="theme-color">`: тема до первой отрисовки.
 * Сбой рантайма — явно тёмная тема, как и у рантайма без `matchMedia`.
 */
export function uiThemeHeadScript(cfg: UiThemeConfig = uiThemeConfig()): string {
  return (
    `try{window.${GLOBAL}=(${installUiTheme.toString()})(${serializeForInlineScript(cfg)},window,` +
    `${createSafeStorage.toString()})}` +
    `catch(e){document.documentElement.setAttribute('data-ui-theme','dark')}`
  );
}

/** Inline-скрипт сразу после разметки оболочки: подключить селект. */
export const UI_THEME_MOUNT_SCRIPT = `window.${GLOBAL}&&window.${GLOBAL}.mount()`;
