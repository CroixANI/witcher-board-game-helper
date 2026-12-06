// Бюджет производительности (ROADMAP R6.3): JS страницы в gzip и размер шрифта.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BUDGET,
  checkBudget,
  gzipBytes,
  inlineScripts,
  pageScripts,
  type BudgetOptions,
} from '../../scripts/check-budget';

const BASE = '/site/';
let dist: string;

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'budget-'));
});
afterEach(() => {
  rmSync(dist, { recursive: true, force: true });
});

function write(path: string, content: string | Buffer) {
  const file = join(dist, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

/** Несжимаемые данные нужного размера: gzip почти не уменьшает их. */
function noise(bytes: number): Buffer {
  let x = 12345;
  return Buffer.from(
    Array.from({ length: bytes }, () => {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      return x >> 16;
    }),
  );
}

const page = (body: string) => `<!doctype html><html><body>${body}</body></html>`;
const options = (over: Partial<BudgetOptions> = {}): BudgetOptions => ({
  base: BASE,
  pages: [{ route: 'turn/', maxJsKb: 1 }],
  maxFontKb: 1,
  ...over,
});

describe('pageScripts: какие скрипты грузит страница', () => {
  it('берёт script src, остров (component/renderer-url) и modulepreload', () => {
    write(
      'turn/index.html',
      page(
        `<script src="/site/registerSW.js"></script>` +
          `<link rel="modulepreload" href="/site/_astro/pre.js">` +
          `<astro-island component-url="/site/_astro/Island.js" renderer-url="/site/_astro/client.js"></astro-island>`,
      ),
    );
    for (const f of ['registerSW.js', '_astro/pre.js', '_astro/Island.js', '_astro/client.js']) {
      write(f, 'x');
    }
    expect(pageScripts(dist, 'turn/', BASE).sort()).toEqual(
      ['_astro/Island.js', '_astro/client.js', '_astro/pre.js', 'registerSW.js'].sort(),
    );
  });

  it('идёт по статическим и динамическим импортам, без повторов и циклов', () => {
    write('turn/index.html', page(`<script type="module" src="/site/_astro/a.js"></script>`));
    write('_astro/a.js', 'import{x}from"./b.js";const l=()=>import("./c.js");');
    write('_astro/b.js', 'import"./a.js";export const x=1;');
    write('_astro/c.js', 'import"./b.js";');
    expect(pageScripts(dist, 'turn/', BASE).sort()).toEqual([
      '_astro/a.js',
      '_astro/b.js',
      '_astro/c.js',
    ]);
  });

  it('динамический import в обратных кавычках (так пишет сборка), подкаталоги и ../', () => {
    write('turn/index.html', page(`<script type="module" src="/site/_astro/a.js"></script>`));
    write('_astro/a.js', 'await import(`./c.js`);const d=()=>import("./sub/d.js");');
    write('_astro/c.js', 'x');
    write('_astro/sub/d.js', "import'../e.js';");
    write('_astro/e.js', 'x');
    expect(pageScripts(dist, 'turn/', BASE).sort()).toEqual([
      '_astro/a.js',
      '_astro/c.js',
      '_astro/e.js',
      '_astro/sub/d.js',
    ]);
  });

  it('ссылки на чанки из inline-скриптов HTML тоже учитываются', () => {
    write('turn/index.html', page(`<script type="module">import"/site/_astro/inl.js";</script>`));
    write('_astro/inl.js', 'x');
    expect(pageScripts(dist, 'turn/', BASE)).toEqual(['_astro/inl.js']);
  });

  it('файл, на который ссылается HTML или импорт, отсутствует — ошибка, а не тихий пропуск', () => {
    write('turn/index.html', page(`<script src="/site/_astro/a.js"></script>`));
    expect(() => pageScripts(dist, 'turn/', BASE)).toThrow(/_astro\/a\.js/);
    write('_astro/a.js', 'import"./gone.js";');
    expect(() => pageScripts(dist, 'turn/', BASE)).toThrow(/gone\.js/);
  });

  it('ссылки с ./ и ../ в HTML сводятся к одному файлу и не уходят выше dist', () => {
    write(
      'turn/index.html',
      page(`<script src="/site/_astro/a.js"></script><script src="/site/_astro/./a.js"></script>`),
    );
    write('_astro/a.js', 'x');
    expect(pageScripts(dist, 'turn/', BASE)).toEqual(['_astro/a.js']);
    write('turn/index.html', page(`<script src="/site/_astro/../../outside.js"></script>`));
    expect(() => pageScripts(dist, 'turn/', BASE)).toThrow(/outside\.js/);
  });

  it('импорт, уходящий выше dist, не читает чужие файлы', () => {
    write('turn/index.html', page(`<script src="/site/_astro/a.js"></script>`));
    write('_astro/a.js', 'import"../../outside.js";');
    expect(() => pageScripts(dist, 'turn/', BASE)).toThrow(/outside\.js/);
  });

  it('скрипты других страниц не учитываются', () => {
    write('turn/index.html', page(`<script src="/site/_astro/turn.js"></script>`));
    write('board/index.html', page(`<script src="/site/_astro/board.js"></script>`));
    write('_astro/turn.js', 'x');
    write('_astro/board.js', 'x');
    expect(pageScripts(dist, 'turn/', BASE)).toEqual(['_astro/turn.js']);
  });

  it('нет страницы — понятная ошибка', () => {
    expect(() => pageScripts(dist, 'turn/', BASE)).toThrow(/turn\/index\.html/);
  });
});

describe('inlineScripts: скрипты прямо в HTML', () => {
  it('берёт тела <script> без src, пропускает данные (ld+json) и пустые', () => {
    write(
      'turn/index.html',
      page(
        `<script>var a=1;</script><script type="module">var b=2;</script>` +
          `<script type="application/ld+json">{"a":1}</script><script src="/site/x.js"></script>` +
          `<script data-src="y">var c=3;</script><script data-type="z">var d=4;</script>` +
          `<script type='application/ld+json'>{"b":2}</script>`,
      ),
    );
    expect(inlineScripts(dist, 'turn/')).toEqual(['var a=1;', 'var b=2;', 'var c=3;', 'var d=4;']);
  });
});

describe('checkBudget', () => {
  const okFont = () => write('_astro/font.woff2', noise(500));

  it('JS страницы считается в gzip, а не в сыром размере', () => {
    write('turn/index.html', page(`<script src="/site/_astro/a.js"></script>`));
    const text = 'const answer = 42;\n'.repeat(500); // ≈ 9 КБ сырых, десятки байт в gzip
    write('_astro/a.js', text);
    okFont();
    expect(gzipBytes([join(dist, '_astro/a.js')])).toBe(gzipSync(text).length);
    const { ok, results } = checkBudget(dist, options());
    expect(ok).toBe(true);
    expect(results.find((r) => r.name === 'JS /turn/')?.actual).toBeLessThan(200);
  });

  it('JS выше лимита — нарушение с названием маршрута и размерами', () => {
    write('turn/index.html', page(`<script src="/site/_astro/a.js"></script>`));
    write('_astro/a.js', noise(3000));
    okFont();
    const { ok, results } = checkBudget(dist, options());
    expect(ok).toBe(false);
    const js = results.find((r) => r.name === 'JS /turn/')!;
    expect(js.ok).toBe(false);
    expect(js.actual).toBeGreaterThan(1024);
    expect(js.limit).toBe(1024);
  });

  it('скрипты страницы не найдены — нарушение, а не тихий ноль', () => {
    write('turn/index.html', page('<p>без скриптов</p>'));
    okFont();
    const { ok, results } = checkBudget(dist, options());
    expect(ok).toBe(false);
    expect(results.find((r) => r.name === 'JS /turn/')).toMatchObject({
      ok: false,
      note: 'скрипты не найдены',
    });
  });

  it('inline-скрипты входят в бюджет JS страницы', () => {
    const inline = noise(2500).toString('latin1');
    write(
      'turn/index.html',
      page(`<script src="/site/_astro/a.js"></script><script>${inline}</script>`),
    );
    write('_astro/a.js', 'x');
    okFont();
    const js = checkBudget(dist, options()).results.find((r) => r.name === 'JS /turn/')!;
    expect(js.actual).toBeGreaterThan(gzipSync(inline).length);
    expect(js.ok).toBe(false);
  });

  it('граница лимита: ровно лимит проходит, на байт меньше — нарушение', () => {
    write('turn/index.html', page(`<script src="/site/_astro/a.js"></script>`));
    write('_astro/a.js', noise(400));
    okFont();
    const size = gzipBytes([join(dist, '_astro/a.js')]);
    const at = (bytes: number) =>
      checkBudget(dist, options({ pages: [{ route: 'turn/', maxJsKb: bytes / 1024 }] })).ok;
    expect(at(size)).toBe(true);
    expect(at(size - 1)).toBe(false);
  });

  it('шрифт: каждый woff2 в пределах лимита, лишний вес — нарушение', () => {
    write('turn/index.html', page(`<script src="/site/_astro/a.js"></script>`));
    write('_astro/a.js', 'x');
    write('_astro/small.woff2', noise(500));
    write('_astro/big.woff2', noise(2000));
    const { ok, results } = checkBudget(dist, options());
    expect(ok).toBe(false);
    expect(results.filter((r) => r.name.startsWith('Шрифт') && !r.ok).map((r) => r.name)).toEqual([
      'Шрифт big.woff2',
    ]);
  });

  it('шрифта нет в сборке — нарушение (заголовки должны быть self-hosted)', () => {
    write('turn/index.html', page(`<script src="/site/_astro/a.js"></script>`));
    write('_astro/a.js', 'x');
    const { ok, results } = checkBudget(dist, options());
    expect(ok).toBe(false);
    expect(results.some((r) => r.name === 'Шрифт woff2' && !r.ok)).toBe(true);
  });

  it.each([
    ['protocol-relative', '<link rel="stylesheet" href="//fonts.googleapis.com/css2?family=X">'],
    ['bunny', '<link rel="stylesheet" href="https://fonts.bunny.net/css?family=x">'],
    [
      'файл шрифта на чужом хосте',
      '<style>@font-face{src:url(https://cdn.example.com/a.woff2)}</style>',
    ],
  ])('внешний шрифт: %s', (_, html) => {
    write('turn/index.html', page(`<script src="/site/_astro/a.js"></script>${html}`));
    write('_astro/a.js', 'x');
    okFont();
    const { ok, results } = checkBudget(dist, options());
    expect(ok).toBe(false);
    expect(results.some((r) => r.name === 'Внешние шрифты' && !r.ok)).toBe(true);
  });

  it('внешний шрифт (Google Fonts и т. п.) в HTML или CSS — нарушение', () => {
    write(
      'turn/index.html',
      page(`<script src="/site/_astro/a.js"></script>`) +
        `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant">`,
    );
    write('_astro/a.js', 'x');
    okFont();
    const { ok, results } = checkBudget(dist, options());
    expect(ok).toBe(false);
    expect(results.some((r) => r.name === 'Внешние шрифты' && !r.ok)).toBe(true);
  });

  it('лимиты проекта: /turn/ ≤ 40 КБ JS, шрифт ≤ 40 КБ', () => {
    expect(BUDGET.maxFontKb).toBe(40);
    expect(BUDGET.pages).toContainEqual({ route: 'turn/', maxJsKb: 40 });
  });
});
