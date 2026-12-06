// Шрифт заголовков: self-hosted subset (SPEC 12.6, ROADMAP R6.3).
import { readFileSync, statSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const FONT = 'src/assets/fonts/cormorant-semibold-subset.woff2';

/** Читает UIntBase128 из WOFF2: [значение, новая позиция]. */
function base128(buf: Buffer, pos: number): [number, number] {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = buf[pos++]!;
    value = value * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) return [value, pos];
  }
  throw new Error('UIntBase128 длиннее 5 байт');
}

/**
 * Кодовые точки, для которых в woff2 есть глиф (таблица cmap, формат 4). WOFF2 не сжимает cmap
 * преобразованием, поэтому достаточно разобрать каталог таблиц и распаковать brotli-поток.
 */
function woff2Codepoints(buf: Buffer): Set<number> {
  const numTables = buf.readUInt16BE(12);
  const compressedSize = buf.readUInt32BE(20);
  let pos = 48;
  const tables: { cmap: boolean; length: number }[] = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf[pos++]!;
    const tag = flags & 0x3f;
    const version = flags >> 6;
    if (tag === 63) pos += 4; // произвольный тег
    const [origLength, afterOrig] = base128(buf, pos);
    pos = afterOrig;
    // glyf (10) и loca (11) преобразованы при version 0; остальные — при version не 0.
    const transformed = tag === 10 || tag === 11 ? version !== 3 : version !== 0;
    let length = origLength;
    if (transformed) [length, pos] = base128(buf, pos);
    tables.push({ cmap: tag === 0, length });
  }
  const data = brotliDecompressSync(buf.subarray(pos, pos + compressedSize));
  let offset = 0;
  let cmapAt = -1;
  for (const table of tables) {
    if (table.cmap) cmapAt = offset;
    offset += table.length;
  }
  if (cmapAt < 0) throw new Error('В woff2 нет таблицы cmap');

  const cmap = data.subarray(cmapAt);
  const records = cmap.readUInt16BE(2);
  for (let r = 0; r < records; r++) {
    const subtable = cmap.readUInt32BE(4 + r * 8 + 4);
    if (cmap.readUInt16BE(subtable) !== 4) continue;
    const segCount = cmap.readUInt16BE(subtable + 6) / 2;
    const end = subtable + 14;
    const start = end + segCount * 2 + 2;
    const delta = start + segCount * 2;
    const range = delta + segCount * 2;
    const found = new Set<number>();
    for (let seg = 0; seg < segCount; seg++) {
      for (
        let cp = cmap.readUInt16BE(start + seg * 2);
        cp <= cmap.readUInt16BE(end + seg * 2);
        cp++
      ) {
        if (cp === 0xffff) continue;
        const rangeOffset = cmap.readUInt16BE(range + seg * 2);
        let glyph = cp + cmap.readUInt16BE(delta + seg * 2);
        if (rangeOffset !== 0) {
          glyph = cmap.readUInt16BE(
            range + seg * 2 + rangeOffset + (cp - cmap.readUInt16BE(start + seg * 2)) * 2,
          );
          if (glyph !== 0) glyph += cmap.readUInt16BE(delta + seg * 2);
        }
        if ((glyph & 0xffff) !== 0) found.add(cp);
      }
    }
    return found;
  }
  throw new Error('В cmap нет подтаблицы формата 4');
}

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

  it('в subset есть кириллица, латиница, цифры и типографика (проверка cmap, а не CSS)', () => {
    const glyphs = woff2Codepoints(readFileSync(new URL(`../../${FONT}`, import.meta.url)));
    const missing = [...'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюяЁё']
      .concat([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?()'])
      .concat([...'«»—–…№→←'])
      .filter((ch) => !glyphs.has(ch.codePointAt(0)!));
    expect(missing.join('')).toBe('');
    // Не всё подряд: ①–⑧ из заголовков шагов берутся из запасного шрифта (README шрифта).
    expect(glyphs.has('①'.codePointAt(0)!)).toBe(false);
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
