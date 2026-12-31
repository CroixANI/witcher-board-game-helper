// @vitest-environment happy-dom
// Индикатор offline-готовности в футере (SPEC 12.5, ROADMAP R6.1).
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { initOfflineStatus, type OfflineStatusEnv } from '../../src/lib/pwa-status';
import { UI_LOCALE_EVENT, UI_SSR_STRINGS } from '../../src/lib/ui-locale';
import { UI_LOCALE_EVENT as UI_LOCALE_EVENT_DIRECT } from '../../src/lib/ui-locale-event';

// Тексты берутся из data-атрибутов элемента (их заполняет словарь интерфейса).
const OFFLINE_READY_TEXT = UI_SSR_STRINGS['offline.ready'];
const OFFLINE_ACTIVE_TEXT = UI_SSR_STRINGS['offline.offline'];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeEnv(online = true) {
  let currentOnline = online;
  const ready = deferred<Pick<ServiceWorkerRegistration, 'active'>>();
  const listeners = new Set<() => void>();
  const localeListeners = new Set<() => void>();
  const env: OfflineStatusEnv = {
    serviceWorker: { ready: ready.promise },
    isOnline: () => currentOnline,
    onNetworkChange: (handler) => {
      listeners.add(handler);
      return () => listeners.delete(handler);
    },
    onLocaleChange: (handler) => {
      localeListeners.add(handler);
      return () => localeListeners.delete(handler);
    },
  };
  return {
    env,
    ready,
    listeners,
    localeListeners,
    setOnline(next: boolean) {
      currentOnline = next;
      for (const listener of listeners) listener();
    },
    changeLocale() {
      for (const listener of localeListeners) listener();
    },
  };
}

function makeEl() {
  const el = document.createElement('p');
  el.hidden = true;
  el.dataset['textReady'] = OFFLINE_READY_TEXT;
  el.dataset['textOffline'] = OFFLINE_ACTIVE_TEXT;
  return el;
}

const flushMicrotasks = () => new Promise<void>((resolve) => queueMicrotask(resolve));

describe('initOfflineStatus', () => {
  it('показывает «Работает offline ✓» после активации SW и реагирует на offline/online', async () => {
    const el = makeEl();
    const { env, ready, setOnline, listeners } = makeEnv(true);

    const stop = initOfflineStatus(el, env);
    expect(el.hidden).toBe(true);

    ready.resolve({ active: {} as ServiceWorker });
    await flushMicrotasks();

    expect(el.hidden).toBe(false);
    expect(el.textContent).toBe(OFFLINE_READY_TEXT);
    expect(el.dataset['offlineState']).toBe('ready');

    setOnline(false);
    expect(el.textContent).toBe(OFFLINE_ACTIVE_TEXT);
    expect(el.dataset['offlineState']).toBe('offline');

    setOnline(true);
    expect(el.textContent).toBe(OFFLINE_READY_TEXT);
    expect(el.dataset['offlineState']).toBe('ready');

    stop();
    expect(listeners.size).toBe(0);
  });

  it('при смене языка перерисовывается текстами из обновлённых атрибутов', async () => {
    const el = makeEl();
    const { env, ready, setOnline, changeLocale, localeListeners } = makeEnv(true);

    const stop = initOfflineStatus(el, env);
    ready.resolve({ active: {} as ServiceWorker });
    await flushMicrotasks();
    expect(localeListeners.size).toBe(1);

    el.dataset['textReady'] = 'ready-pl';
    el.dataset['textOffline'] = 'offline-pl';
    changeLocale();
    expect(el.textContent).toBe('ready-pl');
    setOnline(false);
    expect(el.textContent).toBe('offline-pl');

    stop();
    expect(localeListeners.size).toBe(0);
  });

  it('сразу показывает offline-текст, если сеть уже отсутствует при активации SW', async () => {
    const el = makeEl();
    const { env, ready } = makeEnv(false);

    initOfflineStatus(el, env);
    ready.resolve({ active: {} as ServiceWorker });
    await flushMicrotasks();

    expect(el.hidden).toBe(false);
    expect(el.textContent).toBe(OFFLINE_ACTIVE_TEXT);
    expect(el.dataset['offlineState']).toBe('offline');
  });

  it('остаётся скрытым без элемента, без serviceWorker, без active или при отклонении ready', async () => {
    const onNetworkChange = vi.fn(() => () => {});
    expect(() =>
      initOfflineStatus(null, { serviceWorker: undefined, isOnline: () => true, onNetworkChange }),
    ).not.toThrow();

    const noSwEl = makeEl();
    initOfflineStatus(noSwEl, { serviceWorker: undefined, isOnline: () => true, onNetworkChange });
    expect(noSwEl.hidden).toBe(true);

    const noActiveEl = makeEl();
    const noActive = makeEnv(true);
    initOfflineStatus(noActiveEl, noActive.env);
    noActive.ready.resolve({ active: null });
    await flushMicrotasks();
    expect(noActiveEl.hidden).toBe(true);
    expect(noActive.listeners.size).toBe(0);

    const rejectedEl = makeEl();
    const rejected = makeEnv(true);
    initOfflineStatus(rejectedEl, rejected.env);
    rejected.ready.reject(new Error('SecurityError'));
    await flushMicrotasks();
    expect(rejectedEl.hidden).toBe(true);
    expect(rejected.listeners.size).toBe(0);
    expect(onNetworkChange).not.toHaveBeenCalled();
  });

  it('отписка до активации SW предотвращает показ и подписку на события сети', async () => {
    const el = makeEl();
    const { env, ready, listeners } = makeEnv(true);

    const stop = initOfflineStatus(el, env);
    stop();
    ready.resolve({ active: {} as ServiceWorker });
    await flushMicrotasks();

    expect(el.hidden).toBe(true);
    expect(listeners.size).toBe(0);
  });
});

// Скрипт футера грузится на каждой странице и входит в бюджет JS (R6.3): словари интерфейса
// (`ui-locale.ts` и `ui-strings/`) ему не нужны, тексты приходят в data-атрибутах.
describe('зависимости скрипта футера', () => {
  const lib = resolve(import.meta.dirname, '../../src/lib');
  // Импорты значений (не `import type`) по относительным путям.
  const VALUE_IMPORT = /^import\s+(?!type\s)[^;]*?from\s+'(\.[^']+)'/gm;

  function runtimeDeps(file: string, seen = new Set<string>()): Set<string> {
    for (const [, rel] of readFileSync(file, 'utf8').matchAll(VALUE_IMPORT)) {
      const dep = resolve(dirname(file), `${rel!}.ts`);
      if (seen.has(dep)) continue;
      seen.add(dep);
      runtimeDeps(dep, seen);
    }
    return seen;
  }

  it('pwa-status.ts не импортирует словари интерфейса', () => {
    const deps = [...runtimeDeps(resolve(lib, 'pwa-status.ts'))].map((d) => relative(lib, d));
    expect(deps).toContain('ui-locale-event.ts');
    expect(deps.filter((d) => d === 'ui-locale.ts' || d.startsWith('ui-strings'))).toEqual([]);
  });

  it('ui-locale.ts отдаёт то же имя события, что ui-locale-event.ts', () => {
    expect(UI_LOCALE_EVENT).toBe(UI_LOCALE_EVENT_DIRECT);
  });
});
