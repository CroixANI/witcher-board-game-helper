/**
 * Действия текущей локации и ограничения хода (openspec add-movement-guide: location-action-guide).
 * Без UI: карту, школу игрока и флаги хода передаёт вызывающий. Золото не спрашивается и не
 * меняется: стоимость и выигрыш — только подсказка (условия `ActionTerm`).
 *
 * Флаги хода живут в `WizardState.flags`, поэтому «Назад» и «Ход завершён» сбрасывают их сами:
 * - `relocated` — ведьмак в этом ходу действительно сменил локацию («Я переместился сюда»).
 *   Это не флаг графа `moved`: его ставит уже выбор «Да, перемещаюсь», а «Далее →» на шаге
 *   перемещения оставляет ведьмака в стартовой локации;
 * - `used:<локация>` — действие локации выполнено;
 * - `poker:<школа>` — сыгран покер с ведьмаком этой школы;
 * - `pokerPlayed` — согласие на покер в `p1-poker-check`: партия есть, но школа неизвестна.
 */
import type { Location } from './content-schemas';
import { SKILL_RAISE_ACTION } from './location-map';
import { SCHOOLS, type Flags, type Params, type School } from './wizard-engine';

export type Skill = NonNullable<Location['actions'][number]['skill']>;

/** Условие или стоимость действия: что показать игроку рядом с действием. */
export type ActionTerm =
  /** Навык не выше уровня ведьмака (повышение навыка, стр. 35). */
  | { readonly kind: 'skill-at-most-level'; readonly skill: Skill }
  /** Ставка своим золотом и выигрыш (покер с горожанами, стр. 35). */
  | { readonly kind: 'stake'; readonly gold: number; readonly win: number }
  /** Цена: текущее значение выбранного навыка + 1 (тренировка в школе, стр. 36). */
  | { readonly kind: 'price-skill-plus-one' }
  /** Золото сразу (задание на выслеживание, стр. 36). */
  | { readonly kind: 'gain'; readonly gold: number }
  /** Только монстр, на которого нет ни следа, ни задания (выслеживание, стр. 36). */
  | { readonly kind: 'monster-without-trail-or-hunt' }
  /**
   * Новая карта из ряда не дороже убранной + 1, без учёта модификаторов стоимости
   * (обмен карты, стр. 35).
   */
  | { readonly kind: 'card-cost-at-most-removed-plus-one' }
  /** Золото, только если сейчас его 0 (золото и чистка ряда, стр. 36). */
  | { readonly kind: 'gain-if-no-gold'; readonly gold: number };

/**
 * Можно ли действовать: `not-moved` — ведьмак ещё не перемещался и стоит там, где начал ход
 * (стр. 13); `used` — действие этой локации или покер с этой школой уже были в этом ходу.
 */
export type Availability = 'available' | 'not-moved' | 'used';

export type LocationAction = {
  readonly id: string; // id из location-actions
  readonly skill?: Skill; // у повышения навыка
  /** Навыки на выбор у тренировки: специализация — только в своей школе (стр. 36). */
  readonly skills?: readonly Skill[];
  readonly terms: readonly ActionTerm[];
  readonly status: Availability;
};

/** `no-rivals` — партий уже столько, сколько других игроков: новую начать не с кем. */
export type PokerRival = {
  readonly school: School;
  readonly status: Availability | 'no-rivals';
};

export type LocationTurn = {
  readonly location: Location;
  /** Школа локации: своя или чужая; `undefined` — локация не школьная. */
  readonly school?: { readonly id: string; readonly own: boolean };
  readonly actions: readonly LocationAction[];
  /** Покер с ведьмаками других школ, по одной партии с каждым игроком за ход (стр. 13). */
  readonly poker: readonly PokerRival[];
};

export const RELOCATED_FLAG = 'relocated';
export const usedFlag = (location: string): string => `used:${location}`;
export const pokerFlag = (school: School): string => `poker:${school}`;

const TRAINING = 'school-training';
const TRAINING_SKILLS: readonly Skill[] = ['combat', 'defense', 'alchemy'];

/** Условия действий без параметров локации; повышение навыка собирается отдельно. */
const TERMS: Readonly<Record<string, readonly ActionTerm[]>> = {
  'poker-town': [{ kind: 'stake', gold: 1, win: 3 }],
  [TRAINING]: [{ kind: 'price-skill-plus-one' }],
  hunt: [{ kind: 'gain', gold: 1 }, { kind: 'monster-without-trail-or-hunt' }],
  'card-swap': [{ kind: 'card-cost-at-most-removed-plus-one' }],
  'gold-row': [{ kind: 'gain-if-no-gold', gold: 1 }],
};

/**
 * Действия и покер в локации `locationId` для игрока школы `own` с учётом флагов хода.
 * Без `players` число партий покера не ограничено.
 */
export function locationTurn(
  map: readonly Location[],
  locationId: string,
  own: School,
  flags: Readonly<Flags>,
  players?: Params['players'],
): LocationTurn {
  const location = map.find((l) => l.id === locationId);
  if (!location) throw new Error(`location-turn: на карте нет локации ${locationId}`);
  const isOwn = location.school === own;
  const gate = (done: boolean): Availability =>
    !flags[RELOCATED_FLAG] ? 'not-moved' : done ? 'used' : 'available';
  const status = gate(Boolean(flags[usedFlag(location.id)]));

  const actions = location.actions.map(({ id, skill }): LocationAction => {
    if (id === SKILL_RAISE_ACTION && skill) {
      return { id, skill, terms: [{ kind: 'skill-at-most-level', skill }], status };
    }
    const terms = TERMS[id] ?? [];
    if (id !== TRAINING) return { id, terms, status };
    const skills = isOwn ? [...TRAINING_SKILLS, 'specialization' as const] : TRAINING_SKILLS;
    return { id, skills, terms, status };
  });

  // Школы соперников неизвестны, а соперников на одного меньше, чем игроков. Партия без отметки
  // «Сыграли» (`pokerPlayed`) тоже считается.
  const rivals = SCHOOLS.filter((s) => s !== own);
  const marked = rivals.filter((s) => flags[pokerFlag(s)]).length;
  const played = Math.max(marked, flags.pokerPlayed ? 1 : 0);
  const full = players !== undefined && played >= players - 1;
  const poker = rivals.map((school): PokerRival => {
    const status = gate(Boolean(flags[pokerFlag(school)]));
    return { school, status: status === 'available' && full ? 'no-rivals' : status };
  });

  return {
    location,
    ...(location.school !== undefined && { school: { id: location.school, own: isOwn } }),
    actions,
    poker,
  };
}

/** Отметить действие локации выполненным в этом ходу. */
export function markActionUsed(flags: Readonly<Flags>, locationId: string): Flags {
  return { ...flags, [usedFlag(locationId)]: true };
}

/** Отметить сыгранный покер с ведьмаком школы `school`. */
export function markPokerPlayed(flags: Readonly<Flags>, school: School): Flags {
  return { ...flags, [pokerFlag(school)]: true };
}
