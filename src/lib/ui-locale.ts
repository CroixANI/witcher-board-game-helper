/**
 * Язык интерфейса общей оболочки и главной (карточка t_0c46d115): RU, EN или PL.
 *
 * Переводится только оболочка (шапка, навигация, футер, главная). Разделы с правилами, FAQ и
 * мастерами остаются русскими страницами с `lang="ru"`: в EN/PL ссылки на них и сами страницы
 * получают пометку «раздел на русском». Язык интерфейса (`data-ui-locale` на `<html>`) отделён
 * от языка текста (`textLang` словаря): пока все словари содержат русские строки.
 *
 * Статический сайт: SSR всегда рендерит русский фолбэк, а inline-скрипт в `<head>` до первой
 * отрисовки выбирает язык (сохранённый выбор → `navigator.language` → EN) и после разметки
 * синхронно подменяет строки. Без JS остаётся русский интерфейс.
 */
import { createSafeStorage, type SafeStorage, type StorageBackend } from './safe-storage';
import { en } from './ui-strings/en';
import { pl } from './ui-strings/pl';
import { ru } from './ui-strings/ru';

export const UI_LOCALES = ['ru', 'en', 'pl'] as const;
export type UiLocale = (typeof UI_LOCALES)[number];

/** Язык, который отдаёт SSR (и который остаётся без JS). */
export const UI_LOCALE_SSR: UiLocale = 'ru';
/** Язык, если ни сохранённый выбор, ни язык браузера не поддерживаются. */
export const UI_LOCALE_FALLBACK: UiLocale = 'en';
export const UI_LOCALE_STORAGE_KEY = 'twow:ui-locale';
/** Событие на `document` после смены языка на лету; `detail` — новый язык. */
export const UI_LOCALE_EVENT = 'twow:ui-locale';

/** Названия языков в селекте — самоназвания, их не переводят. */
export const UI_LOCALE_NAMES: Readonly<Record<UiLocale, string>> = {
  ru: 'Русский',
  en: 'English',
  pl: 'Polski',
};

/** Все пользовательские строки оболочки и главной. Ключи `home.*` нужны только на главной. */
export interface UiStrings {
  /** Имя сайта: шапка, суффикс заголовка вкладки, заголовок главной. */
  'site.name': string;
  /** Имя ярлыка на домашнем экране iOS. */
  'site.shortName': string;
  /** Описание страницы, если она не задала своё. */
  'site.description': string;
  'shell.skipLink': string;
  'shell.navLabel': string;
  'shell.localeLabel': string;
  /** Видимая подпись селекта темы (src/lib/ui-theme.ts). */
  'shell.themeLabel': string;
  'theme.system': string;
  'theme.light': string;
  'theme.dark': string;
  'nav.setup': string;
  'nav.turn': string;
  'nav.reference': string;
  'nav.faq': string;
  'footer.disclaimer': string;
  'footer.board': string;
  'footer.about': string;
  'offline.ready': string;
  'offline.offline': string;
  /** Короткий бейдж у ссылки на русский раздел. */
  'ruMark.badge': string;
  /** То же для скринридера (бейдж скрыт от него). */
  'ruMark.label': string;
  /** Заметка вверху русского раздела. */
  'ruMark.pageNote': string;
  /** Страница 404 (src/pages/404.astro). */
  'notFound.heading': string;
  'notFound.message': string;
  'notFound.home': string;
  'home.heading': string;
  'home.lead': string;
  'home.setup.title': string;
  'home.setup.hint': string;
  'home.turn.title': string;
  'home.turn.hint': string;
  'home.notMyTurn.title': string;
  'home.notMyTurn.hint': string;
  'home.more': string;
  'home.more.board': string;
  'home.more.reference': string;
  'home.more.rules': string;
  'home.more.faq': string;
}

export type UiKey = keyof UiStrings;

export interface UiDictionary {
  /** Язык, на котором фактически написаны строки словаря (атрибут `lang`). */
  readonly textLang: UiLocale;
  readonly strings: Readonly<UiStrings>;
}

export const UI_DICTIONARIES: Readonly<Record<UiLocale, UiDictionary>> = { ru, en, pl };

/** Строки, которые рендерит SSR. */
export const UI_SSR_STRINGS = UI_DICTIONARIES[UI_LOCALE_SSR].strings;

/** Словарь в том виде, в каком он попадает в inline-скрипт страницы. */
export interface UiRuntimeDictionary {
  readonly textLang: string;
  readonly strings: Readonly<Partial<Record<UiKey, string>>>;
}

export interface UiRuntimeConfig {
  readonly locales: readonly string[];
  readonly ssrLocale: string;
  readonly fallback: string;
  readonly storageKey: string;
  readonly eventName: string;
  readonly dictionaries: Readonly<Record<string, UiRuntimeDictionary>>;
  /** Заголовок внутренней страницы (к нему добавляется имя сайта); `null` — главная. */
  readonly pageTitle: string | null;
  /** Главная целиком из словаря: `lang` документа берётся из `textLang`. */
  readonly home: boolean;
}

/** Минимум окружения браузера, который нужен рантайму (в unit-тестах — подмена). */
export interface UiLocaleHost {
  readonly document: Document;
  readonly navigator?: { readonly language?: string | undefined } | undefined;
  readonly localStorage?: StorageBackend | undefined;
}

/**
 * Фабрика хранилища; в рантайм передаётся `createSafeStorage` (в т. ч. в inline-скрипт).
 * Рантайм вызывает её с `probeWrites = false`: переполненное хранилище не прячет сохранённый язык.
 */
export type UiStorageFactory = (
  getBackend: () => StorageBackend | undefined,
  probeWrites?: boolean,
) => SafeStorage;

export interface UiLocaleRuntime {
  readonly locale: string;
  /** Применить словарь к готовой разметке и подключить селект. Вызывается один раз в конце `<body>`. */
  mount(): void;
  /** Сменить язык на месте (без перезагрузки) и запомнить выбор. */
  setLocale(next: string): void;
}

/**
 * Рантайм языка интерфейса. Функция **самодостаточна**: она попадает в inline-скрипт через
 * `toString()`, поэтому не обращается к импортам и переменным модуля — только к аргументам
 * и глобальным объектам браузера. `localStorage` — только через `createStorage`
 * (`createSafeStorage`, REVIEW.md), он же гасит ошибки хранилища.
 *
 * Разметка: `data-i18n="ключ"` — заменить текст (только листовые элементы, через `textContent`);
 * `data-i18n-attr="атрибут:ключ …"` — заменить атрибуты; `[data-ui-locale-select]` — селект.
 */
export function installUiLocale(
  cfg: UiRuntimeConfig,
  host: UiLocaleHost,
  createStorage: UiStorageFactory,
): UiLocaleRuntime {
  const doc = host.document;
  const root = doc.documentElement;
  const isLocale = (value: unknown): value is string =>
    typeof value === 'string' && cfg.locales.includes(value);

  const storage = createStorage(() => host.localStorage, false);
  const stored = storage.get(cfg.storageKey);
  let primary = '';
  try {
    primary = (String(host.navigator?.language ?? '').split('-')[0] ?? '').toLowerCase();
  } catch {
    // Язык браузера недоступен — фолбэк.
  }

  let locale = isLocale(stored) ? stored : isLocale(primary) ? primary : cfg.fallback;
  root.setAttribute('data-ui-locale', locale);
  // До применения словаря строки SSR-языка спрятаны защитным inline-CSS (BaseLayout).
  if (locale !== cfg.ssrLocale) root.setAttribute('data-ui-pending', '');

  const select = () => doc.querySelector<HTMLSelectElement>('[data-ui-locale-select]');

  const apply = () => {
    const dict = cfg.dictionaries[locale];
    if (!dict) return;
    const strings: Readonly<Record<string, string | undefined>> = dict.strings;
    doc.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
      const value = strings[el.getAttribute('data-i18n') ?? ''];
      if (value === undefined) return;
      el.textContent = value;
      el.lang = dict.textLang;
    });
    doc.querySelectorAll<HTMLElement>('[data-i18n-attr]').forEach((el) => {
      for (const pair of (el.getAttribute('data-i18n-attr') ?? '').split(/\s+/)) {
        const sep = pair.indexOf(':');
        const value = sep > 0 ? strings[pair.slice(sep + 1)] : undefined;
        if (value === undefined) continue;
        el.setAttribute(pair.slice(0, sep), value);
        // Язык локализованных атрибутов (aria-label, тексты статуса офлайна) — язык словаря.
        el.lang = dict.textLang;
      }
    });
    const site = strings['site.name'] ?? '';
    doc.title = cfg.pageTitle === null ? site : `${cfg.pageTitle} · ${site}`;
    if (cfg.home) root.lang = dict.textLang;
    root.setAttribute('data-ui-locale', locale);
    const el = select();
    if (el) el.value = locale;
  };

  const show = (next: string) => {
    locale = next;
    apply();
    doc.dispatchEvent(new CustomEvent(cfg.eventName, { detail: next }));
  };

  const setLocale = (next: string) => {
    if (!isLocale(next)) return;
    // Не сохранилось — язык всё равно сменится до перезагрузки.
    storage.set(cfg.storageKey, next);
    show(next);
  };

  /**
   * Возврат из bfcache: скрипты не перезапускаются, а язык могли сменить в другой вкладке.
   * Сохранённый выбор только читается; без валидного выбора остаётся язык документа.
   */
  const onPageShow = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    const saved = storage.get(cfg.storageKey);
    if (isLocale(saved) && saved !== locale) {
      show(saved);
      return;
    }
    // Браузер мог восстановить в селекте значение из истории.
    const el = select();
    if (el && el.value !== locale) el.value = locale;
  };

  const mount = () => {
    try {
      apply();
      const el = select();
      el?.addEventListener('change', () => setLocale(el.value));
      doc.defaultView?.addEventListener('pageshow', onPageShow);
      // Селект показывается, только когда словарь применён и смена языка подключена.
      root.setAttribute('data-ui-ready', '');
    } finally {
      // Даже при сбое страница не должна остаться со спрятанными строками.
      root.removeAttribute('data-ui-pending');
    }
  };

  return {
    get locale() {
      return locale;
    },
    mount,
    setLocale,
  };
}

/**
 * JSON для вставки внутрь `<script>`: `<` заменяется JSON-эскейпом (обратный слэш + `u003c`), поэтому строка словаря не
 * может закрыть тег или открыть `<!--`. `>` и `&` внутри `<script>` безопасны, а U+2028/U+2029
 * в строковых литералах допустимы с ES2019 (JSON superset) — во всех поддерживаемых браузерах.
 */
export function serializeForInlineScript(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', String.fromCharCode(92) + 'u003c');
}

/** Конфигурация страницы: на внутренних страницах ключи главной не нужны. */
export function uiRuntimeConfig({
  pageTitle,
  home,
}: Pick<UiRuntimeConfig, 'pageTitle' | 'home'>): UiRuntimeConfig {
  const dictionaries: Record<string, UiRuntimeDictionary> = {};
  for (const locale of UI_LOCALES) {
    const { textLang, strings } = UI_DICTIONARIES[locale];
    dictionaries[locale] = {
      textLang,
      strings: Object.fromEntries(
        Object.entries(strings).filter(([key]) => home || !key.startsWith('home.')),
      ),
    };
  }
  return {
    locales: UI_LOCALES,
    ssrLocale: UI_LOCALE_SSR,
    fallback: UI_LOCALE_FALLBACK,
    storageKey: UI_LOCALE_STORAGE_KEY,
    eventName: UI_LOCALE_EVENT,
    dictionaries,
    pageTitle,
    home,
  };
}

/** Глобальная переменная, через которую скрипт в `<head>` передаёт рантайм скрипту в `<body>`. */
const GLOBAL = '__twowUiLocale';

/** Inline-скрипт для `<head>`: выбрать язык до первой отрисовки. */
export function uiLocaleHeadScript(cfg: UiRuntimeConfig): string {
  return (
    `try{window.${GLOBAL}=(${installUiLocale.toString()})(${serializeForInlineScript(cfg)},window,` +
    `${createSafeStorage.toString()})}` +
    `catch(e){document.documentElement.removeAttribute('data-ui-pending')}`
  );
}

/** Inline-скрипт в конце `<body>`: применить словарь к уже разобранной разметке. */
export const UI_LOCALE_MOUNT_SCRIPT = `window.${GLOBAL}&&window.${GLOBAL}.mount()`;
