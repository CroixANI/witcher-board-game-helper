import { describe, expect, it } from 'vitest';
import { LocationMapSchema, type Location } from '../../src/lib/content-schemas';
import { validateLocationMap } from '../../src/lib/location-map';
import { payments } from '../../src/lib/movement';
import { routePrice, shortestRoutes, type Route } from '../../src/lib/route';

/**
 * Синтетическая карта (не данные поля):
 *
 *   camp ─ peak ─ crossroads
 *    ║      │      │
 *   bay ── wood ───┘
 *
 * В «Бухту» из «Лагеря» ведут и дорога, и морской путь. До «Чащи» две равные дороги,
 * до «Перекрёстка» — кратчайшая через «Пик» и длинная через «Бухту» и «Чащу».
 */
const map: Location[] = LocationMapSchema.parse([
  {
    id: 'camp',
    name: 'Лагерь',
    terrain: 'forest',
    neighbors: [
      { id: 'peak', path: 'land' },
      { id: 'bay', path: 'land' },
      { id: 'bay', path: 'sea' },
    ],
    actions: [{ id: 'hunt' }],
  },
  {
    id: 'peak',
    name: 'Пик',
    terrain: 'mountain',
    neighbors: [
      { id: 'camp', path: 'land' },
      { id: 'wood', path: 'land' },
      { id: 'crossroads', path: 'land' },
    ],
    actions: [{ id: 'hunt' }],
  },
  {
    id: 'bay',
    name: 'Бухта',
    terrain: 'water',
    neighbors: [
      { id: 'camp', path: 'land' },
      { id: 'camp', path: 'sea' },
      { id: 'wood', path: 'land' },
    ],
    actions: [{ id: 'elixir' }],
  },
  {
    id: 'wood',
    name: 'Чаща',
    terrain: 'forest',
    neighbors: [
      { id: 'peak', path: 'land' },
      { id: 'bay', path: 'land' },
      { id: 'crossroads', path: 'land' },
    ],
    actions: [{ id: 'elixir' }],
  },
  {
    id: 'crossroads',
    name: 'Перекрёсток',
    terrain: 'any',
    neighbors: [
      { id: 'peak', path: 'land' },
      { id: 'wood', path: 'land' },
    ],
    actions: [{ id: 'hunt' }],
  },
]);

const ids = (routes: Route[]) => routes.map((route) => route.map((move) => move.location.id));

const only = (from: string, to: string): Route => {
  const routes = shortestRoutes(map, from, to);
  expect(routes).toHaveLength(1);
  return routes[0]!;
};

describe('карта для тестов', () => {
  it('проходит проверки карты', () => {
    expect(validateLocationMap(map, new Set(['hunt', 'elixir']), new Set())).toEqual([]);
  });
});

describe('shortestRoutes', () => {
  it('сосед — одна дорога в один шаг', () => {
    expect(ids(shortestRoutes(map, 'camp', 'peak'))).toEqual([['peak']]);
  });

  it('два пути к соседу — одна дорога с обоими путями', () => {
    const [step] = only('camp', 'bay');
    expect(step?.location.id).toBe('bay');
    expect(step?.paths).toEqual(['land', 'sea']);
  });

  it('два шага — промежуточная локация и цель', () => {
    expect(ids(shortestRoutes(map, 'camp', 'crossroads'))).toEqual([['peak', 'crossroads']]);
  });

  it('две равные дороги — обе, в порядке соседей в данных', () => {
    expect(ids(shortestRoutes(map, 'camp', 'wood'))).toEqual([
      ['peak', 'wood'],
      ['bay', 'wood'],
    ]);
  });

  it('только кратчайшие: длинная дорога не показана', () => {
    for (const route of shortestRoutes(map, 'bay', 'crossroads')) expect(route).toHaveLength(2);
    expect(ids(shortestRoutes(map, 'bay', 'crossroads'))).toEqual([['wood', 'crossroads']]);
  });

  it('та же локация — дорог нет', () => {
    expect(shortestRoutes(map, 'camp', 'camp')).toEqual([]);
  });

  it('у шага — способы оплаты из movement.ts по местности цели шага', () => {
    const [toPeak, toCrossroads] = only('camp', 'crossroads');
    expect(toPeak?.payments).toEqual(payments('mountain'));
    expect(toCrossroads?.payments).toEqual(payments('any'));
  });

  it('недостижимая локация — дорог нет', () => {
    const islands = LocationMapSchema.parse([
      { id: 'a', name: 'А', terrain: 'water', neighbors: [], actions: [] },
      { id: 'b', name: 'Б', terrain: 'water', neighbors: [], actions: [] },
    ]);
    expect(shortestRoutes(islands, 'a', 'b')).toEqual([]);
  });

  it('неизвестная локация — ошибка', () => {
    expect(() => shortestRoutes(map, 'camp', 'nowhere')).toThrow('нет локации nowhere');
    expect(() => shortestRoutes(map, 'nowhere', 'camp')).toThrow('нет локации nowhere');
  });
});

describe('routePrice', () => {
  const substitutes = [{ kind: 'two-cards' }, { kind: 'card-and-gold' }, { kind: 'joker' }];

  it('горы, затем лес: по карте гор и леса, без них 4 любые или 2 карты и 2 золота', () => {
    const [viaPeak] = shortestRoutes(map, 'camp', 'wood');
    expect(routePrice(viaPeak!)).toEqual({
      terrainCards: ['mountain', 'forest'],
      substitutes,
      anyCards: 4,
      cardsAndGold: { cards: 2, gold: 2 },
      jokers: 2,
    });
  });

  it('шаг в локацию с тройным символом — подойдёт карта с любым символом', () => {
    expect(routePrice(only('camp', 'crossroads')).terrainCards).toEqual(['mountain', 'any']);
    expect(routePrice(only('peak', 'crossroads'))).toEqual({
      terrainCards: ['any'],
      substitutes,
      anyCards: 2,
      cardsAndGold: { cards: 1, gold: 1 },
      jokers: 1,
    });
  });

  it('замены — те же, что у шага в movement.ts, кроме карты местности', () => {
    const [step] = only('camp', 'peak');
    expect(routePrice([step!]).substitutes).toEqual(step!.payments.slice(1));
  });
});
