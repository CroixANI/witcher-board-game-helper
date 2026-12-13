// @vitest-environment happy-dom
// Язык интерфейса оболочки (карточка t_0c46d115): выбор языка, применение словаря, inline-скрипты.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSafeStorage } from '../../src/lib/safe-storage';
import {
  installUiLocale,
  serializeForInlineScript,
  UI_DICTIONARIES,
  UI_LOCALE_EVENT,
  UI_LOCALE_FALLBACK,
  UI_LOCALE_MOUNT_SCRIPT,
  UI_LOCALE_SSR,
  UI_LOCALE_STORAGE_KEY,
  UI_LOCALES,
  uiLocaleHeadScript,
  uiRuntimeConfig,
  type UiLocaleHost,
  type UiRuntimeConfig,
} from '../../src/lib/ui-locale';
import { en } from '../../src/lib/ui-strings/en';
import { pl } from '../../src/lib/ui-strings/pl';
import { ru } from '../../src/lib/ui-strings/ru';

const root = () => document.documentElement;

/** Тестовые словари с различимыми значениями: проверяем механизм, а не тексты. */
function testConfig(overrides: Partial<UiRuntimeConfig> = {}): UiRuntimeConfig {
  const dict = (locale: string) => ({
    textLang: locale,
    strings: {
      'site.name': `site-${locale}`,
      'nav.setup': `<b>setup-${locale}</b>`,
      'shell.navLabel': `nav-${locale}`,
      'shell.localeLabel': `locale-${locale}`,
    },
  });
  return {
    locales: ['ru', 'en', 'pl'],
    ssrLocale: 'ru',
    fallback: 'en',
    storageKey: 'test:ui-locale',
    eventName: 'test:ui-locale',
    dictionaries: { ru: dict('ru'), en: dict('en'), pl: dict('pl') },
    pageTitle: 'Страница',
    home: false,
    ...overrides,
  };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

function host(
  language: string | undefined,
  localStorage: UiLocaleHost['localStorage'] = memoryStorage(),
): UiLocaleHost {
  return { document, navigator: { language }, localStorage };
}

/** Рантайм с настоящей обёрткой хранилища — как в inline-скрипте страницы. */
function install(cfg: UiRuntimeConfig, h: UiLocaleHost) {
  return installUiLocale(cfg, h, createSafeStorage);
}

const throwingStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

function renderShell() {
  document.title = 'SSR';
  document.body.innerHTML = `
    <nav data-i18n-attr="aria-label:shell.navLabel" aria-label="ssr">
      <a href="#"><span data-i18n="nav.setup">ssr</span><span id="badge">RU</span></a>
    </nav>
    <select data-ui-locale-select data-i18n-attr="aria-label:shell.localeLabel">
      <option value="ru">ru</option><option value="en">en</option><option value="pl">pl</option>
    </select>
    <span data-i18n="missing.key">ssr-missing</span>
    <div id="wizard">состояние мастера</div>`;
}

beforeEach(() => {
  for (const attr of ['data-ui-locale', 'data-ui-pending', 'data-ui-ready', 'lang']) {
    root().removeAttribute(attr);
  }
  renderShell();
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('словари интерфейса', () => {
  it('три независимых словаря с одинаковым набором непустых ключей', () => {
    expect(Object.keys(UI_DICTIONARIES).sort()).toEqual([...UI_LOCALES].sort());
    const keys = Object.keys(ru.strings).sort();
    for (const dict of [en, pl]) {
      expect(dict).not.toBe(ru);
      expect(dict.strings).not.toBe(ru.strings);
      expect(Object.keys(dict.strings).sort()).toEqual(keys);
    }
    for (const dict of [ru, en, pl]) {
      for (const value of Object.values(dict.strings)) expect(value.trim()).not.toBe('');
    }
  });

  it('язык текста словаря — один из поддерживаемых; русский словарь — на русском', () => {
    // EN/PL переводятся отдельными PR: каждый меняет только свой словарь и его textLang.
    expect(ru.textLang).toBe('ru');
    for (const dict of [ru, en, pl]) expect(UI_LOCALES).toContain(dict.textLang);
  });

  it('SSR — русский, фолбэк — английский', () => {
    expect(UI_LOCALE_SSR).toBe('ru');
    expect(UI_LOCALE_FALLBACK).toBe('en');
  });
});

describe('выбор языка', () => {
  it.each([
    ['ru-RU', 'ru'],
    ['en-US', 'en'],
    ['pl-PL', 'pl'],
    ['PL', 'pl'],
    ['fr-FR', 'en'],
    ['', 'en'],
    [undefined, 'en'],
  ])('navigator.language %s → %s', (language, expected) => {
    expect(install(testConfig(), host(language)).locale).toBe(expected);
    expect(root().dataset['uiLocale']).toBe(expected);
  });

  it('сохранённый валидный выбор главнее языка браузера', () => {
    const storage = memoryStorage({ 'test:ui-locale': 'pl' });
    expect(install(testConfig(), host('ru-RU', storage)).locale).toBe('pl');
  });

  it('невалидный сохранённый выбор игнорируется', () => {
    for (const saved of ['de', 'PL', 'pl-PL', '']) {
      const storage = memoryStorage({ 'test:ui-locale': saved });
      expect(install(testConfig(), host('ru-RU', storage)).locale, saved).toBe('ru');
    }
  });

  it('хранилище — только через переданную фабрику SafeStorage', () => {
    const storage = memoryStorage({ 'test:ui-locale': 'pl' });
    const factory = vi.fn(createSafeStorage);
    const runtime = installUiLocale(testConfig(), host('ru-RU', storage), factory);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(factory.mock.calls[0]?.[0]).toBeTypeOf('function');
    expect(factory.mock.calls[0]?.[0]?.()).toBe(storage);
    expect(runtime.locale).toBe('pl');
    runtime.setLocale('en');
    expect(storage.data.get('test:ui-locale')).toBe('en');
  });

  it('ошибки хранилища и отсутствие navigator не ломают выбор', () => {
    expect(install(testConfig(), host('pl-PL', throwingStorage)).locale).toBe('pl');
    const broken: UiLocaleHost = {
      document,
      get navigator(): UiLocaleHost['navigator'] {
        throw new Error('нет navigator');
      },
      get localStorage(): UiLocaleHost['localStorage'] {
        throw new Error('SecurityError');
      },
    };
    expect(install(testConfig(), broken).locale).toBe('en');
  });
});

describe('применение словаря', () => {
  it('до mount строки спрятаны только при языке, отличном от SSR', () => {
    install(testConfig(), host('ru-RU'));
    expect(root().hasAttribute('data-ui-pending')).toBe(false);

    const runtime = install(testConfig(), host('pl-PL'));
    expect(root().hasAttribute('data-ui-pending')).toBe(true);
    expect(root().hasAttribute('data-ui-ready')).toBe(false);
    runtime.mount();
    expect(root().hasAttribute('data-ui-pending')).toBe(false);
    expect(root().hasAttribute('data-ui-ready')).toBe(true);
  });

  it('текст — через textContent, атрибуты, заголовок, селект; неизвестные ключи не трогает', () => {
    install(testConfig(), host('pl-PL')).mount();
    const label = document.querySelector('[data-i18n="nav.setup"]')!;
    expect(label.textContent).toBe('<b>setup-pl</b>');
    expect(label.querySelector('b')).toBeNull();
    expect(label.getAttribute('lang')).toBe('pl');
    expect(document.getElementById('badge')).not.toBeNull();
    expect(document.querySelector('nav')!.getAttribute('aria-label')).toBe('nav-pl');
    expect(document.querySelector('[data-i18n="missing.key"]')!.textContent).toBe('ssr-missing');
    expect(document.title).toBe('Страница · site-pl');
    expect(document.querySelector('select')!.value).toBe('pl');
    expect(root().getAttribute('lang')).toBeNull();
  });

  it('на главной заголовок — имя сайта, lang документа — язык текста словаря', () => {
    install(testConfig({ pageTitle: null, home: true }), host('en-US')).mount();
    expect(document.title).toBe('site-en');
    expect(root().lang).toBe('en');
  });

  it('смена в селекте: на месте, с сохранением и событием; остальной DOM не пересоздаётся', () => {
    const storage = memoryStorage();
    install(testConfig(), host('ru-RU', storage)).mount();
    const wizard = document.getElementById('wizard');
    const listener = vi.fn();
    document.addEventListener('test:ui-locale', listener);

    const select = document.querySelector('select')!;
    select.value = 'en';
    select.dispatchEvent(new Event('change'));

    expect(root().dataset['uiLocale']).toBe('en');
    expect(storage.data.get('test:ui-locale')).toBe('en');
    expect(document.querySelector('[data-i18n="nav.setup"]')!.textContent).toBe('<b>setup-en</b>');
    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0]![0] as CustomEvent).detail).toBe('en');
    expect(document.getElementById('wizard')).toBe(wizard);
    expect(wizard!.textContent).toBe('состояние мастера');
    document.removeEventListener('test:ui-locale', listener);
  });

  it('ошибка записи в хранилище не мешает сменить язык; невалидный язык игнорируется', () => {
    const runtime = install(testConfig(), host('ru-RU', throwingStorage));
    runtime.mount();
    runtime.setLocale('pl');
    expect(runtime.locale).toBe('pl');
    runtime.setLocale('de');
    expect(runtime.locale).toBe('pl');
    expect(root().dataset['uiLocale']).toBe('pl');
  });
});

describe('inline-скрипты страницы', () => {
  it('сериализация не даёт закрыть <script> и сохраняет значение', () => {
    const value = {
      text: '</script><script>alert(1)</script> <!-- & >',
      separators: `a${String.fromCharCode(0x2028)}b${String.fromCharCode(0x2029)}c`,
    };
    const json = serializeForInlineScript(value);
    expect(json.includes('<')).toBe(false);
    expect(JSON.parse(json)).toEqual(value);
    // Результат — валидный JS-литерал: так он и попадает в inline-скрипт.
    expect(new Function(`return ${json}`)()).toEqual(value);
  });

  it('конфиг: ключи главной только на главной', () => {
    const inner = uiRuntimeConfig({ pageTitle: 'Правила', home: false });
    const home = uiRuntimeConfig({ pageTitle: null, home: true });
    for (const locale of UI_LOCALES) {
      const innerKeys = Object.keys(inner.dictionaries[locale]!.strings);
      expect(innerKeys).toContain('site.name');
      expect(innerKeys.filter((key) => key.startsWith('home.'))).toEqual([]);
      expect(home.dictionaries[locale]!.strings).toEqual(UI_DICTIONARIES[locale].strings);
    }
    expect(inner.storageKey).toBe(UI_LOCALE_STORAGE_KEY);
    expect(inner.eventName).toBe(UI_LOCALE_EVENT);
  });

  it('скрипт <head> самодостаточен: работает вне модуля, mount применяет словарь', () => {
    const script = uiLocaleHeadScript(uiRuntimeConfig({ pageTitle: 'Правила', home: false }));
    expect(script).not.toMatch(/<\/script/i);
    localStorage.setItem(UI_LOCALE_STORAGE_KEY, 'pl');
    try {
      new Function(script)();
      expect(root().dataset['uiLocale']).toBe('pl');
      new Function(UI_LOCALE_MOUNT_SCRIPT)();
      expect(root().hasAttribute('data-ui-ready')).toBe(true);
      expect(document.title).toBe(`Правила · ${pl.strings['site.name']}`);
      expect(document.querySelector('[data-i18n="nav.setup"]')!.textContent).toBe(
        pl.strings['nav.setup'],
      );
    } finally {
      localStorage.removeItem(UI_LOCALE_STORAGE_KEY);
      delete (window as unknown as Record<string, unknown>)['__twowUiLocale'];
    }
  });
});
