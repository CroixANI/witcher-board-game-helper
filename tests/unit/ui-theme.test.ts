// @vitest-environment happy-dom
// Тема интерфейса (карточка t_8018b91c): выбор режима, системная схема, хранилище, inline-скрипты.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSafeStorage } from '../../src/lib/safe-storage';
import {
  installUiTheme,
  UI_THEME_COLORS,
  UI_THEME_MOUNT_SCRIPT,
  UI_THEME_STORAGE_KEY,
  uiThemeConfig,
  uiThemeHeadScript,
  type UiThemeHost,
} from '../../src/lib/ui-theme';

const KEY = UI_THEME_STORAGE_KEY;
const root = () => document.documentElement;
const theme = () => root().getAttribute('data-ui-theme');
const metas = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.content);
const select = () => document.querySelector<HTMLSelectElement>('[data-ui-theme-select]')!;

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const throwingStorage = {
  getItem: (): string | null => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

/** Системная схема, которую можно менять на лету (как `emulateMedia`). */
function systemScheme(initial: 'light' | 'dark') {
  let scheme = initial;
  const listeners = new Set<() => void>();
  const list = {
    get matches() {
      return scheme === 'light';
    },
    addEventListener: (_type: string, listener: () => void) => void listeners.add(listener),
  };
  return {
    matchMedia: vi.fn((query: string) => {
      expect(query).toBe('(prefers-color-scheme: light)');
      return list as unknown as MediaQueryList;
    }),
    set(next: 'light' | 'dark') {
      scheme = next;
      listeners.forEach((listener) => listener());
    },
  };
}

function install(
  scheme: 'light' | 'dark',
  localStorage: UiThemeHost['localStorage'] = memoryStorage(),
) {
  const system = systemScheme(scheme);
  const host: UiThemeHost = { document, localStorage, matchMedia: system.matchMedia };
  return { system, runtime: installUiTheme(uiThemeConfig(), host, createSafeStorage) };
}

const view = () => document.defaultView!;
const spyWindowListeners = () => vi.spyOn(view(), 'addEventListener');
let windowListeners: ReturnType<typeof spyWindowListeners>;

function pageShow(persisted: boolean) {
  view().dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
}

beforeEach(() => {
  root().removeAttribute('data-ui-theme');
  document.head.innerHTML = `
    <meta name="theme-color" content="ssr-light" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="ssr-dark">`;
  document.body.innerHTML = `
    <select data-ui-theme-select>
      <option value="system">system</option><option value="light">light</option>
      <option value="dark">dark</option>
    </select>`;
  windowListeners = spyWindowListeners();
});

afterEach(() => {
  for (const [type, listener] of windowListeners.mock.calls) {
    view().removeEventListener(type, listener);
  }
  windowListeners.mockRestore();
  document.head.replaceChildren();
  document.body.replaceChildren();
});

describe('выбор темы', () => {
  it.each(['light', 'dark'] as const)('без выбора — система (%s), meta синхронизирована', (s) => {
    const { runtime } = install(s);
    expect(runtime.mode).toBe('system');
    expect(theme()).toBe(s);
    expect(metas()).toEqual([UI_THEME_COLORS[s], UI_THEME_COLORS[s]]);
  });

  it('сохранённый ручной выбор главнее системы; невалидный игнорируется', () => {
    expect(install('dark', memoryStorage({ [KEY]: 'light' })).runtime.mode).toBe('light');
    expect(theme()).toBe('light');
    for (const saved of ['purple', 'system', 'Light', '']) {
      const { runtime } = install('dark', memoryStorage({ [KEY]: saved }));
      expect(runtime.mode, saved).toBe('system');
      expect(theme(), saved).toBe('dark');
    }
  });

  it('без matchMedia или при его ошибке — тёмная', () => {
    const host = (matchMedia: UiThemeHost['matchMedia']): UiThemeHost => ({
      document,
      localStorage: memoryStorage(),
      matchMedia,
    });
    installUiTheme(uiThemeConfig(), host(undefined), createSafeStorage);
    expect(theme()).toBe('dark');
    root().removeAttribute('data-ui-theme');
    const broken = () => {
      throw new Error('нет matchMedia');
    };
    installUiTheme(uiThemeConfig(), host(broken), createSafeStorage);
    expect(theme()).toBe('dark');
  });

  it('хранилище — через фабрику SafeStorage без пробы записи', () => {
    const storage = memoryStorage();
    const factory = vi.fn(createSafeStorage);
    const { matchMedia } = systemScheme('dark');
    installUiTheme(uiThemeConfig(), { document, localStorage: storage, matchMedia }, factory);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(factory.mock.calls[0]?.[0]?.()).toBe(storage);
    expect(factory.mock.calls[0]?.[1]).toBe(false);
  });
});

describe('смена режима', () => {
  it('ручной режим сохраняется, system снимает сохранение; невалидный игнорируется', () => {
    const storage = memoryStorage();
    const { runtime } = install('dark', storage);
    runtime.setMode('light');
    expect(storage.data.get(KEY)).toBe('light');
    expect(theme()).toBe('light');
    expect(metas()).toEqual([UI_THEME_COLORS.light, UI_THEME_COLORS.light]);

    runtime.setMode('purple');
    expect(runtime.mode).toBe('light');

    runtime.setMode('system');
    expect(storage.data.has(KEY)).toBe(false);
    expect(theme()).toBe('dark');
  });

  it('system следует за системной схемой на лету, ручной выбор — нет', () => {
    const { runtime, system } = install('dark');
    system.set('light');
    expect(theme()).toBe('light');

    runtime.setMode('dark');
    system.set('dark');
    system.set('light');
    expect(theme()).toBe('dark');
  });

  it('недоступное хранилище: выбор работает в памяти', () => {
    const { runtime } = install('dark', throwingStorage);
    runtime.setMode('light');
    expect(runtime.mode).toBe('light');
    expect(theme()).toBe('light');
  });
});

describe('mount и pageshow', () => {
  it('селект показывает режим, смена в селекте применяется', () => {
    const storage = memoryStorage({ [KEY]: 'dark' });
    install('light', storage).runtime.mount();
    expect(select().value).toBe('dark');

    select().value = 'system';
    select().dispatchEvent(new Event('change'));
    expect(theme()).toBe('light');
    expect(storage.data.has(KEY)).toBe(false);
  });

  it('возврат из bfcache: выбор из другой вкладки применяется, селект синхронизируется', () => {
    const storage = memoryStorage({ [KEY]: 'dark' });
    const { runtime } = install('light', storage);
    runtime.mount();

    storage.data.delete(KEY);
    pageShow(true);
    expect(runtime.mode).toBe('system');
    expect(theme()).toBe('light');

    select().value = 'dark'; // браузер восстановил форму из истории
    pageShow(false);
    expect(select().value).toBe('system');
  });

  it('pageshow при недоступном хранилище не теряет выбор из памяти', () => {
    const { runtime } = install('dark', throwingStorage);
    runtime.mount();
    runtime.setMode('light');
    pageShow(true);
    expect(runtime.mode).toBe('light');
    expect(select().value).toBe('light');
  });
});

describe('inline-скрипты страницы', () => {
  it('скрипт <head> самодостаточен: сохранённая тема — до mount, mount подключает селект', () => {
    const script = uiThemeHeadScript();
    expect(script).not.toMatch(/<\/script/i);
    localStorage.setItem(KEY, 'light');
    try {
      new Function(script)();
      expect(theme()).toBe('light');
      new Function(UI_THEME_MOUNT_SCRIPT)();
      expect(select().value).toBe('light');
    } finally {
      localStorage.removeItem(KEY);
      delete (window as unknown as Record<string, unknown>)['__twowUiTheme'];
    }
  });

  it('конфиг: согласованный ключ и цвета theme-color', () => {
    expect(KEY).toBe('twow:ui-theme');
    expect(UI_THEME_COLORS).toEqual({ dark: '#14201a', light: '#f4f1ea' });
    expect(uiThemeConfig().storageKey).toBe(KEY);
  });
});
