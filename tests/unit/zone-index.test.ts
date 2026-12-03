// Обратный индекс зон поля: «зона → узлы/FAQ» и «компонент → зоны» (SPEC 11.5.1, ROADMAP R2.7, R5.5).
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { BOARD_ZONES } from '../../src/data/board-zones';
import {
  buildComponentZones,
  buildZoneIndex,
  type ZoneIndexNode,
  type ZoneWithComponents,
} from '../../src/lib/zone-index';

const ZONES = [
  { id: 'z-row' },
  { id: 'z-row-plus1', parent: 'z-row' },
  { id: 'z-row-minus1', parent: 'z-row' },
  { id: 'z-supply' },
];
const node = (id: string, zones?: string[]): ZoneIndexNode => ({
  id,
  title: `Узел ${id}`,
  ...(zones === undefined ? {} : { zones }),
});

describe('buildZoneIndex', () => {
  it('ключ на каждую зону, даже без узлов', () => {
    const index = buildZoneIndex(ZONES, { setup: [], turn: [] });
    expect([...index.keys()]).toEqual(['z-row', 'z-row-plus1', 'z-row-minus1', 'z-supply']);
    for (const uses of index.values()) expect(uses).toEqual([]);
  });

  it('узел попадает в свою зону; setup раньше turn, порядок узлов сохранён', () => {
    const index = buildZoneIndex(ZONES, {
      setup: [node('s06', ['z-supply']), node('s01')],
      turn: [node('t1', ['z-supply'])],
    });
    expect(index.get('z-supply')).toEqual([
      { graph: 'setup', id: 's06', title: 'Узел s06' },
      { graph: 'turn', id: 't1', title: 'Узел t1' },
    ]);
  });

  it('узел с подзоной попадает и в подзону, и в родителя; родитель не попадает в подзону', () => {
    const index = buildZoneIndex(ZONES, {
      setup: [node('s02', ['z-row'])],
      turn: [node('p3-buy', ['z-row-minus1'])],
    });
    expect(index.get('z-row')?.map((u) => u.id)).toEqual(['s02', 'p3-buy']);
    expect(index.get('z-row-minus1')?.map((u) => u.id)).toEqual(['p3-buy']);
    expect(index.get('z-row-plus1')).toEqual([]);
  });

  it('узел, указавший и родителя, и подзону, в родителе один раз', () => {
    const index = buildZoneIndex(ZONES, {
      setup: [],
      turn: [node('p3', ['z-row-plus1', 'z-row', 'z-row-minus1'])],
    });
    expect(index.get('z-row')?.map((u) => u.id)).toEqual(['p3']);
    expect(index.get('z-row-plus1')?.map((u) => u.id)).toEqual(['p3']);
  });

  it("FAQ попадает в зону и её родителя после узлов wizard'ов", () => {
    const index = buildZoneIndex(ZONES, {
      setup: [node('s02', ['z-row'])],
      turn: [],
      faq: [{ id: 'take-card-with-cost', title: 'Вопрос?', zones: ['z-row-minus1'] }],
    });
    expect(index.get('z-row')).toEqual([
      { graph: 'setup', id: 's02', title: 'Узел s02' },
      { graph: 'faq', id: 'take-card-with-cost', title: 'Вопрос?' },
    ]);
    expect(index.get('z-row-minus1')).toEqual([
      { graph: 'faq', id: 'take-card-with-cost', title: 'Вопрос?' },
    ]);
  });

  it('неизвестная зона в FAQ — ошибка с источником faq', () => {
    expect(() =>
      buildZoneIndex(ZONES, { setup: [], turn: [], faq: [node('q', ['z-nope'])] }),
    ).toThrow(/faq: узел q: неизвестная зона z-nope/);
  });

  it('неизвестная зона в узле — понятная ошибка', () => {
    expect(() => buildZoneIndex(ZONES, { setup: [node('s1', ['z-nope'])], turn: [] })).toThrow(
      /узел s1: неизвестная зона z-nope/,
    );
  });
});

describe('buildZoneIndex на реальном контенте подготовки', () => {
  const dir = fileURLToPath(new URL('../../src/content/setup', import.meta.url));
  const setup = readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const text = readFileSync(`${dir}/${f}`, 'utf8');
      const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
      return parseYaml(front) as { order: number; node: ZoneIndexNode };
    })
    .toSorted((a, b) => a.order - b.order)
    .map((e) => e.node);
  const index = buildZoneIndex(BOARD_ZONES, { setup, turn: [] });

  it('ряд карт и его подзоны: s02 в родителе, подзоны пока пусты', () => {
    expect(index.get('z-action-row')?.map((u) => u.id)).toEqual(['s02-action-row']);
    expect(index.get('z-action-row-minus1')).toEqual([]);
  });

  it('у каждой зоны первого уровня есть хотя бы один шаг подготовки', () => {
    const empty = BOARD_ZONES.filter((z) => !z.parent && !index.get(z.id)?.length).map((z) => z.id);
    expect(empty).toEqual([]);
  });
});

describe('buildComponentZones', () => {
  const zones: ZoneWithComponents[] = [
    { id: 'z-deck', title: 'Колода', components: ['action', 'action'] },
    { id: 'z-row', title: 'Ряд карт', components: ['action'] },
    { id: 'z-row-plus1', parent: 'z-row', title: 'У колоды (+1)', components: ['action'] },
    { id: 'z-row-minus1', parent: 'z-row', title: 'Дальняя (−1)', components: ['action'] },
    { id: 'z-decks', title: 'Колоды исследования', components: ['city', 'wilds', 'only-parent'] },
    { id: 'z-city', parent: 'z-decks', title: 'Город', components: ['city', 'only-child'] },
    { id: 'z-wilds', parent: 'z-decks', title: 'Окрестности', components: ['wilds'] },
    { id: 'z-supply', title: 'Запас', components: ['gold'] },
    { id: 'z-map', title: 'Карта', components: ['gold'] },
  ];
  const index = buildComponentZones(zones);

  it('сохраняет порядок зон и не дублирует зону при повторе компонента', () => {
    expect(index.get('gold')).toEqual([
      { id: 'z-supply', title: 'Запас' },
      { id: 'z-map', title: 'Карта' },
    ]);
    expect(index.get('missing')).toBeUndefined();
  });

  it('если компонент в родителе и во всех его подзонах — оставляет только родителя', () => {
    expect(index.get('action')).toEqual([
      { id: 'z-deck', title: 'Колода' },
      { id: 'z-row', title: 'Ряд карт' },
    ]);
  });

  it('если компонент в родителе и только в части подзон — оставляет конкретные подзоны', () => {
    expect(index.get('city')).toEqual([{ id: 'z-city', title: 'Город' }]);
    expect(index.get('wilds')).toEqual([{ id: 'z-wilds', title: 'Окрестности' }]);
  });

  it('если компонент только в родителе или только в подзоне — оставляет указанную зону', () => {
    expect(index.get('only-parent')).toEqual([{ id: 'z-decks', title: 'Колоды исследования' }]);
    expect(index.get('only-child')).toEqual([{ id: 'z-city', title: 'Город' }]);
  });
});

describe('buildComponentZones на реальном контенте', () => {
  const zonesDir = fileURLToPath(new URL('../../src/content/zones', import.meta.url));
  const componentsDir = fileURLToPath(new URL('../../src/content/components', import.meta.url));
  const zones: ZoneWithComponents[] = BOARD_ZONES.map((bz) => {
    const raw = parseYaml(readFileSync(`${zonesDir}/${bz.id}.yaml`, 'utf8')) as {
      title: string;
      components?: string[];
    };
    return {
      id: bz.id,
      ...(bz.parent === undefined ? {} : { parent: bz.parent }),
      title: raw.title,
      components: raw.components ?? [],
    };
  });
  const componentIds = readdirSync(componentsDir)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => f.slice(0, -'.yaml'.length))
    .sort();
  const index = buildComponentZones(zones);

  it('у всех 23 компонентов есть хотя бы одна зона', () => {
    expect(componentIds).toHaveLength(23);
    const missing = componentIds.filter((id) => !(index.get(id)?.length ?? 0));
    expect(missing).toEqual([]);
  });

  it('ряд карт действий схлопнут до родителя, колоды исследования — до конкретной подзоны', () => {
    expect(index.get('action-card')?.map((z) => z.id)).toEqual(['z-action-deck', 'z-action-row']);
    expect(index.get('exploration-city')?.map((z) => z.id)).toEqual(['z-exploration-city']);
    expect(index.get('exploration-wilds')?.map((z) => z.id)).toEqual(['z-exploration-wilds']);
    expect(index.get('event-card')?.map((z) => z.id)).toEqual(['z-event-deck']);
    expect(index.get('monster-token')?.map((z) => z.id)).toEqual([
      'z-map',
      'z-monster-slots',
      'z-monster-supply',
    ]);
  });
});
