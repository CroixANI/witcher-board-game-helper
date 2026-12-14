/**
 * Проверки карты Континента сверх схемы (openspec add-location-map): уникальность id,
 * симметрия путей, связность, ссылки на действия и по одной локации на школу.
 * Чистые функции без файловой системы: данные подаёт scripts/validate-content.ts, тесты — фикстуры.
 */
import type { Location } from './content-schemas';

/** id действия «Повышение навыка» (src/content/location-actions/): только у него есть `skill`. */
export const SKILL_RAISE_ACTION = 'skill-raise';

const quote = (name: string) => `«${name}»`;
const names = (locs: readonly Location[]) => locs.map((l) => quote(l.name)).join(', ');

/** Ошибки карты; пустой список — карта корректна. Карта уже прошла `LocationMapSchema`. */
export function validateLocationMap(
  map: readonly Location[],
  actionIds: ReadonlySet<string>,
  schoolIds: ReadonlySet<string>,
): string[] {
  const errors = checkUniqueIds(map);
  // С повторами id граф неоднозначен: симметрия и связность дали бы ложные ошибки.
  if (!errors.length) errors.push(...checkGraph(map));
  for (const loc of map) errors.push(...checkActions(loc, actionIds));
  errors.push(...checkSchools(map, schoolIds));
  return errors;
}

function checkUniqueIds(map: readonly Location[]): string[] {
  const byId = new Map<string, Location[]>();
  for (const loc of map) byId.set(loc.id, [...(byId.get(loc.id) ?? []), loc]);
  return [...byId]
    .filter(([, locs]) => locs.length > 1)
    .map(([id, locs]) => `id ${id} повторяется: ${names(locs)}`);
}

function checkGraph(map: readonly Location[]): string[] {
  const errors: string[] = [];
  const byId = new Map<string, Location>(map.map((l) => [l.id, l]));
  /** Типы путей по направлению `from → to` (несколько путей между парой допустимы). */
  const paths = new Map<string, string[]>();
  const adjacency = new Map<string, Set<string>>(map.map((l) => [l.id, new Set()]));

  for (const loc of map) {
    for (const { id, path } of loc.neighbors) {
      if (id === loc.id) {
        errors.push(`${quote(loc.name)}: указана соседом сама себе`);
      } else if (!byId.has(id)) {
        errors.push(`${quote(loc.name)}: неизвестный сосед ${id}`);
      } else {
        const key = `${loc.id}→${id}`;
        paths.set(key, [...(paths.get(key) ?? []), path]);
        // Связность — по неориентированным рёбрам: односторонний путь уже ошибка симметрии.
        adjacency.get(loc.id)?.add(id);
        adjacency.get(id)?.add(loc.id);
      }
    }
  }

  // Симметрия: одна ошибка на пару, сравниваются отсортированные списки типов путей.
  const seen = new Set<string>();
  for (const key of paths.keys()) {
    const [a = '', b = ''] = key.split('→');
    const pair = [a, b].sort().join('→');
    if (seen.has(pair)) continue;
    seen.add(pair);
    const ab = [...(paths.get(`${a}→${b}`) ?? [])].sort().join(', ');
    const ba = [...(paths.get(`${b}→${a}`) ?? [])].sort().join(', ');
    if (ab === ba) continue;
    const nameA = quote(byId.get(a)?.name ?? a);
    const nameB = quote(byId.get(b)?.name ?? b);
    errors.push(
      ba
        ? `пути между ${nameA} и ${nameB} не совпадают: ${nameA} → ${ab}; ${nameB} → ${ba}`
        : `односторонний путь: ${nameA} называет соседом ${nameB}, а ${nameB} ${nameA} — нет`,
    );
  }

  // Связность: обход от первой локации, все недостижимые — одной ошибкой.
  const start = map[0];
  if (!start) return errors;
  const reached = new Set([start.id]);
  const queue = [start.id];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const next of adjacency.get(id) ?? []) {
      if (!reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  const lost = map.filter((l) => !reached.has(l.id));
  if (lost.length) {
    errors.push(`карта несвязна: от ${quote(start.name)} не дойти до ${names(lost)}`);
  }
  return errors;
}

function checkActions(loc: Location, actionIds: ReadonlySet<string>): string[] {
  const where = quote(loc.name);
  return loc.actions.flatMap(({ id, skill }) => {
    if (!actionIds.has(id)) return [`${where}: неизвестное действие ${id}`];
    if (id === SKILL_RAISE_ACTION && !skill) {
      return [`${where}: у действия ${id} не указан skill`];
    }
    if (id !== SKILL_RAISE_ACTION && skill) {
      return [`${where}: skill у действия ${id}, которое не повышает навык`];
    }
    return [];
  });
}

function checkSchools(map: readonly Location[], schoolIds: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const bySchool = new Map<string, Location[]>();
  for (const loc of map) {
    if (loc.school === undefined) continue;
    if (schoolIds.has(loc.school)) {
      bySchool.set(loc.school, [...(bySchool.get(loc.school) ?? []), loc]);
    } else {
      errors.push(`${quote(loc.name)}: неизвестная школа ${loc.school}`);
    }
  }
  for (const school of schoolIds) {
    const locs = bySchool.get(school) ?? [];
    if (!locs.length) errors.push(`у школы ${school} нет локации`);
    if (locs.length > 1) errors.push(`у школы ${school} несколько локаций: ${names(locs)}`);
  }
  return errors;
}
