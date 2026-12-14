import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import type { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import { validateContent } from '../../scripts/validate-content';
import { LocationMapSchema } from '../../src/lib/content-schemas';
import { validateLocationMap } from '../../src/lib/location-map';

type LocationMap = z.output<typeof LocationMapSchema>;
type Location = LocationMap[number];

const root = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const svgDir = root('src/assets/svg');

/** id действия «Повышение навыка» из src/content/location-actions/. */
const SKILL_RAISE = 'skill-raise';
const ACTION_IDS: ReadonlySet<string> = new Set([SKILL_RAISE, 'hunt', 'elixir', 'school-training']);
const SCHOOL_IDS: ReadonlySet<string> = new Set(['wolf', 'cat']);

const rawFixture: unknown = parseYaml(
  readFileSync(root('tests/fixtures/location-map/continent.yaml'), 'utf8'),
);

/** Свежая копия валидной синтетической карты (тест может её портить). */
function fixture(): LocationMap {
  return LocationMapSchema.parse(structuredClone(rawFixture));
}

function at(map: LocationMap, id: string): Location {
  const loc = map.find((l) => l.id === id);
  if (!loc) throw new Error(`в фикстуре нет локации ${id}`);
  return loc;
}

const check = (map: LocationMap, schools: ReadonlySet<string> = SCHOOL_IDS) =>
  validateLocationMap(map, ACTION_IDS, schools);

describe('LocationMapSchema', () => {
  it('принимает синтетическую карту: корень — список локаций', () => {
    const map = fixture();
    expect(map.map((l) => l.id)).toEqual(['alpha', 'beta', 'gamma', 'delta']);
    expect(at(map, 'alpha')).toMatchObject({
      name: 'Альфа',
      terrain: 'forest',
      school: 'wolf',
      neighbors: [
        { id: 'beta', path: 'land' },
        { id: 'gamma', path: 'sea' },
      ],
      actions: [{ id: SKILL_RAISE, skill: 'combat' }],
    });
    expect(at(map, 'beta').school).toBeUndefined();
    expect(at(map, 'beta').actions).toEqual([{ id: 'hunt' }]);
  });

  it('корень-объект не принимается', () => {
    expect(LocationMapSchema.safeParse({ locations: rawFixture }).success).toBe(false);
  });

  it('пустой список не принимается', () => {
    expect(LocationMapSchema.safeParse([]).success).toBe(false);
  });

  it.each([
    ['terrain вне forest/mountain/water', (l: Record<string, unknown>) => (l.terrain = 'desert')],
    [
      'тип пути вне land/sea',
      (l: Record<string, unknown>) => (l.neighbors = [{ id: 'beta', path: 'air' }]),
    ],
    [
      'неизвестный навык',
      (l: Record<string, unknown>) => (l.actions = [{ id: SKILL_RAISE, skill: 'flying' }]),
    ],
    ['лишнее поле локации', (l: Record<string, unknown>) => (l.extra = true)],
    ['нет name', (l: Record<string, unknown>) => delete l.name],
  ])('отклоняет: %s', (_, spoil) => {
    const raw = structuredClone(rawFixture) as Record<string, unknown>[];
    spoil(raw[0]!);
    expect(LocationMapSchema.safeParse(raw).success).toBe(false);
  });
});

describe('validateLocationMap', () => {
  it('валидная карта — без ошибок', () => {
    expect(check(fixture())).toEqual([]);
  });

  it('id повышения навыка совпадает с файлом в контенте', () => {
    expect(existsSync(root(`src/content/location-actions/${SKILL_RAISE}.yaml`))).toBe(true);
  });

  it('повтор id: одна ошибка с обеими локациями, без каскада проверок графа', () => {
    const map = fixture();
    at(map, 'delta').id = 'beta';
    const errors = check(map);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Бета');
    expect(errors[0]).toContain('Дельта');
  });

  describe('симметрия путей', () => {
    it('односторонний путь: ошибка с названиями обеих локаций', () => {
      const map = fixture();
      at(map, 'beta').neighbors = at(map, 'beta').neighbors.filter((n) => n.id !== 'alpha');
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Альфа');
      expect(errors[0]).toContain('Бета');
    });

    it('тип пути не совпадает в двух направлениях', () => {
      const map = fixture();
      at(map, 'alpha').neighbors = [
        { id: 'beta', path: 'sea' },
        { id: 'gamma', path: 'sea' },
      ];
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Альфа');
      expect(errors[0]).toContain('Бета');
    });

    it('два симметричных пути между парой (по суше и по морю) допустимы', () => {
      const map = fixture();
      at(map, 'alpha').neighbors.push({ id: 'beta', path: 'sea' });
      at(map, 'beta').neighbors.push({ id: 'alpha', path: 'sea' });
      expect(check(map)).toEqual([]);
    });

    it('неизвестный сосед', () => {
      const map = fixture();
      at(map, 'alpha').neighbors.push({ id: 'omega', path: 'land' });
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Альфа');
      expect(errors[0]).toContain('omega');
    });
  });

  describe('связность', () => {
    it('локация без соседей — ошибка', () => {
      const map = fixture();
      map.push({ id: 'epsilon', name: 'Эпсилон', terrain: 'forest', neighbors: [], actions: [] });
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Эпсилон');
    });

    it('отдельный «остров» из двух связанных локаций — ошибка с обеими', () => {
      const map = fixture();
      map.push(
        {
          id: 'zeta',
          name: 'Дзета',
          terrain: 'forest',
          neighbors: [{ id: 'eta', path: 'land' }],
          actions: [],
        },
        {
          id: 'eta',
          name: 'Эта',
          terrain: 'mountain',
          neighbors: [{ id: 'zeta', path: 'land' }],
          actions: [],
        },
      );
      const errors = check(map);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.join('\n')).toContain('Дзета');
      expect(errors.join('\n')).toContain('Эта');
    });
  });

  describe('действия', () => {
    it('неизвестное действие', () => {
      const map = fixture();
      at(map, 'gamma').actions.push({ id: 'teleport' });
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Гамма');
      expect(errors[0]).toContain('teleport');
    });

    it('повышение навыка без skill', () => {
      const map = fixture();
      at(map, 'alpha').actions = [{ id: SKILL_RAISE }];
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Альфа');
      expect(errors[0]).toContain(SKILL_RAISE);
    });

    it('skill у действия, которое не повышает навык', () => {
      const map = fixture();
      at(map, 'beta').actions = [{ id: 'hunt', skill: 'combat' }];
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Бета');
      expect(errors[0]).toContain('hunt');
    });
  });

  describe('школы', () => {
    it('у школы нет локации', () => {
      const errors = check(fixture(), new Set([...SCHOOL_IDS, 'griffin']));
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('griffin');
    });

    it('у школы две локации — ошибка с названиями обеих', () => {
      const map = fixture();
      at(map, 'beta').school = 'wolf';
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('wolf');
      expect(errors[0]).toContain('Альфа');
      expect(errors[0]).toContain('Бета');
    });

    it('неизвестная школа', () => {
      const map = fixture();
      at(map, 'beta').school = 'manticore';
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Бета');
      expect(errors[0]).toContain('manticore');
    });
  });
});

describe('validate-content: карта (src/content/map/continent.yaml)', () => {
  const bad = (name: string) =>
    validateContent({ contentDir: root(`tests/fixtures/bad/${name}`), svgDir }).errors;

  it('односторонний путь ломает проверку контента', () => {
    const errors = bad('location-map-one-way');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^map\/continent\.yaml: /);
    expect(errors[0]).toContain('Бета');
    expect(errors[0]).toContain('Гамма');
  });

  it('ошибка схемы — с файлом и путём поля, без каскада проверок графа', () => {
    const errors = bad('location-map-schema');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^map\/continent\.yaml: 0\.terrain: /);
  });
});
