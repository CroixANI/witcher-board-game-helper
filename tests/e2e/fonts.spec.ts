// Шрифт заголовков: self-hosted woff2 действительно загружается и применяется (R6.3).
import { expect, test } from '@playwright/test';

test('Cormorant загружается с того же origin и применяется к заголовкам', async ({ page }) => {
  const fonts: string[] = [];
  page.on('response', (res) => {
    if (res.url().endsWith('.woff2')) fonts.push(res.url());
  });
  await page.goto('');
  await page.evaluate(() => document.fonts.ready);

  // WebKit может запросить файл дважды (preload и @font-face), но это один и тот же файл.
  expect(new Set(fonts).size).toBe(1);
  expect(new URL(fonts[0]!).origin).toBe(new URL(page.url()).origin);
  expect(
    await page.evaluate(() => [...document.fonts].map((f) => `${f.family}:${f.status}`)),
  ).toEqual(['Cormorant:loaded']);
  expect(
    await page
      .locator('h1')
      .first()
      .evaluate((el) => getComputedStyle(el).fontFamily),
  ).toMatch(/^Cormorant,/);
  // Кириллица и латиница из subset'а есть: отдельная загрузка запасного шрифта не нужна.
  expect(await page.evaluate(() => document.fonts.check('600 1em Cormorant', 'Ведьмак FAQ'))).toBe(
    true,
  );
});
