import { describe, expect, it } from 'vitest';
import { LocationMapSchema, type Location } from '../../src/lib/content-schemas';
import { validateLocationMap } from '../../src/lib/location-map';
import { neighbors, payments, type Move } from '../../src/lib/movement';

/**
 * Синтетическая карта (не данные поля): из «Центра» есть переход в каждую местность,
 * в «Озеро» ведут и дорога, и морской путь.
 */
const map: Location[] = LocationMapSchema.parse([
  {
    id: 'center',
    name: 'Центр',
    terrain: 'forest',
    neighbors: [
      { id: 'grove', path: 'land' },
      { id: 'peak', path: 'land' },
      { id: 'lake', path: 'land' },
      { id: 'lake', path: 'sea' },
      { id: 'crossroads', path: 'sea' },
    ],
    actions: [{ id: 'hunt' }],
    school: 'wolf',
  },
  {
    id: 'grove',
    name: 'Роща',
    terrain: 'forest',
    neighbors: [{ id: 'center', path: 'land' }],
    actions: [{ id: 'elixir' }],
  },
  {
    id: 'peak',
    name: 'Пик',
    terrain: 'mountain',
    neighbors: [
      { id: 'center', path: 'land' },
      { id: 'crossroads', path: 'land' },
    ],
    actions: [{ id: 'hunt' }],
  },
  {
    id: 'lake',
    name: 'Озеро',
    terrain: 'water',
    neighbors: [
      { id: 'center', path: 'sea' },
      { id: 'center', path: 'land' },
    ],
    actions: [{ id: 'elixir' }],
  },
  {
    id: 'crossroads',
    name: 'Перекрёсток',
    terrain: 'any',
    neighbors: [
      { id: 'center', path: 'sea' },
      { id: 'peak', path: 'land' },
    ],
    actions: [{ id: 'school-training' }],
  },
]);

const move = (from: string, to: string): Move => {
  const found = neighbors(map, from).find((m) => m.location.id === to);
  if (!found) throw new Error(`${to} не сосед ${from}`);
  return found;
};

describe('карта для тестов', () => {
  it('проходит проверки карты', () => {
    expect(
      validateLocationMap(map, new Set(['hunt', 'elixir', 'school-training']), new Set(['wolf'])),
    ).toEqual([]);
  });
});

describe('neighbors', () => {
  it('только локации, соединённые с текущей одним путём, в порядке данных', () => {
    expect(neighbors(map, 'center').map((m) => m.location.id)).toEqual([
      'grove',
      'peak',
      'lake',
      'crossroads',
    ]);
    expect(neighbors(map, 'grove').map((m) => m.location.id)).toEqual(['center']);
    expect(neighbors(map, 'peak').map((m) => m.location.id)).toEqual(['center', 'crossroads']);
  });

  it('сосед — с местностью и действиями из карты', () => {
    expect(move('center', 'peak').location).toMatchObject({
      name: 'Пик',
      terrain: 'mountain',
      actions: [{ id: 'hunt' }],
    });
  });

  it('два пути между парой локаций — одна запись с обоими путями', () => {
    expect(neighbors(map, 'center').filter((m) => m.location.id === 'lake')).toHaveLength(1);
    expect(move('center', 'lake').paths).toEqual(['land', 'sea']);
    expect(move('lake', 'center').paths).toEqual(['sea', 'land']);
    expect(move('center', 'grove').paths).toEqual(['land']);
    expect(move('center', 'crossroads').paths).toEqual(['sea']);
  });

  it('повтор одного и того же пути не дублируется', () => {
    const [center, ...rest] = structuredClone(map);
    center!.neighbors.push({ id: 'grove', path: 'land' });
    expect(neighbors([center!, ...rest], 'center')[0]?.paths).toEqual(['land']);
  });

  it('у локации без соседей пустой список', () => {
    const alone = LocationMapSchema.parse([
      { id: 'solo', name: 'Одна', terrain: 'water', neighbors: [], actions: [] },
    ]);
    expect(neighbors(alone, 'solo')).toEqual([]);
  });

  it('неизвестная локация — ошибка', () => {
    expect(() => neighbors(map, 'nowhere')).toThrow('нет локации nowhere');
  });

  it('сосед, которого нет на карте, — ошибка', () => {
    const broken = structuredClone(map);
    broken[1]!.neighbors.push({ id: 'ghost', path: 'land' });
    expect(() => neighbors(broken, 'grove')).toThrow('неизвестный сосед ghost');
  });
});

describe('способы оплаты', () => {
  const rest = [{ kind: 'two-cards' }, { kind: 'card-and-gold' }, { kind: 'joker' }];

  it('в лес: первым — 1 карта с символом леса', () => {
    expect(move('center', 'grove').payments).toEqual([
      { kind: 'terrain-card', terrain: 'forest' },
      ...rest,
    ]);
  });

  it('в горы: 1 карта с символом гор', () => {
    expect(move('center', 'peak').payments).toEqual([
      { kind: 'terrain-card', terrain: 'mountain' },
      ...rest,
    ]);
  });

  it('к воде: 1 карта с символом воды', () => {
    expect(move('center', 'lake').payments).toEqual([
      { kind: 'terrain-card', terrain: 'water' },
      ...rest,
    ]);
  });

  it('в локацию с тройным символом: достаточно 1 карты с любым символом', () => {
    expect(move('center', 'crossroads').payments).toEqual([
      { kind: 'terrain-card', terrain: 'any' },
      ...rest,
    ]);
  });

  it('зависят только от местности цели, а не от того, откуда идёте', () => {
    expect(move('peak', 'center').payments).toEqual(move('lake', 'center').payments);
    expect(move('peak', 'crossroads').payments).toEqual(payments('any'));
  });
});
