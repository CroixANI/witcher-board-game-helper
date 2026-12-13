// PWA и работа offline после первого визита (SPEC 12.5, ROADMAP R6.1).
import { expect, test, type Page } from '@playwright/test';
import { UI_DICTIONARIES } from '../../src/lib/ui-locale';

const BASE = '/witcher-board-game-helper/';

const hydrated = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0);

async function waitForServiceWorkerControl(page: Page) {
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!reg.active) throw new Error('Service Worker не активировался');
    if (navigator.serviceWorker.controller) return;
    await new Promise<void>((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
    });
  });
}

// Метатег apple-mobile-web-app-title локализуется вместе с оболочкой: язык интерфейса
// зафиксирован (браузер ru-RU), иначе при en-US по умолчанию он переводится в «Witcher».
test.describe('метатеги iOS (браузер ru-RU)', () => {
  test.use({ locale: 'ru-RU' });

  test('manifest валиден, все иконки отдаются 200 и метатеги iOS на месте', async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'Pixel 7', 'проверяется один раз');
    await page.goto('./');

    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(manifestHref).toBe(`${BASE}manifest.webmanifest`);

    const manifestRes = await request.get(new URL(manifestHref!, baseURL!).href);
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      name: string;
      short_name: string;
      lang: string;
      start_url: string;
      scope: string;
      display: string;
      theme_color: string;
      background_color: string;
      icons: { src: string; sizes: string; type: string; purpose?: string }[];
    };

    expect(manifest).toMatchObject({
      name: 'Ведьмак: помощник',
      short_name: 'Ведьмак',
      lang: 'ru',
      start_url: BASE,
      scope: BASE,
      display: 'standalone',
      theme_color: '#14201a',
      background_color: '#0f1512',
    });
    expect(manifest.icons.map((i) => `${i.sizes}:${i.purpose ?? ''}`)).toEqual(
      expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']),
    );

    for (const icon of manifest.icons) {
      const iconUrl = new URL(icon.src, new URL(manifestHref!, baseURL!)).href;
      const res = await request.get(iconUrl);
      expect(res.status(), icon.src).toBe(200);
      expect(res.headers()['content-type']).toContain('image/png');
    }

    // iOS «На экран Домой»
    const appleIconHref = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    expect(appleIconHref).toBe(`${BASE}icons/apple-touch-icon.png`);
    const appleIconRes = await request.get(new URL(appleIconHref!, baseURL!).href);
    expect(appleIconRes.status()).toBe(200);
    expect(appleIconRes.headers()['content-type']).toContain('image/png');

    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute(
      'content',
      'yes',
    );
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute(
      'content',
      'Ведьмак',
    );
  });
});

// Индикатор offline и заголовок главной — строки локализуемой оболочки: язык интерфейса
// зафиксирован (браузер ru-RU), ожидаемые строки — из русского словаря. Внутренние разделы
// всегда русские, их литералы не зависят от языка интерфейса.
test.describe('язык интерфейса ru (браузер ru-RU)', () => {
  test.use({ locale: 'ru-RU' });
  const ru = UI_DICTIONARIES.ru.strings;

  test('после первого визита в offline открываются маршруты, wizard, /board/, ZoneSheet и поиск FAQ', async ({
    page,
    context,
  }) => {
    // Первый визит онлайн — прогрев Service Worker и precache.
    await page.goto('./');
    await waitForServiceWorkerControl(page);
    await expect(page.locator('html')).toHaveAttribute('data-ui-locale', 'ru');

    const indicator = page.locator('[data-offline-status]');
    await expect(indicator).toBeVisible();
    await expect(indicator).toHaveText(ru['offline.ready']);

    // Переходим в режим Offline: ни один из маршрутов ниже ещё не посещался.
    await context.setOffline(true);
    try {
      // 1. Wizard подготовки
      await page.goto('setup/');
      await hydrated(page);
      await expect(page.locator('[data-offline-status]')).toContainText(ru['offline.ready']);
      await page.getByRole('button', { name: '2 игрока' }).click();
      await expect(page.getByRole('heading', { level: 2 })).toContainText('Игровое поле');

      // 2. Wizard хода (число игроков подхватилось из подготовки)
      await page.goto('turn/');
      await hydrated(page);
      await page.getByRole('button', { name: /Волк/ }).click();
      await expect(page.getByRole('heading', { level: 2 })).toContainText('Ваш ход');

      // 3. Остальные статические разделы, включая /board/ и /turn/not-my-turn/
      for (const [path, heading] of [
        ['turn/not-my-turn/', 'Не мой ход'],
        ['board/', 'Поле'],
        ['reference/', 'Справочник'],
        ['rules/', 'Правила'],
        ['about/', 'О проекте'],
      ] as const) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }), path).toContainText(heading);
      }

      // 4. ZoneSheet работает offline
      await page.goto('rules/card-cost/');
      await hydrated(page);
      await page.locator('a.zone-link[data-zone="z-action-row-minus1"]').click();
      const sheet = page.getByRole('dialog', { name: 'Дальняя ячейка ряда (−1)' });
      await expect(sheet).toBeVisible();
      await expect(sheet.locator('[data-highlight="z-action-row-minus1"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();

      // 5. Поиск FAQ (Pagefind) и фильтр по query-параметру работают offline
      await page.goto('faq/?phase=battle');
      await hydrated(page);
      await expect(
        page
          .getByRole('group', { name: 'Фаза' })
          .getByRole('button', { name: 'Битва', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');

      await page.getByRole('button', { name: 'Все' }).first().click();
      await page.getByLabel('Поиск по FAQ и полю').fill('медитация');
      const faqLink = page
        .locator('.faq-search__results')
        .getByRole('link', { name: 'Можно ли выиграть, получив последний трофей медитацией?' });
      await expect(faqLink).toBeVisible();
      await faqLink.click();
      await expect(page).toHaveURL(/\/faq\/meditation-last-trophy\/$/);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('медитацией');

      // 6. Главная (start_url) также открывается offline
      await page.goto('./');
      await expect(page.getByRole('heading', { level: 1 })).toContainText(ru['home.heading']);
    } finally {
      await context.setOffline(false);
    }
  });
});
