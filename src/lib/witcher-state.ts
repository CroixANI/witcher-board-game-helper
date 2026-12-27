/**
 * Локация и золото ведьмака игрока (openspec: witcher-state). Без UI; карту передаёт вызывающий.
 * Функции, кроме работающих с хранилищем, чистые и возвращают новое значение.
 * Сохранится ли записанное после перезагрузки, вызывающий узнаёт по `storage.persistent`.
 */
import { startResources, type PlayerCount } from '../data/start-resources';
import type { Location } from './content-schemas';
import type { SafeStorage } from './safe-storage';
import type { School } from './wizard-engine';

export type WitcherState = {
  readonly v: 1;
  readonly location: string; // id локации на карте
  readonly gold: number; // целое, не меньше 0
};

export const WITCHER_KEY = 'twow:v1:witcher';

const onMap = (map: readonly Location[], id: unknown): boolean => map.some((l) => l.id === id);
const isGold = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** Начальное состояние: локация школы и стартовое золото по месту хода (стр. 8). */
export function initWitcher(
  map: readonly Location[],
  school: School,
  players: PlayerCount,
  seat: number,
): WitcherState {
  const home = map.find((l) => l.school === school);
  if (!home) throw new Error(`witcher: на карте нет локации школы ${school}`);
  return { v: 1, location: home.id, gold: startResources(players, seat).gold };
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

/** Прибавить (`delta > 0`) или убрать золото; ниже 0 не опускается. */
export function changeGold(s: WitcherState, delta: number): WitcherState {
  if (!Number.isSafeInteger(delta))
    throw new RangeError(`witcher: изменение золота не целое: ${delta}`);
  const gold = Math.max(0, s.gold + delta);
  if (!Number.isSafeInteger(gold)) throw new RangeError(`witcher: переполнение золота: ${delta}`);
  return { ...s, gold };
}

/**
 * Сохранённое состояние; `undefined` — отслеживание не включено: ключа нет, он битый,
 * другого формата или версии, либо локации нет на карте.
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
  const { v, location, gold } = raw as Partial<Record<keyof WitcherState, unknown>>;
  if (v !== 1 || typeof location !== 'string' || !onMap(map, location) || !isGold(gold))
    return undefined;
  return { v, location, gold };
}

export function saveWitcher(storage: SafeStorage, s: WitcherState): void {
  storage.set(WITCHER_KEY, JSON.stringify(s));
}

/** Новая партия: удалить сохранённое состояние. */
export function resetWitcher(storage: SafeStorage): void {
  storage.remove(WITCHER_KEY);
}
