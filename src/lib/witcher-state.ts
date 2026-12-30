/**
 * Локация ведьмака игрока (openspec: witcher-state). Без UI; карту передаёт вызывающий.
 * Золото и карты не отслеживаются. Функции, кроме работающих с хранилищем, чистые
 * и возвращают новое значение.
 * Сохранится ли записанное после перезагрузки, вызывающий узнаёт по `storage.persistent`.
 */
import type { Location } from './content-schemas';
import type { SafeStorage } from './safe-storage';
import type { School } from './wizard-engine';

export type WitcherState = {
  readonly v: 1;
  readonly location: string; // id локации на карте
};

export const WITCHER_KEY = 'twow:v1:witcher';

const onMap = (map: readonly Location[], id: unknown): boolean => map.some((l) => l.id === id);

/** Начальное состояние: локация школы (стр. 8). */
export function initWitcher(map: readonly Location[], school: School): WitcherState {
  const home = map.find((l) => l.school === school);
  if (!home) throw new Error(`witcher: на карте нет локации школы ${school}`);
  return { v: 1, location: home.id };
}

/** Ручной выбор локации. */
export function setLocation(
  map: readonly Location[],
  s: WitcherState,
  location: string,
): WitcherState {
  if (!onMap(map, location)) throw new Error(`witcher: на карте нет локации ${location}`);
  return { ...s, location };
}

/**
 * Сохранённое состояние; `undefined` — отслеживание не включено: ключа нет, он битый,
 * другого формата или версии, либо локации нет на карте. Лишние поля старых записей
 * (например, `gold`) отбрасываются.
 */
export function loadWitcher(
  map: readonly Location[],
  storage: SafeStorage,
): WitcherState | undefined {
  const text = storage.get(WITCHER_KEY);
  if (text === null) return undefined;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { v, location } = raw as Partial<Record<keyof WitcherState, unknown>>;
  if (v !== 1 || typeof location !== 'string' || !onMap(map, location)) return undefined;
  return { v, location };
}

export function saveWitcher(storage: SafeStorage, s: WitcherState): void {
  storage.set(WITCHER_KEY, JSON.stringify({ v: s.v, location: s.location }));
}

/** Новая партия: удалить сохранённое состояние. */
export function resetWitcher(storage: SafeStorage): void {
  storage.remove(WITCHER_KEY);
}
