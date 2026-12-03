/**
 * Обратные индексы зон поля (SPEC 11.5.1, ROADMAP R2.7, R5.5):
 * - «зона поля → где используется» (узлы `setup`, `turn` и вопросы FAQ);
 * - «компонент → где лежит» (из `zones/*.yaml`, не дублируется в компонентах).
 */
import { BOARD_ZONES } from '../data/board-zones';
import type { GraphName } from './wizard-engine';

export type ZoneIndexNode = {
  readonly id: string;
  readonly title: string;
  readonly zones?: readonly string[] | undefined;
};
/** Откуда ссылка на зону: граф wizard'а или FAQ. */
export type ZoneSource = GraphName | 'faq';
export type ZoneUse = { graph: ZoneSource; id: string; title: string };
export type ZoneIndex = ReadonlyMap<string, readonly ZoneUse[]>;

export type ZoneWithComponents = {
  readonly id: string;
  readonly parent?: string | undefined;
  readonly title: string;
  readonly components?: readonly string[] | undefined;
};
export type ComponentZoneRef = { readonly id: string; readonly title: string };
export type ComponentZoneIndex = ReadonlyMap<string, readonly ComponentZoneRef[]>;

export function buildZoneIndex(
  zones: readonly { readonly id: string; readonly parent?: string | undefined }[],
  sources: Readonly<Record<GraphName, readonly ZoneIndexNode[]>> & {
    readonly faq?: readonly ZoneIndexNode[];
  },
): ZoneIndex {
  const parentOf = new Map(zones.map((z) => [z.id, z.parent]));
  const index = new Map<string, ZoneUse[]>(zones.map((z) => [z.id, []]));
  for (const graph of ['setup', 'turn', 'faq'] as const) {
    for (const node of sources[graph] ?? []) {
      const targets = new Set<string>();
      for (const zone of node.zones ?? []) {
        if (!parentOf.has(zone))
          throw new Error(`zone-index: ${graph}: узел ${node.id}: неизвестная зона ${zone}`);
        targets.add(zone);
        const parent = parentOf.get(zone);
        if (parent !== undefined) targets.add(parent);
      }
      for (const zone of targets) index.get(zone)?.push({ graph, id: node.id, title: node.title });
    }
  }
  return index;
}

/** Индекс по коллекциям Astro. Вызывать только на этапе сборки (frontmatter страниц). */
export async function loadZoneIndex(): Promise<ZoneIndex> {
  const { getCollection } = await import('astro:content');
  const setup = (await getCollection('setup'))
    .map((e) => e.data)
    .toSorted((a, b) => a.order - b.order)
    .map((e) => e.node);
  const turn = (await getCollection('turn')).flatMap((e) => e.data.nodes);
  const faq = (await getCollection('faq'))
    .toSorted((a, b) => a.data.question.localeCompare(b.data.question, 'ru'))
    .map((e) => ({ id: e.id, title: e.data.question, zones: e.data.zones }));
  return buildZoneIndex(BOARD_ZONES, { setup, turn, faq });
}

/**
 * Обратный индекс «компонент → зоны» (R5.5): сохраняет порядок зон, не дублирует зону и
 * схлопывает пары «родитель + подзоны»: если компонент во всех подзонах родителя — остаётся
 * только родитель; если лишь в части подзон — остаются конкретные подзоны.
 */
export function buildComponentZones(zones: readonly ZoneWithComponents[]): ComponentZoneIndex {
  const childrenOf = new Map<string, string[]>();
  const raw = new Map<string, Set<string>>();

  for (const zone of zones) {
    if (zone.parent !== undefined) {
      const list = childrenOf.get(zone.parent) ?? [];
      list.push(zone.id);
      childrenOf.set(zone.parent, list);
    }
    for (const componentId of zone.components ?? []) {
      const set = raw.get(componentId) ?? new Set<string>();
      set.add(zone.id);
      raw.set(componentId, set);
    }
  }

  const index = new Map<string, ComponentZoneRef[]>();
  for (const [componentId, zoneSet] of raw) {
    const drop = new Set<string>();
    for (const [parentId, childIds] of childrenOf) {
      if (!zoneSet.has(parentId)) continue;
      const matched = childIds.filter((id) => zoneSet.has(id)).length;
      if (matched === childIds.length) {
        for (const id of childIds) drop.add(id);
      } else if (matched > 0) {
        drop.add(parentId);
      }
    }
    const refs: ComponentZoneRef[] = [];
    for (const zone of zones) {
      if (zoneSet.has(zone.id) && !drop.has(zone.id)) {
        refs.push({ id: zone.id, title: zone.title });
      }
    }
    index.set(componentId, refs);
  }
  return index;
}

/** Индекс «компонент → зоны» по коллекциям Astro. Вызывать только на этапе сборки. */
export async function loadComponentZones(): Promise<ComponentZoneIndex> {
  const { getCollection } = await import('astro:content');
  const byId = new Map((await getCollection('zones')).map((e) => [e.id, e.data]));
  const zones: ZoneWithComponents[] = BOARD_ZONES.map((z) => {
    const data = byId.get(z.id);
    if (data === undefined)
      throw new Error(`zone-index: нет текста зоны ${z.id} в src/content/zones`);
    return {
      id: z.id,
      ...(z.parent === undefined ? {} : { parent: z.parent }),
      title: data.title,
      components: data.components.map((c) => c.id),
    };
  });
  return buildComponentZones(zones);
}
