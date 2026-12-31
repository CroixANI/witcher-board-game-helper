import { describe, expect, it } from 'vitest';
import { LocationMapSchema, type Location } from '../../src/lib/content-schemas';
import {
  locationTurn,
  markActionUsed,
  markPokerPlayed,
  RELOCATED_FLAG,
  pokerFlag,
  usedFlag,
} from '../../src/lib/location-turn';
import { buildGraph, initState, resetTurn } from '../../src/lib/wizard-engine';

/** Синтетическая карта: школы волка и кота, тренировка без школы, покер и повышение навыка. */
const map: readonly Location[] = LocationMapSchema.parse([
  {
    id: 'morhen',
    name: 'Морхен',
    terrain: 'mountain',
    neighbors: [{ id: 'town', path: 'land' }],
    actions: [{ id: 'school-training' }],
    school: 'wolf',
  },
  {
    id: 'stigga',
    name: 'Стигга',
    terrain: 'forest',
    neighbors: [{ id: 'town', path: 'land' }],
    actions: [{ id: 'school-training' }],
    school: 'cat',
  },
  {
    id: 'nar',
    name: 'Нар',
    terrain: 'water',
    neighbors: [{ id: 'town', path: 'sea' }],
    actions: [{ id: 'school-training' }],
  },
  {
    id: 'town',
    name: 'Город',
    terrain: 'forest',
    neighbors: [
      { id: 'morhen', path: 'land' },
      { id: 'stigga', path: 'land' },
      { id: 'nar', path: 'sea' },
      { id: 'ard', path: 'land' },
    ],
    actions: [{ id: 'poker-town' }],
  },
  {
    id: 'ard',
    name: 'Ард',
    terrain: 'mountain',
    neighbors: [{ id: 'town', path: 'land' }],
    actions: [
      { id: 'skill-raise', skill: 'combat' },
      { id: 'hunt' },
      { id: 'gold-row' },
      { id: 'elixir' },
    ],
  },
]);

const moved = { [RELOCATED_FLAG]: true };

describe('действия локации и условия', () => {
  it('покер с горожанами: ставка 1 золото, выигрыш 3', () => {
    const turn = locationTurn(map, 'town', 'wolf', moved);
    expect(turn.school).toBeUndefined();
    expect(turn.actions).toEqual([
      { id: 'poker-town', terms: [{ kind: 'stake', gold: 1, win: 3 }], status: 'available' },
    ]);
  });

  it('своя школа: цена «навык + 1», специализация доступна', () => {
    const turn = locationTurn(map, 'morhen', 'wolf', moved);
    expect(turn.school).toEqual({ id: 'wolf', own: true });
    expect(turn.actions).toEqual([
      {
        id: 'school-training',
        skills: ['combat', 'defense', 'alchemy', 'specialization'],
        terms: [{ kind: 'price-skill-plus-one' }],
        status: 'available',
      },
    ]);
  });

  it('чужая школа: специализации нет', () => {
    const turn = locationTurn(map, 'stigga', 'wolf', moved);
    expect(turn.school).toEqual({ id: 'cat', own: false });
    expect(turn.actions[0]?.skills).toEqual(['combat', 'defense', 'alchemy']);
    expect(turn.actions[0]?.terms).toEqual([{ kind: 'price-skill-plus-one' }]);
  });

  it('тренировка без школы: не своя, специализации нет', () => {
    const turn = locationTurn(map, 'nar', 'wolf', moved);
    expect(turn.school).toBeUndefined();
    expect(turn.actions[0]?.skills).toEqual(['combat', 'defense', 'alchemy']);
  });

  it('несколько действий: навык ≤ уровня, золото сразу, золото при нуле, без условий', () => {
    expect(locationTurn(map, 'ard', 'cat', moved).actions).toEqual([
      {
        id: 'skill-raise',
        skill: 'combat',
        terms: [{ kind: 'skill-at-most-level', skill: 'combat' }],
        status: 'available',
      },
      {
        id: 'hunt',
        terms: [{ kind: 'gain', gold: 1 }, { kind: 'monster-without-trail-or-hunt' }],
        status: 'available',
      },
      { id: 'gold-row', terms: [{ kind: 'gain-if-no-gold', gold: 1 }], status: 'available' },
      { id: 'elixir', terms: [], status: 'available' },
    ]);
  });

  it('обмен карты: новая не дороже убранной + 1', () => {
    const swap = LocationMapSchema.parse([
      {
        id: 'town',
        name: 'Город',
        terrain: 'forest',
        neighbors: [{ id: 'town', path: 'land' }],
        actions: [{ id: 'card-swap' }],
      },
    ]);
    expect(locationTurn(swap, 'town', 'wolf', moved).actions).toEqual([
      {
        id: 'card-swap',
        terms: [{ kind: 'card-cost-at-most-removed-plus-one' }],
        status: 'available',
      },
    ]);
  });

  it('покер с ведьмаками только других школ', () => {
    expect(locationTurn(map, 'town', 'cat', moved).poker.map((p) => p.school)).toEqual([
      'wolf',
      'griffin',
      'bear',
      'viper',
    ]);
  });

  it('неизвестная локация — ошибка', () => {
    expect(() => locationTurn(map, 'nowhere', 'wolf', moved)).toThrow('nowhere');
  });
});

describe('ограничения хода по флагам', () => {
  it('стартовая локация: пока не перемещался, ни действий, ни покера', () => {
    const turn = locationTurn(map, 'town', 'wolf', {});
    expect(turn.actions.map((a) => a.status)).toEqual(['not-moved']);
    expect(new Set(turn.poker.map((p) => p.status))).toEqual(new Set(['not-moved']));
  });

  it('ушёл из стартовой и вернулся: действия доступны', () => {
    // Ход начат в town: relocated ставится при уходе и остаётся при возвращении.
    const turn = locationTurn(map, 'town', 'wolf', { ...moved, [usedFlag('ard')]: true });
    expect(turn.actions.map((a) => a.status)).toEqual(['available']);
  });

  it('действие использовано, ушёл и вернулся: показано использованным', () => {
    const flags = markActionUsed(moved, 'ard');
    expect(flags).toEqual({ [RELOCATED_FLAG]: true, [usedFlag('ard')]: true });
    expect(locationTurn(map, 'ard', 'wolf', flags).actions.map((a) => a.status)).toEqual([
      'used',
      'used',
      'used',
      'used',
    ]);
    expect(locationTurn(map, 'town', 'wolf', flags).actions[0]?.status).toBe('available');
  });

  it('покер с одной школой: с ней нельзя, с другой можно, в любой локации', () => {
    const flags = markPokerPlayed(moved, 'cat');
    expect(flags[pokerFlag('cat')]).toBe(true);
    for (const id of ['town', 'ard']) {
      const poker = locationTurn(map, id, 'wolf', flags).poker;
      expect(poker.find((p) => p.school === 'cat')?.status).toBe('used');
      expect(poker.find((p) => p.school === 'bear')?.status).toBe('available');
    }
  });

  it('флаги не меняются на месте', () => {
    const flags = { ...moved };
    markActionUsed(flags, 'town');
    markPokerPlayed(flags, 'bear');
    expect(flags).toEqual(moved);
  });

  it('новый ход: «Ход завершён» сбрасывает действия и покер', () => {
    const g = buildGraph([{ id: 'end', type: 'end' as const }], 'end');
    const played = {
      ...initState(g, 'turn', { school: 'wolf' }),
      flags: markPokerPlayed(markActionUsed(moved, 'town'), 'cat'),
    };
    expect(locationTurn(map, 'town', 'wolf', played.flags).actions[0]?.status).toBe('used');

    const next = resetTurn(g, played);
    expect(next.flags).toEqual({});
    // В новом ходу снова сначала перемещение, после него всё доступно.
    const turn = locationTurn(map, 'town', 'wolf', { ...next.flags, ...moved });
    expect(turn.actions[0]?.status).toBe('available');
    expect(new Set(turn.poker.map((p) => p.status))).toEqual(new Set(['available']));
  });
});
