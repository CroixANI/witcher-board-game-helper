/**
 * Бюджет производительности собранного сайта (ROADMAP R6.3, SPEC 12.6).
 * Запуск: `npm run build && npm run check:budget` (в CI — после сборки).
 *
 * - JS страницы в gzip: все скрипты, на которые ссылается HTML, плюс их статические и динамические
 *   импорты. Динамические считаются тоже: это верхняя оценка того, что страница может загрузить.
 * - Шрифт заголовков: каждый `woff2` в сборке ≤ лимита, хотя бы один есть, внешних шрифтов нет.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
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

const HTML_SCRIPT_URL =
  /(?:src|href|component-url|renderer-url|before-hydration-url)="([^"]+\.js)"/g;
const MODULE_IMPORT = /["']\.\/([\w.-]+\.js)["']/g;

/** Скрипты страницы: пути относительно `dist/`, без повторов. */
export function pageScripts(dist: string, route: string, base: string): string[] {
  const htmlPath = join(dist, route, 'index.html');
  if (!existsSync(htmlPath)) throw new Error(`Нет страницы ${route}index.html в ${dist}`);
  const html = readFileSync(htmlPath, 'utf8');

  const found = new Set<string>();
  const visit = (file: string) => {
    if (found.has(file) || !existsSync(join(dist, file))) return;
    found.add(file);
    const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : '';
    const code = readFileSync(join(dist, file), 'utf8');
    for (const [, name] of code.matchAll(MODULE_IMPORT)) visit(dir + name);
  };
  for (const [, url] of html.matchAll(HTML_SCRIPT_URL)) {
    if (url!.startsWith(base)) visit(url!.slice(base.length));
  }
  return [...found];
}

export function gzipBytes(files: readonly string[]): number {
  return files.reduce((sum, file) => sum + gzipSync(readFileSync(file), { level: 9 }).length, 0);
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
    const actual = gzipBytes(scripts.map((file) => join(dist, file)));
    results.push({
      name: `JS /${route}`,
      actual,
      limit: maxJsKb * KB,
      // Страницы с островами без скриптов не бывает: ноль значит, что разбор HTML перестал работать.
      ok: scripts.length > 0 && actual <= maxJsKb * KB,
      note: scripts.length > 0 ? `${scripts.length} файлов, gzip` : 'скрипты не найдены',
    });
  }

  const files = walk(dist);
  const fonts = files.filter((file) => file.endsWith('.woff2'));
  if (fonts.length === 0) {
    results.push({ name: 'Шрифт woff2', actual: 0, limit: 1, ok: false, note: 'нет в сборке' });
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
    .filter((file) =>
      /https?:\/\/(?:fonts\.(?:googleapis|gstatic)\.com|use\.typekit\.net|use\.fontawesome\.com)/.test(
        readFileSync(join(dist, file), 'utf8'),
      ),
    );
  results.push({
    name: 'Внешние шрифты',
    actual: external.length,
    limit: 0,
    ok: external.length === 0,
    note: external.slice(0, 3).join(', ') || undefined,
  });

  return { ok: results.every((r) => r.ok), results };
}

function format({ name, actual, limit, ok, note }: BudgetResult): string {
  const size = name.startsWith('JS') || name.startsWith('Шрифт ');
  const value = size
    ? `${(actual / KB).toFixed(1)} / ${(limit / KB).toFixed(0)} КБ`
    : String(actual);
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
