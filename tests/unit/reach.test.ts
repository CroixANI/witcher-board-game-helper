import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { LOCATION_MAP_FILE, LocationMapSchema, type Location } from '../../src/lib/content-schemas';
import { validateLocationMap } from '../../src/lib/location-map';
import { reachable, type Hand, type Reach } from '../../src/lib/reach';

/**
 * Синтетическая карта (не данные поля):
 *
 *   start ─ hill ─ ridge ─ goal
 *     │                     │
 *   grove ─ glade ─ field ──┘
 *
 * «Холм» и «Гребень» — горы, «Поле» — тройной символ, остальное — лес. До «Цели» кратчайшая
 * дорога через горы, а по лесу на шаг длиннее.
 */
const loc = (id: string, terrain: Location['terrain'], ...near: string[]) => ({
  id,
  name: id,
  terrain,
  neighbors: near.map((n) => ({ id: n, path: 'land' })),
  actions: [{ id: 'hunt' }],
});
const map: Location[] = LocationMapSchema.parse([
  loc('start', 'forest', 'hill', 'grove'),
  loc('hill', 'mountain', 'start', 'ridge'),
  loc('ridge', 'mountain', 'hill', 'goal'),
  loc('goal', 'forest', 'ridge', 'field'),
  loc('grove', 'forest', 'start', 'glade'),
  loc('glade', 'forest', 'grove', 'field'),
  loc('field', 'any', 'glade', 'goal'),
]);

const hand = (h: Partial<Hand>): Hand => ({
  forest: 0,
  mountain: 0,
  water: 0,
  joker: 0,
  gold: 0,
  ...h,
});
const reach = (h: Partial<Hand>, from = 'start') => reachable(map, from, hand(h));
const to = (reaches: Reach[], id: string) => reaches.find((r) => r.location.id === id);
const ids = (reaches: Reach[]) => reaches.map((r) => r.location.id);
const route = (r: Reach | undefined) => r?.steps.map((s) => s.move.location.id);

describe('карта для тестов', () => {
  it('проходит проверки карты', () => {
    expect(validateLocationMap(map, new Set(['hunt']), new Set())).toEqual([]);
  });
});

describe('reachable', () => {
  it('ноль карт, а золото есть — ничего не достижимо', () => {
    expect(reach({ gold: 5 })).toEqual([]);
  });

  it('карта и золото — сосед достижим, оплата это карта и монета', () => {
    const hill = to(reach({ water: 1, gold: 1 }), 'hill');
    expect(route(hill)).toEqual(['hill']);
    expect(hill?.steps[0]?.payment).toEqual({ kind: 'card-and-gold' });
    expect(hill?.spent).toEqual(hand({ water: 1, gold: 1 }));
  });

  it('две неподходящие карты — сосед достижим, оплата это обе карты', () => {
    const hill = to(reach({ forest: 1, water: 1 }), 'hill');
    expect(hill?.steps[0]?.payment).toEqual({ kind: 'two-cards' });
    expect(hill?.spent).toEqual(hand({ forest: 1, water: 1 }));
  });

  it('джокер — достижимы только соседи, оплата это джокер', () => {
    const reaches = reach({ joker: 1 });
    expect(ids(reaches)).toEqual(['hill', 'grove']);
    for (const r of reaches) {
      expect(r.steps.map((s) => s.payment)).toEqual([{ kind: 'joker' }]);
      expect(r.spent).toEqual(hand({ joker: 1 }));
    }
  });

  it('карта местности цели — по 1 карте на шаг', () => {
    const hill = to(reach({ mountain: 1 }), 'hill');
    expect(hill?.steps[0]?.payment).toEqual({ kind: 'terrain-card', terrain: 'mountain' });
    expect(hill?.spent).toEqual(hand({ mountain: 1 }));
  });

  it('тройной символ — подойдёт карта с любым символом', () => {
    const field = to(reach({ water: 1 }, 'glade'), 'field');
    expect(field?.steps[0]?.payment).toEqual({ kind: 'terrain-card', terrain: 'any' });
    expect(field?.spent).toEqual(hand({ water: 1 }));
  });

  it('каждая карта тратится один раз', () => {
    expect(ids(reach({ mountain: 1 }))).toEqual(['hill']);
    const ridge = to(reach({ mountain: 2 }), 'ridge');
    expect(route(ridge)).toEqual(['hill', 'ridge']);
    expect(ridge?.spent).toEqual(hand({ mountain: 2 }));
  });

  it('у шага — способ оплаты из movement.ts, расход шагов ему соответствует', () => {
    // Карты местности, джокеры и золото за один шаг каждым способом.
    const cost = {
      'terrain-card': [1, 0, 0],
      'two-cards': [2, 0, 0],
      'card-and-gold': [1, 0, 1],
      joker: [0, 1, 0],
    } as const;
    const kinds = new Set<string>();
    const reaches = [
      { forest: 2, mountain: 1, water: 1, joker: 1, gold: 2 },
      { forest: 1, water: 1 },
      { water: 1, gold: 1 },
    ].flatMap((h) => reach(h));

    for (const r of reaches) {
      for (const { move, payment, spent } of r.steps) {
        kinds.add(payment.kind);
        expect(move.payments).toContainEqual(payment);
        expect([spent.forest + spent.mountain + spent.water, spent.joker, spent.gold]).toEqual(
          cost[payment.kind],
        );
        if (payment.kind === 'terrain-card' && payment.terrain !== 'any') {
          expect(spent[payment.terrain]).toBe(1);
        }
      }
      const total = (key: keyof Hand) => r.steps.reduce((sum, s) => sum + s.spent[key], 0);
      expect(r.spent).toEqual(
        hand({
          forest: total('forest'),
          mountain: total('mountain'),
          water: total('water'),
          joker: total('joker'),
          gold: total('gold'),
        }),
      );
    }
    expect([...kinds].sort()).toEqual(Object.keys(cost).sort());
  });

  it('обход по своим картам — длинная дорога, если кратчайшую не оплатить', () => {
    const goal = to(reach({ forest: 4 }), 'goal');
    expect(route(goal)).toEqual(['grove', 'glade', 'field', 'goal']);
    expect(goal?.steps.map((s) => s.payment.kind)).toEqual(Array(4).fill('terrain-card'));
    expect(goal?.spent).toEqual(hand({ forest: 4 }));
  });

  it('длинная дорога, если по ней меньше карт', () => {
    // Через горы: 2 + 2 + 1 = 5 карт, по лесу — 4.
    expect(route(to(reach({ forest: 6 }), 'goal'))).toEqual(['grove', 'glade', 'field', 'goal']);
  });

  it('при равной оплате — дорога короче', () => {
    // Через горы: гора, 2 леса, лес; по лесу: лес, лес, гора на тройной символ, лес.
    // Обе дороги стоят 4 карты.
    const goal = to(reach({ forest: 3, mountain: 1 }), 'goal');
    expect(route(goal)).toEqual(['hill', 'ridge', 'goal']);
    expect(goal?.steps.map((s) => s.payment.kind)).toEqual([
      'terrain-card',
      'two-cards',
      'terrain-card',
    ]);
  });

  describe('выбор оплаты: меньше карт, затем золота, затем джокеров', () => {
    const payment = (h: Partial<Hand>) => to(reach(h), 'hill')?.steps[0]?.payment.kind;

    it('карта местности, а не джокер', () => {
      expect(payment({ mountain: 1, joker: 1 })).toBe('terrain-card');
    });

    it('джокер, а не две карты или карта и золото', () => {
      expect(payment({ forest: 2, joker: 1, gold: 1 })).toBe('joker');
    });

    it('карта и золото, а не две карты', () => {
      expect(payment({ forest: 2, gold: 1 })).toBe('card-and-gold');
    });
  });

  it('текущая локация не входит, порядок — по числу шагов, затем по данным карты', () => {
    const reaches = reach({ forest: 10, mountain: 10, water: 10, joker: 10, gold: 10 });
    expect(ids(reaches)).toEqual(['hill', 'grove', 'ridge', 'glade', 'goal', 'field']);
    expect(reaches.map((r) => r.steps.length)).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('неверный ввод или неизвестная локация — ошибка', () => {
    expect(() => reach({ forest: -1 })).toThrow('forest');
    expect(() => reach({ gold: 1.5 })).toThrow('gold');
    expect(() => reach({ forest: 1 }, 'nowhere')).toThrow('нет локации nowhere');
  });

  it('карта поля, по 10 каждого: достижимы все локации, кроме текущей', () => {
    const continent = LocationMapSchema.parse(
      parseYaml(
        readFileSync(
          fileURLToPath(new URL(`../../src/content/${LOCATION_MAP_FILE}`, import.meta.url)),
          'utf8',
        ),
      ),
    );
    const from = continent[0]!.id;
    const all = { forest: 10, mountain: 10, water: 10, joker: 10, gold: 10 };
    const reaches = reachable(continent, from, all);
    expect(ids(reaches).sort()).toEqual(
      continent
        .map((l) => l.id)
        .filter((id) => id !== from)
        .sort(),
    );
  });
});
