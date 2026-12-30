import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { LocationMapSchema } from '../../src/lib/content-schemas';
import { createSafeStorage, type StorageBackend } from '../../src/lib/safe-storage';
import {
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

const state: WitcherState = { v: 1, location: 'beta' };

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
  it('локация школы, без золота', () => {
    expect(initWitcher(map, 'cat')).toEqual({ v: 1, location: 'delta' });
  });

  it('школы нет на карте — ошибка', () => {
    expect(() => initWitcher(map, 'griffin')).toThrow('griffin');
  });
});

describe('ручная правка', () => {
  it('меняет локацию, не трогая исходное состояние', () => {
    expect(setLocation(map, state, 'gamma')).toEqual({ v: 1, location: 'gamma' });
    expect(state.location).toBe('beta');
  });

  it('неизвестная локация — ошибка', () => {
    expect(() => setLocation(map, state, 'omega')).toThrow('omega');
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
    expect(JSON.parse(store.data.get(WITCHER_KEY)!)).toEqual({ v: 1, location: 'beta' });
    expect(
      loadWitcher(
        map,
        createSafeStorage(() => store),
      ),
    ).toEqual(state);
  });

  it('старая запись с золотом загружается, поле gold отбрасывается', () => {
    const store = backend({ [WITCHER_KEY]: JSON.stringify({ v: 1, location: 'beta', gold: 3 }) });
    const storage = createSafeStorage(() => store);
    const loaded = loadWitcher(map, storage);
    expect(loaded).toEqual(state);
    expect(loaded).not.toHaveProperty('gold');
    saveWitcher(storage, loaded!);
    expect(store.data.get(WITCHER_KEY)).not.toContain('gold');
  });

  it('лишние поля не попадают в сохранённую запись', () => {
    const store = backend();
    saveWitcher(
      createSafeStorage(() => store),
      { ...state, gold: 3 } as WitcherState,
    );
    expect(JSON.parse(store.data.get(WITCHER_KEY)!)).toEqual(state);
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
    ['локация не строкой', JSON.stringify({ v: 1, location: 1 })],
    ['локации нет на карте', JSON.stringify({ ...state, location: 'omega' })],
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
    saveWitcher(storage, setLocation(map, state, 'gamma'));
    expect(storage.persistent).toBe(false);
    expect(loadWitcher(map, storage)?.location).toBe('gamma');
  });
});
