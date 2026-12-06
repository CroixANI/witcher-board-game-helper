// PWA-ассеты и конфигурация (SPEC 12.5, ROADMAP R6.1).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngSize(relPath: string): { width: number; height: number } {
  const buf = readFileSync(new URL(`../../${relPath}`, import.meta.url));
  expect(buf.subarray(0, 8).equals(PNG_SIGNATURE), `${relPath}: PNG signature`).toBe(true);
  // IHDR chunk starts at byte 8 (4 len + 4 'IHDR'), width at 16, height at 20 (big-endian).
  expect(buf.subarray(12, 16).toString('ascii'), `${relPath}: IHDR`).toBe('IHDR');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe('PWA-иконки в public/icons/', () => {
  const expected = [
    ['public/icons/pwa-192x192.png', 192, 192],
    ['public/icons/pwa-512x512.png', 512, 512],
    ['public/icons/pwa-maskable-512x512.png', 512, 512],
    ['public/icons/apple-touch-icon.png', 180, 180],
  ] as const;

  for (const [file, width, height] of expected) {
    it(`${file} — валидный PNG ${width}×${height}`, () => {
      expect(readPngSize(file)).toEqual({ width, height });
    });
  }
});

describe('astro.config.mjs — PWA (SPEC 12.5)', () => {
  const config = readFileSync(new URL('../../astro.config.mjs', import.meta.url), 'utf8');

  it('подключает @vite-pwa/astro после pagefind с autoUpdate и navigateFallback: null', () => {
    const pagefindPos = config.indexOf('pagefind()');
    const pwaPos = config.indexOf('AstroPWAIntegration(');
    expect(pagefindPos).toBeGreaterThan(-1);
    expect(pwaPos).toBeGreaterThan(pagefindPos);
    expect(config).toContain("registerType: 'autoUpdate'");
    expect(config).toContain('navigateFallback: null');
    expect(config).toContain('ignoreURLParametersMatching');
  });

  it('указывает иконки 192/512/maskable и параметры манифеста по SPEC 12.5', () => {
    expect(config).toContain("name: 'Ведьмак: помощник'");
    expect(config).toContain("short_name: 'Ведьмак'");
    expect(config).toContain("lang: 'ru'");
    expect(config).toContain("display: 'standalone'");
    expect(config).toContain("theme_color: '#14201a'");
    expect(config).toContain("background_color: '#0f1512'");
    expect(config).toContain("src: 'icons/pwa-192x192.png'");
    expect(config).toContain("src: 'icons/pwa-512x512.png'");
    expect(config).toContain("src: 'icons/pwa-maskable-512x512.png'");
    expect(config).toContain("purpose: 'maskable'");
  });
});
