/**
 * Бюджет производительности собранного сайта (ROADMAP R6.3, SPEC 12.6).
 * Запуск: `npm run build && npm run check:budget` (в CI — после сборки).
 *
 * - JS страницы в gzip: все скрипты, на которые ссылается HTML, плюс их статические и динамические
 *   импорты. Динамические считаются тоже: это верхняя оценка того, что страница может загрузить.
 * - Шрифт заголовков: каждый `woff2` в сборке ≤ лимита, хотя бы один есть, внешних шрифтов нет.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const KB = 1024;

export interface BudgetOptions {
  /** Base path сайта со слешами по краям, `/witcher-board-game-helper/`. */
  base: string;
  pages: ReadonlyArray<{ route: string; maxJsKb: number }>;
  maxFontKb: number;
}

export interface BudgetResult {
  name: string;
  /** Байты (для проверок «есть / нет» — число нарушений). */
  actual: number;
  limit: number;
  ok: boolean;
  /** Счётчик (число нарушений), а не размер в байтах. */
  count?: true;
  note?: string | undefined;
}

export const BUDGET: BudgetOptions = {
  base: '/witcher-board-game-helper/',
  pages: [
    { route: 'turn/', maxJsKb: 40 },
    { route: 'setup/', maxJsKb: 40 },
  ],
  maxFontKb: 40,
};

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Относительные импорты в собранном коде: статические и `import()` в любых кавычках
// (сборка пишет динамические в обратных: import(`./x.js`)), в том числе в подкаталоги и `../`.
const MODULE_IMPORT = /["'`](\.{1,2}\/[\w./-]+\.js)["'`]/g;
// Чужой хост шрифтов (в т. ч. protocol-relative `//…`) или абсолютный URL файла шрифта.
const EXTERNAL_FONT =
  /(?:https?:)?\/\/(?:fonts\.[\w.-]+|use\.typekit\.net|use\.fontawesome\.com|[^"'\s()<>]+\.(?:woff2?|ttf|otf)\b)/i;
const SCRIPT_TAG = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;

/** Тела inline-скриптов (без `src`, не данные вроде `application/ld+json`). */
export function inlineScripts(dist: string, route: string): string[] {
  const html = readHtml(dist, route);
  return [...html.matchAll(SCRIPT_TAG)]
    .filter(([, attrs, body]) => {
      if (/(?:^|\s)src=/.test(attrs!) || !body!.trim()) return false;
      const type = /(?:^|\s)type=["']([^"']*)["']/i.exec(attrs!)?.[1];
      return !type || /^(?:module|text\/javascript|application\/javascript)$/.test(type);
    })
    .map(([, , body]) => body!);
}

function readHtml(dist: string, route: string): string {
  const htmlPath = join(dist, route, 'index.html');
  if (!existsSync(htmlPath)) throw new Error(`Нет страницы ${route}index.html в ${dist}`);
  return readFileSync(htmlPath, 'utf8');
}

/**
 * Внешние скрипты страницы: пути относительно `dist/`, без повторов. Начало — любые ссылки
 * `<base>….js` в HTML (атрибуты и inline-скрипты), дальше — импорты внутри файлов.
 * Ссылка на отсутствующий файл — ошибка: иначе бюджет молча занизился бы.
 */
export function pageScripts(dist: string, route: string, base: string): string[] {
  const html = readHtml(dist, route);
  const found = new Set<string>();
  const visit = (raw: string, from: string) => {
    const file = posix.normalize(raw);
    if (found.has(file)) return;
    if (file.startsWith('../') || !existsSync(join(dist, file))) {
      throw new Error(`Нет файла ${file}, на который ссылается ${from}`);
    }
    found.add(file);
    const dir = posix.dirname(file);
    const code = readFileSync(join(dist, file), 'utf8');
    for (const [, rel] of code.matchAll(MODULE_IMPORT)) visit(posix.join(dir, rel!), file);
  };
  const reference = new RegExp(`["'\`(]${escapeRegExp(base)}([\\w./-]+\\.js)["'\`)]`, 'g');
  for (const [, file] of html.matchAll(reference)) visit(file!, `${route}index.html`);
  return [...found];
}

const gzipSize = (data: string | Buffer) => gzipSync(data, { level: 9 }).length;

export function gzipBytes(files: readonly string[]): number {
  return files.reduce((sum, file) => sum + gzipSize(readFileSync(file)), 0);
}

function walk(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => !file.startsWith('pagefind/'));
}

export function checkBudget(
  dist: string,
  { base, pages, maxFontKb }: BudgetOptions,
): { ok: boolean; results: BudgetResult[] } {
  const results: BudgetResult[] = [];

  for (const { route, maxJsKb } of pages) {
    const scripts = pageScripts(dist, route, base);
    // Inline-скрипты жмутся отдельно: оценка чуть выше реальной (в HTML они сжимаются вместе).
    const actual =
      gzipBytes(scripts.map((file) => join(dist, file))) +
      inlineScripts(dist, route).reduce((sum, body) => sum + gzipSize(body), 0);
    results.push({
      name: `JS /${route}`,
      actual,
      limit: maxJsKb * KB,
      // Страницы с островами без скриптов не бывает: ноль значит, что разбор HTML перестал работать.
      ok: scripts.length > 0 && actual <= maxJsKb * KB,
      note: scripts.length > 0 ? `${scripts.length} файлов + inline, gzip` : 'скрипты не найдены',
    });
  }

  const files = walk(dist);
  const fonts = files.filter((file) => file.endsWith('.woff2'));
  if (fonts.length === 0) {
    results.push({
      name: 'Шрифт woff2',
      actual: 0,
      limit: maxFontKb * KB,
      ok: false,
      note: 'нет в сборке',
    });
  }
  for (const font of fonts) {
    const size = readFileSync(join(dist, font)).length;
    results.push({
      name: `Шрифт ${font.split('/').pop()}`,
      actual: size,
      limit: maxFontKb * KB,
      ok: size <= maxFontKb * KB,
    });
  }

  const external = files
    .filter((file) => /\.(html|css)$/.test(file))
    .filter((file) => EXTERNAL_FONT.test(readFileSync(join(dist, file), 'utf8')));
  results.push({
    name: 'Внешние шрифты',
    actual: external.length,
    limit: 0,
    count: true,
    ok: external.length === 0,
    note: external.slice(0, 3).join(', ') || undefined,
  });

  return { ok: results.every((r) => r.ok), results };
}

function format({ name, actual, limit, ok, count, note }: BudgetResult): string {
  const value = count
    ? String(actual)
    : `${(actual / KB).toFixed(1)} / ${(limit / KB).toFixed(0)} КБ`;
  return `${ok ? '✓' : '✗'} ${name.padEnd(34)} ${value}${note ? `  (${note})` : ''}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  if (!existsSync(dist)) {
    console.error('check-budget: нет dist/ — сначала `npm run build`');
    process.exit(2);
  }
  const { ok, results } = checkBudget(dist, BUDGET);
  for (const result of results) console.log(format(result));
  if (!ok) {
    console.error('check-budget: бюджет превышен');
    process.exit(1);
  }
  console.log('check-budget: OK');
}
