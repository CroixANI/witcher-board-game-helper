/**
 * Перемещение в фазе I (openspec: movement-guide): соседние локации и способы оплаты перехода
 * (стр. 12). Без UI: карту передаёт вызывающий. Карты и золото игрока не нужны — способы
 * оплаты зависят только от местности цели.
 */
import type { Location } from './content-schemas';

export type Terrain = Location['terrain'];
export type PathType = Location['neighbors'][number]['path'];

/**
 * Способ оплаты перехода. У `terrain-card` — местность цели: `any` (тройной символ)
 * значит, что подойдёт 1 карта с любым символом местности.
 */
export type Payment =
  | { readonly kind: 'terrain-card'; readonly terrain: Terrain }
  | { readonly kind: 'two-cards' }
  | { readonly kind: 'card-and-gold' }
  | { readonly kind: 'joker' };

/** Переход в соседнюю локацию: пути к ней (сухопутный и морской равноценны) и способы оплаты. */
export type Move = {
  readonly location: Location;
  readonly paths: readonly PathType[];
  readonly payments: readonly Payment[];
};

/** Способы оплаты перехода в локацию с местностью `terrain`, в порядке книги правил. */
export function payments(terrain: Terrain): Payment[] {
  return [
    { kind: 'terrain-card', terrain },
    { kind: 'two-cards' },
    { kind: 'card-and-gold' },
    { kind: 'joker' },
  ];
}

/**
 * Соседи локации `from` в порядке данных карты, по одной записи на соседа: несколько путей
 * между парой локаций собираются в `paths`. Карта уже прошла проверки `location-map.ts`.
 */
export function neighbors(map: readonly Location[], from: string): Move[] {
  const byId = new Map(map.map((l) => [l.id, l]));
  const here = byId.get(from);
  if (!here) throw new Error(`movement: на карте нет локации ${from}`);

  const moves = new Map<string, { location: Location; paths: PathType[] }>();
  for (const { id, path } of here.neighbors) {
    const location = byId.get(id);
    if (!location) throw new Error(`movement: у ${from} неизвестный сосед ${id}`);
    const move = moves.get(id);
    if (!move) moves.set(id, { location, paths: [path] });
    else if (!move.paths.includes(path)) move.paths.push(path);
  }

  return [...moves.values()].map((m) => ({ ...m, payments: payments(m.location.terrain) }));
}
