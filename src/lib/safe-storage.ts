/**
 * Обёртка над `localStorage` (SPEC 6.5): любое обращение в try/catch.
 * Если хранилище недоступно (SSR, приватный режим iOS, переполнение), данные живут в памяти,
 * а `persistent` становится `false` — UI показывает баннер «прогресс не сохранится».
 */

/** Минимальная часть `Storage`, которая нужна обёртке. */
export type StorageBackend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type SafeStorage = {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  /** `false` — данные не переживут перезагрузку страницы. */
  readonly persistent: boolean;
};

/**
 * Функция **самодостаточна**: язык интерфейса передаёт её в inline-скрипт `<head>` через
 * `toString()` (см. `ui-locale.ts`), поэтому всё нужное — внутри неё, без переменных модуля.
 *
 * `probeWrites = false` — не проверять запись при создании: хранилище, в которое нельзя писать
 * (переполнение), остаётся доступным для чтения, а первая неудачная запись переводит его в память.
 */
export function createSafeStorage(
  getBackend: () => StorageBackend | undefined = () => globalThis.localStorage,
  probeWrites = true,
): SafeStorage {
  const PROBE_KEY = 'twow:probe';

  function probe(): StorageBackend | undefined {
    try {
      const candidate = getBackend();
      if (!candidate) return undefined;
      if (probeWrites) {
        candidate.setItem(PROBE_KEY, '1');
        candidate.removeItem(PROBE_KEY);
      }
      return candidate;
    } catch {
      return undefined;
    }
  }

  let backend = probe();
  // Копия всего прочитанного и записанного: после сбоя backend данные сессии не теряются.
  const memory = new Map<string, string>();

  /** Выполнить операцию с backend; при исключении — навсегда перейти в память. */
  function tryBackend(op: (b: StorageBackend) => void): void {
    if (!backend) return;
    try {
      op(backend);
    } catch {
      backend = undefined;
    }
  }

  return {
    get(key) {
      tryBackend((b) => {
        const value = b.getItem(key);
        if (value === null) memory.delete(key);
        else memory.set(key, value);
      });
      return memory.get(key) ?? null;
    },
    set(key, value) {
      memory.set(key, value);
      tryBackend((b) => b.setItem(key, value));
    },
    remove(key) {
      memory.delete(key);
      tryBackend((b) => b.removeItem(key));
    },
    get persistent() {
      return backend !== undefined;
    },
  };
}
