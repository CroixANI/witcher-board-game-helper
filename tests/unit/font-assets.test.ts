// Шрифт заголовков: self-hosted subset (SPEC 12.6, ROADMAP R6.3).
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const FONT = 'src/assets/fonts/cormorant-semibold-subset.woff2';

describe('шрифт заголовков', () => {
  it('woff2-файл ≤ 40 КБ и с сигнатурой wOF2', () => {
    const buf = readFileSync(new URL(`../../${FONT}`, import.meta.url));
    expect(buf.subarray(0, 4).toString('ascii')).toBe('wOF2');
    expect(statSync(new URL(`../../${FONT}`, import.meta.url)).size).toBeLessThanOrEqual(40 * 1024);
  });

  it('fonts.css подключает его как Cormorant 600 с font-display: swap, без внешних URL', () => {
    const css = read('src/styles/fonts.css');
    expect(css).toContain("font-family: 'Cormorant'");
    expect(css).toContain('font-weight: 600');
    expect(css).toContain('font-display: swap');
    expect(css).toContain('cormorant-semibold-subset.woff2');
    expect(css).not.toMatch(/https?:\/\//);
  });

  it('токен --font-heading начинается с Cormorant, а global.css импортирует fonts.css', () => {
    expect(read('src/styles/tokens.css')).toMatch(/--font-heading:\s*'Cormorant'/);
    expect(read('src/styles/global.css')).toContain("@import './fonts.css'");
  });

  it('лицензия OFL лежит рядом, NOTICE указывает шрифт', () => {
    expect(read('src/assets/fonts/OFL.txt')).toContain('SIL OPEN FONT LICENSE');
    expect(read('NOTICE.md')).toContain('src/assets/fonts/OFL.txt');
  });

  it('BaseLayout предзагружает шрифт (crossorigin обязателен для font preload)', () => {
    const layout = read('src/layouts/BaseLayout.astro');
    expect(layout).toMatch(/rel="preload"[^>]*as="font"[^>]*type="font\/woff2"[^>]*crossorigin/);
  });
});
