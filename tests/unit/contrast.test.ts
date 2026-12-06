// Контраст пар цветов из токенов (SPEC 12.6, ROADMAP R6.2): AA для текста (4.5:1) и для элементов
// интерфейса (3:1). axe не может оценить текст в SVG и иконки-глифы (результат «incomplete»),
// поэтому пары проверяются по самим токенам в обеих темах.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');

type Tokens = Record<string, string>;

function parseBlock(block: string): Tokens {
  const tokens: Tokens = {};
  for (const [, name, value] of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[name!] = value!;
  }
  return tokens;
}

/** Тёмная — `:root`, светлая — тот же набор, переопределённый в `prefers-color-scheme: light`. */
function loadThemes(): { dark: Tokens; light: Tokens } {
  const lightStart = css.indexOf('@media (prefers-color-scheme: light)');
  expect(lightStart, 'в tokens.css нет светлой темы').toBeGreaterThan(0);
  const dark = parseBlock(css.slice(0, lightStart));
  return { dark, light: { ...dark, ...parseBlock(css.slice(lightStart)) } };
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ['bg', 'surface', 'surface-raised'] as const;

/** [передний план, фон, минимум]: используются в CSS сайта. */
const PAIRS: ReadonlyArray<[fg: string, bg: string, min: number]> = [
  ...SURFACES.map((s): [string, string, number] => ['color-text', `color-${s}`, 4.5]),
  ...SURFACES.map((s): [string, string, number] => ['color-text-muted', `color-${s}`, 4.5]),
  ...SURFACES.map((s): [string, string, number] => ['color-accent-light', `color-${s}`, 4.5]),
  ['color-on-accent', 'color-accent', 4.5],
  ['color-on-accent', 'color-important', 4.5],
  // Контур фокуса и подсветка зон: не текст, достаточно 3:1 (WCAG 1.4.11).
  ...SURFACES.map((s): [string, string, number] => ['color-focus', `color-${s}`, 3]),
];

describe('контраст токенов', () => {
  const themes = loadThemes();

  it('в обеих темах заданы все токены, на которых строятся пары', () => {
    for (const [name, tokens] of Object.entries(themes)) {
      for (const [fg, bg] of PAIRS) {
        expect(tokens[fg], `${name}: ${fg}`).toBeDefined();
        expect(tokens[bg], `${name}: ${bg}`).toBeDefined();
      }
    }
  });

  for (const [name, tokens] of Object.entries(themes)) {
    describe(`тема: ${name}`, () => {
      it.each(PAIRS)('%s на %s ≥ %s:1', (fg, bg, min) => {
        const ratio = contrast(tokens[fg]!, tokens[bg]!);
        expect(ratio, `${fg} ${tokens[fg]} на ${bg} ${tokens[bg]}`).toBeGreaterThanOrEqual(min);
      });
    });
  }

  it('функция контраста даёт эталонные значения', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
    expect(contrast('#ffffff', '#ffffff')).toBe(1);
  });
});
