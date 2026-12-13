// Страница 404: неизвестный путь внутри base path в preview отдаёт локализованную страницу
// «не найдено» со статусом 404, без редиректа, и ведёт обратно на главную под base path.
// Service Worker заблокирован: ответ навигации должен прийти от preview, а не из кеша.
import { expect, test, type Page } from '@playwright/test';
import { UI_DICTIONARIES, type UiLocale } from '../../src/lib/ui-locale';

/** Несуществующий вложенный путь с завершающим слешем — относительно base path. */
const MISSING = 'no-such-section/deeper/';

const TEXTS: Readonly<Record<UiLocale, { heading: string; message: string; home: string }>> = {
  ru: {
    heading: 'Страница не найдена',
    message: 'Такой страницы нет.',
    home: 'На главную',
  },
  en: {
    heading: 'Page not found',
    message: 'This page does not exist.',
    home: 'Back to home',
  },
  pl: {
    heading: 'Nie znaleziono strony',
    message: 'Ta strona nie istnieje.',
    home: 'Wróć na stronę główną',
  },
};

/** Переход на несуществующий путь: 404 без редиректа, URL в адресной строке не меняется. */
async function openMissing(page: Page, baseURL: string | undefined) {
  const expectedUrl = new URL(MISSING, baseURL).href;
  const response = await page.goto(MISSING);
  expect(response, 'нет ответа навигации').not.toBeNull();
  expect(response!.status()).toBe(404);
  expect(response!.request().redirectedFrom()).toBeNull();
  expect(response!.url()).toBe(expectedUrl);
  expect(page.url()).toBe(expectedUrl);
}

/** Видимые заголовок, сообщение и ссылка на главную на языке `locale`; вкладка — «404 · сайт». */
async function expectNotFound(page: Page, locale: UiLocale) {
  const { heading, message, home } = TEXTS[locale];
  const site = UI_DICTIONARIES[locale].strings['site.name'];
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await expect(page.locator('main').getByText(message, { exact: true })).toBeVisible();
  await expect(page.locator('main').getByRole('link', { name: home, exact: true })).toBeVisible();
  const title = await page.title();
  expect(title).toContain('404');
  expect(title).toContain(site);
}

test.use({ serviceWorkers: 'block' });

for (const [browserLocale, expected] of [
  ['ru-RU', 'ru'],
  ['en-US', 'en'],
  ['pl-PL', 'pl'],
] as const) {
  test.describe(`404, локаль браузера ${browserLocale}`, () => {
    test.use({ locale: browserLocale });

    test(`неизвестный путь — 404 на языке ${expected}`, async ({ page, baseURL }) => {
      await openMissing(page, baseURL);
      await expect(page.locator('html')).toHaveAttribute('data-ui-locale', expected);
      await expect(page.locator('html')).toHaveAttribute('data-ui-ready', '');
      await expectNotFound(page, expected);
    });
  });
}

test.describe('404 без JavaScript', () => {
  test.use({ locale: 'pl-PL', javaScriptEnabled: false });

  test('остаётся русский текст даже при нерусской локали', async ({ page, baseURL }) => {
    await openMissing(page, baseURL);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expectNotFound(page, 'ru');
    // Польских строк на странице нет.
    await expect(page.getByText(TEXTS.pl.heading)).toHaveCount(0);
  });
});

test.describe('404: ссылка на главную', () => {
  test.use({ locale: 'en-US' });

  test('ведёт на главную под base path', async ({ page, baseURL }) => {
    await openMissing(page, baseURL);
    const link = page.locator('main').getByRole('link', { name: TEXTS.en.home, exact: true });
    await expect(link).toBeVisible();

    const href = await link.getAttribute('href');
    expect(href).not.toBeNull();
    const home = new URL('', baseURL).href;
    expect(new URL(href!, page.url()).href).toBe(home);

    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().isNavigationRequest() && r.url() === home),
      link.click(),
    ]);
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(home);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      UI_DICTIONARIES.en.strings['home.heading'],
    );
  });
});
