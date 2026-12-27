import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { LocationMapSchema } from '../../src/lib/content-schemas';
import { createSafeStorage, type StorageBackend } from '../../src/lib/safe-storage';
import {
  changeGold,
  initWitcher,
  loadWitcher,
  resetWitcher,
  saveWitcher,
  setLocation,
  WITCHER_KEY,
  type WitcherState,
} from '../../src/lib/witcher-state';

const map = LocationMapSchema.parse(
  parseYaml(
    readFileSync(
      fileURLToPath(new URL('../fixtures/location-map/continent.yaml', import.meta.url)),
      'utf8',
    ),
  ),
);

const state: WitcherState = { v: 1, location: 'beta', gold: 3 };

/** `localStorage` в памяти теста; переживает «перезагрузку» — новую обёртку над тем же backend. */
function backend(initial: Record<string, string> = {}): StorageBackend & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const fail = (): never => {
  throw new Error('SecurityError');
};

describe('initWitcher', () => {
  it('3 игрока, второй по очереди: локация школы и 4 золота', () => {
    expect(initWitcher(map, 'cat', 3, 2)).toEqual({ v: 1, location: 'delta', gold: 4 });
  });

  it('школы нет на карте — ошибка', () => {
    expect(() => initWitcher(map, 'griffin', 3, 2)).toThrow('griffin');
  });

  it.each([0, 4, 1.5])('невозможное место в очереди %s — ошибка', (seat) => {
    expect(() => initWitcher(map, 'wolf', 3, seat)).toThrow(RangeError);
  });
});

describe('ручная правка', () => {
  it('меняет локацию, не трогая исходное состояние', () => {
    expect(setLocation(map, state, 'gamma')).toEqual({ v: 1, location: 'gamma', gold: 3 });
    expect(state.location).toBe('beta');
  });

  it('неизвестная локация — ошибка', () => {
    expect(() => setLocation(map, state, 'omega')).toThrow('omega');
  });

  it('прибавляет и убирает золото, не трогая исходное состояние', () => {
    expect(changeGold(state, 2).gold).toBe(5);
    expect(changeGold(state, -1).gold).toBe(2);
    expect(state.gold).toBe(3);
  });

  it('ниже нуля золото не опускается', () => {
    expect(changeGold(state, -10).gold).toBe(0);
    expect(changeGold(changeGold(state, -3), -1).gold).toBe(0);
  });

  it('на границе безопасных целых: значение сохраняется и загружается, переполнение — ошибка', () => {
    const max = Number.MAX_SAFE_INTEGER;
    const full = changeGold({ ...state, gold: max - 1 }, 1);
    const store = backend();
    saveWitcher(
      createSafeStorage(() => store),
      full,
    );
    expect(
      loadWitcher(
        map,
        createSafeStorage(() => store),
      ),
    ).toEqual({ ...state, gold: max });
    expect(() => changeGold(full, 1)).toThrow(RangeError);
  });

  it.each([0.5, NaN, Infinity])('изменение %s — ошибка', (delta) => {
    expect(() => changeGold(state, delta)).toThrow(RangeError);
  });
});

describe('хранение', () => {
  it('сохранённое состояние переживает перезагрузку', () => {
    const store = backend();
    const storage = createSafeStorage(() => store);
    saveWitcher(storage, state);
    expect(storage.persistent).toBe(true);
    expect([...store.data.keys()]).toEqual([WITCHER_KEY]);
    expect(WITCHER_KEY).toBe('twow:v1:witcher');
    expect(
      loadWitcher(
        map,
        createSafeStorage(() => store),
      ),
    ).toEqual(state);
  });

  it('без сохранённого состояния отслеживание не включается', () => {
    const store = backend();
    expect(
      loadWitcher(
        map,
        createSafeStorage(() => store),
      ),
    ).toBeUndefined();
    expect(store.data.size).toBe(0);
  });

  it('сброс удаляет только состояние ведьмака', () => {
    const store = backend({ 'twow:v1:params': '{"players":3}' });
    const storage = createSafeStorage(() => store);
    saveWitcher(storage, state);
    resetWitcher(storage);
    expect(loadWitcher(map, storage)).toBeUndefined();
    expect([...store.data.keys()]).toEqual(['twow:v1:params']);
  });

  it.each([
    ['битый JSON', '{"v":1,'],
    ['null', 'null'],
    ['массив', '[1]'],
    ['чужая версия', JSON.stringify({ ...state, v: 2 })],
    ['нет локации', JSON.stringify({ v: 1, gold: 3 })],
    ['локации нет на карте', JSON.stringify({ ...state, location: 'omega' })],
    ['нет золота', JSON.stringify({ v: 1, location: 'beta' })],
    ['отрицательное золото', JSON.stringify({ ...state, gold: -1 })],
    ['дробное золото', JSON.stringify({ ...state, gold: 1.5 })],
    ['золото строкой', JSON.stringify({ ...state, gold: '3' })],
  ])('не принимает: %s', (_, text) => {
    const store = backend({ [WITCHER_KEY]: text });
    expect(
      loadWitcher(
        map,
        createSafeStorage(() => store),
      ),
    ).toBeUndefined();
  });
});

describe('недоступный localStorage', () => {
  it.each<[string, () => StorageBackend | undefined]>([
    ['нет хранилища', () => undefined],
    ['доступ бросает исключение', fail],
    ['все методы бросают исключения', () => ({ getItem: fail, setItem: fail, removeItem: fail })],
    ['запись переполнена', () => ({ ...backend(), setItem: fail })],
  ])('%s: состояние живёт в памяти, persistent = false', (_, getBackend) => {
    const storage = createSafeStorage(getBackend);
    saveWitcher(storage, state);
    expect(storage.persistent).toBe(false);
    expect(loadWitcher(map, storage)).toEqual(state);
    resetWitcher(storage);
    expect(loadWitcher(map, storage)).toBeUndefined();
  });

  it('отказ записи после старта не теряет состояние сессии', () => {
    const store = backend();
    let broken = false;
    const storage = createSafeStorage(() => ({
      ...store,
      setItem: (key, value) => (broken ? fail() : store.setItem(key, value)),
    }));
    saveWitcher(storage, state);
    broken = true;
    saveWitcher(storage, changeGold(state, 1));
    expect(storage.persistent).toBe(false);
    expect(loadWitcher(map, storage)?.gold).toBe(4);
  });
});
