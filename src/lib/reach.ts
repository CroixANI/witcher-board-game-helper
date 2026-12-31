/**
 * Куда можно дойти (openspec: route-planner): локации, достижимые в этом ходу по введённым
 * картам и золоту, и чем оплатить каждый шаг (стр. 12). Без UI. Каждая карта и монета
 * тратится один раз. Соседи и способы оплаты шага берутся из `movement.ts`.
 */
import type { Location } from './content-schemas';
import { neighbors, type Move, type Payment, type Terrain } from './movement';

/** Местность на карте игрока: тройной символ бывает только у локаций. */
export type CardTerrain = Exclude<Terrain, 'any'>;

/** Карты по местностям, джокеры и золото — введённые игроком или потраченные. */
export type Hand = Readonly<Record<CardTerrain | 'joker' | 'gold', number>>;

/** Шаг дороги и чем его оплатить: способ из `movement.ts` и потраченные карты и золото. */
export type PaidStep = {
  readonly move: Move;
  readonly payment: Payment;
  readonly spent: Hand;
};

/** Достижимая локация: шаги дороги по порядку и всё потраченное на неё. */
export type Reach = {
  readonly location: Location;
  readonly steps: readonly PaidStep[];
  readonly spent: Hand;
};

const CARD_TERRAINS: readonly CardTerrain[] = ['forest', 'mountain', 'water'];
const KEYS = [...CARD_TERRAINS, 'joker', 'gold'] as const;
const EMPTY: Hand = { forest: 0, mountain: 0, water: 0, joker: 0, gold: 0 };

const spend = (...items: (keyof Hand)[]): Hand => {
  const hand: Record<keyof Hand, number> = { ...EMPTY };
  for (const item of items) hand[item]++;
  return hand;
};

/**
 * Чем конкретно можно заплатить способом `payment`. Джокер в других способах не нужен:
 * один джокер оплачивает шаг сам и оставляет на руке остальные карты.
 */
function spends(payment: Payment): Hand[] {
  switch (payment.kind) {
    case 'terrain-card':
      return payment.terrain === 'any'
        ? CARD_TERRAINS.map((t) => spend(t))
        : [spend(payment.terrain)];
    case 'two-cards':
      return CARD_TERRAINS.flatMap((a, i) => CARD_TERRAINS.slice(i).map((b) => spend(a, b)));
    case 'card-and-gold':
      return CARD_TERRAINS.map((t) => spend(t, 'gold'));
    case 'joker':
      return [spend('joker')];
  }
}

/** Состояние перебора: где ведьмак, что осталось и каким шагом сюда пришли. */
type State = {
  readonly at: string;
  readonly left: Hand;
  readonly prev?: State;
  readonly step?: PaidStep;
};

const stepsTo = (state: State): PaidStep[] =>
  state.prev && state.step ? [...stepsTo(state.prev), state.step] : [];
const minus = (a: Hand, b: Hand) => Object.fromEntries(KEYS.map((k) => [k, a[k] - b[k]])) as Hand;
const covers = (a: Hand, b: Hand) => KEYS.every((k) => a[k] >= b[k]);
const cards = (h: Hand) => h.forest + h.mountain + h.water + h.joker;

/**
 * Остаток `a` лучше `b`: потрачено меньше карт, затем золота, затем джокеров (design.md).
 * Потраченное это ввод минус остаток, поэтому сравниваются остатки.
 */
const better = (a: Hand, b: Hand) =>
  cards(a) !== cards(b)
    ? cards(a) > cards(b)
    : a.gold !== b.gold
      ? a.gold > b.gold
      : a.joker > b.joker;

/**
 * Локации, достижимые из `from` по картам и золоту `hand`, кроме самой `from`. Перебор
 * состояний «локация и остаток» в ширину; остаток, которого ни по одному виду не больше, чем
 * у уже известного в той же локации, отбрасывается — иначе при 10 картах каждого вида перебор
 * идёт минуты. Для каждой локации — оплата с наименьшим числом карт (джокеры тоже карты),
 * затем золота, затем джокеров, даже по более длинной дороге; при равенстве — дорога с меньшим
 * числом шагов. Порядок: по числу шагов, затем по данным карты.
 */
export function reachable(map: readonly Location[], from: string, hand: Hand): Reach[] {
  for (const k of KEYS) {
    if (!Number.isInteger(hand[k]) || hand[k] < 0) {
      throw new Error(`reach: ${k} должно быть целым числом от 0, а не ${hand[k]}`);
    }
  }

  const movesFrom = new Map<string, Move[]>();
  const movesOf = (id: string) => {
    let moves = movesFrom.get(id);
    if (!moves) movesFrom.set(id, (moves = neighbors(map, id)));
    return moves;
  };

  // Остатки, с которыми уже были в локации. Если известный остаток не меньше нового по каждому
  // виду, новый ничего не даст: с известным дойдём туда же, потратив не больше.
  const fronts = new Map<string, Hand[]>([[from, [hand]]]);
  const queue: State[] = [{ at: from, left: hand }];
  const best = new Map<string, State>();
  for (let i = 0; i < queue.length; i++) {
    const state = queue[i]!;
    for (const move of movesOf(state.at)) {
      const at = move.location.id;
      for (const payment of move.payments) {
        for (const spent of spends(payment)) {
          if (KEYS.some((k) => spent[k] > state.left[k])) continue;
          const left = minus(state.left, spent);
          const front = fronts.get(at) ?? [];
          if (front.some((h) => covers(h, left))) continue;
          fronts.set(at, [...front.filter((h) => !covers(left, h)), left]);

          const next: State = { at, left, prev: state, step: { move, payment, spent } };
          queue.push(next);
          const known = best.get(at);
          if (at !== from && (!known || better(left, known.left))) best.set(at, next);
        }
      }
    }
  }

  return map
    .flatMap((location) => {
      const state = best.get(location.id);
      if (!state) return [];
      return [{ location, steps: stepsTo(state), spent: minus(hand, state.left) }];
    })
    .sort((a, b) => a.steps.length - b.steps.length);
}
