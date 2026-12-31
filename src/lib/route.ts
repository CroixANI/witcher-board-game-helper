/**
 * Дорога до дальней локации (openspec: route-planner): все кратчайшие по числу шагов дороги
 * и их цена без ввода карт и золота (стр. 12). Без UI. Соседи и способы оплаты шага берутся
 * из `movement.ts`, правила оплаты здесь не повторяются.
 */
import type { Location } from './content-schemas';
import { neighbors, payments, type Move, type Payment, type Terrain } from './movement';

/** Дорога: шаги по порядку, последний ведёт в цель. Локация старта в дорогу не входит. */
export type Route = readonly Move[];

/**
 * Цена дороги без ввода: по 1 карте местности на шаг и чем заменить каждую отсутствующую.
 * Если карт местности нет совсем — итоги для всей дороги (`anyCards`, `cardsAndGold`, `jokers`).
 */
export type RoutePrice = {
  /** Местность каждого шага по порядку; `any` — подойдёт карта с любым символом. */
  readonly terrainCards: readonly Terrain[];
  /** Замена одной отсутствующей карты местности, в порядке книги правил. */
  readonly substitutes: readonly Payment[];
  /** Без карт местности: столько любых карт (по 2 за шаг). */
  readonly anyCards: number;
  /** Или столько любых карт и золота (по 1 карте и 1 золоту за шаг). */
  readonly cardsAndGold: { readonly cards: number; readonly gold: number };
  /** Или столько джокеров (по 1 за шаг). */
  readonly jokers: number;
};

/**
 * Все кратчайшие дороги из `from` в `to` (обход в ширину). Порядок дорог детерминирован
 * порядком соседей в данных карты. Если `from` и `to` совпадают или пути нет — пустой список.
 */
export function shortestRoutes(map: readonly Location[], from: string, to: string): Route[] {
  if (!map.some((l) => l.id === to)) throw new Error(`route: на карте нет локации ${to}`);
  if (from === to) return [];

  // Для каждой локации — шаги, которыми в неё приходят по кратчайшей дороге.
  // Неизвестный `from` даст ошибку `neighbors` на первом же шаге обхода.
  const dist = new Map<string, number>([[from, 0]]);
  const arrivals = new Map<string, { prev: string; move: Move }[]>();
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]!;
    const d = dist.get(here)! + 1;
    if (d > (dist.get(to) ?? Infinity)) break;
    for (const move of neighbors(map, here)) {
      const id = move.location.id;
      const known = dist.get(id);
      if (known === undefined) {
        dist.set(id, d);
        queue.push(id);
      }
      if ((known ?? d) === d) {
        const list = arrivals.get(id) ?? [];
        list.push({ prev: here, move });
        arrivals.set(id, list);
      }
    }
  }

  const routesTo = (id: string): Move[][] =>
    id === from
      ? [[]]
      : (arrivals.get(id) ?? []).flatMap(({ prev, move }) =>
          routesTo(prev).map((route) => [...route, move]),
        );
  return arrivals.has(to) ? routesTo(to) : [];
}

/** Цена дороги без ввода карт и золота. */
export function routePrice(route: Route): RoutePrice {
  const steps = route.length;
  return {
    terrainCards: route.map((move) => move.location.terrain),
    substitutes: payments('any').filter((p) => p.kind !== 'terrain-card'),
    anyCards: 2 * steps,
    cardsAndGold: { cards: steps, gold: steps },
    jokers: steps,
  };
}
