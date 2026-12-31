import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateContent } from '../../scripts/validate-content';
import { LOCATION_MAP_FILE, LocationMapSchema, type Location } from '../../src/lib/content-schemas';
import { SKILL_RAISE_ACTION, validateLocationMap } from '../../src/lib/location-map';

const root = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const svgDir = root('src/assets/svg');

const ACTION_IDS: ReadonlySet<string> = new Set([
  SKILL_RAISE_ACTION,
  'hunt',
  'elixir',
  'school-training',
]);
const SCHOOL_IDS: ReadonlySet<string> = new Set(['wolf', 'cat']);

const rawFixture: unknown = parseYaml(
  readFileSync(root('tests/fixtures/location-map/continent.yaml'), 'utf8'),
);

/** Свежая копия валидной синтетической карты (тест может её портить). */
function fixture(): Location[] {
  return LocationMapSchema.parse(structuredClone(rawFixture));
}

function at(map: Location[], id: string): Location {
  const loc = map.find((l) => l.id === id);
  if (!loc) throw new Error(`в фикстуре нет локации ${id}`);
  return loc;
}

const check = (map: Location[], schools: ReadonlySet<string> = SCHOOL_IDS) =>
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
      actions: [{ id: SKILL_RAISE_ACTION, skill: 'combat' }],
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

  it('принимает terrain: any (тройной символ местности)', () => {
    const raw = structuredClone(rawFixture) as Record<string, unknown>[];
    raw[0]!.terrain = 'any';
    const parsed = LocationMapSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.[0]?.terrain).toBe('any');
  });

  it.each([
    [
      'terrain вне forest/mountain/water/any',
      (l: Record<string, unknown>) => (l.terrain = 'desert'),
    ],
    [
      'terrain списком из трёх местностей',
      (l: Record<string, unknown>) => (l.terrain = ['forest', 'mountain', 'water']),
    ],
    ['terrain в другом регистре', (l: Record<string, unknown>) => (l.terrain = 'Any')],
    [
      'тип пути вне land/sea',
      (l: Record<string, unknown>) => (l.neighbors = [{ id: 'beta', path: 'air' }]),
    ],
    [
      'неизвестный навык',
      (l: Record<string, unknown>) => (l.actions = [{ id: SKILL_RAISE_ACTION, skill: 'flying' }]),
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

  it('локация с terrain: any проходит проверки', () => {
    const map = fixture();
    map.push({
      id: 'omega',
      name: 'Омега',
      terrain: 'any',
      neighbors: [{ id: 'delta', path: 'land' }],
      actions: [{ id: 'school-training' }],
    });
    at(map, 'delta').neighbors.push({ id: 'omega', path: 'land' });
    expect(check(map)).toEqual([]);
  });

  it('id повышения навыка совпадает с файлом в контенте', () => {
    expect(existsSync(root(`src/content/location-actions/${SKILL_RAISE_ACTION}.yaml`))).toBe(true);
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

    it('локация — сосед сама себе', () => {
      const map = fixture();
      at(map, 'alpha').neighbors.push({ id: 'alpha', path: 'land' });
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Альфа');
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

    it('отдельный «остров» из двух связанных локаций — одна ошибка с обеими', () => {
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
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Дзета');
      expect(errors[0]).toContain('Эта');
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
      at(map, 'alpha').actions = [{ id: SKILL_RAISE_ACTION }];
      const errors = check(map);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Альфа');
      expect(errors[0]).toContain(SKILL_RAISE_ACTION);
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

describe('validate-content: карта со справочниками из src/content', () => {
  let contentDir = '';
  const mapFile = () => join(contentDir, LOCATION_MAP_FILE);
  const run = () => validateContent({ contentDir, svgDir }).errors;
  function writeMap(map: Location[]) {
    mkdirSync(dirname(mapFile()), { recursive: true });
    writeFileSync(mapFile(), stringifyYaml(map));
  }

  // Временное дерево: настоящий src/content не трогаем. Действия ссылаются на rules,
  // rules — друг на друга; остальные коллекции карте не нужны.
  beforeAll(() => {
    contentDir = mkdtempSync(join(tmpdir(), 'location-map-'));
    for (const dir of ['rules', 'schools', 'location-actions']) {
      cpSync(root(`src/content/${dir}`), join(contentDir, dir), { recursive: true });
    }
  });
  afterAll(() => rmSync(contentDir, { recursive: true, force: true }));

  const realSchools = readdirSync(root('src/content/schools'))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => f.slice(0, -'.yaml'.length));

  /** Синтетическая карта, где у каждой настоящей школы ровно одна локация. */
  function mapWithRealSchools(): Location[] {
    const map = fixture();
    for (const loc of map) delete loc.school;
    realSchools.forEach((school, i) => {
      let loc = map[i];
      if (!loc) {
        loc = {
          id: `extra-${i}`,
          name: `Доп ${i}`,
          terrain: 'forest',
          neighbors: [{ id: 'alpha', path: 'land' }],
          actions: [],
        };
        at(map, 'alpha').neighbors.push({ id: loc.id, path: 'land' });
        map.push(loc);
      }
      loc.school = school;
    });
    return map;
  }

  it('валидная карта с настоящими действиями и школами — без ошибок', () => {
    writeMap(mapWithRealSchools());
    expect(run()).toEqual([]);
  });

  it('локация с terrain: any (как Бехельт Нар) — без ошибок', () => {
    const map = mapWithRealSchools();
    map.push({
      id: 'omega',
      name: 'Омега',
      terrain: 'any',
      neighbors: [{ id: 'alpha', path: 'land' }],
      actions: [{ id: 'school-training' }],
    });
    at(map, 'alpha').neighbors.push({ id: 'omega', path: 'land' });
    writeMap(map);
    expect(run()).toEqual([]);
  });

  it('незнакомое действие и школа без локации видны в диагностике', () => {
    const map = mapWithRealSchools();
    const alpha = at(map, 'alpha');
    const orphan = alpha.school ?? '';
    delete alpha.school;
    at(map, 'gamma').actions.push({ id: 'teleport' });
    writeMap(map);
    const errors = run();
    expect(errors).toHaveLength(2);
    expect(errors).toContainEqual(
      expect.stringMatching(/^map\/continent\.yaml: .*Гамма.*teleport/),
    );
    expect(errors).toContainEqual(
      expect.stringMatching(new RegExp(`^map/continent\\.yaml: .*школы ${orphan}\\b`)),
    );
  });

  it('нет файла карты — проверка пропускается', () => {
    rmSync(mapFile(), { force: true });
    expect(run()).toEqual([]);
  });

  it('синтаксически битый YAML — одна ошибка чтения', () => {
    mkdirSync(dirname(mapFile()), { recursive: true });
    writeFileSync(mapFile(), '- id: alpha\n  name: [Альфа\n');
    const errors = run();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^map\/continent\.yaml: не читается: /);
  });
});

describe('данные карты базовой игры', () => {
  const map = LocationMapSchema.parse(
    parseYaml(readFileSync(root(`src/content/${LOCATION_MAP_FILE}`), 'utf8')),
  );

  it('19 локаций: Бехельт Нар с тройным символом и по 6 леса, гор и воды', () => {
    expect(map).toHaveLength(19);
    const terrains = map.map((l) => l.terrain);
    expect(terrains.filter((t) => t === 'any')).toHaveLength(1);
    for (const terrain of ['forest', 'mountain', 'water'] as const) {
      expect(terrains.filter((t) => t === terrain)).toHaveLength(6);
    }
    expect(map.find((l) => l.id === 'behelt-nar')?.terrain).toBe('any');
  });
});
