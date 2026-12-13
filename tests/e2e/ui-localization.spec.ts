// Локализация интерфейса: язык UI определяется автоматически по локали браузера.
// Ожидаемые строки берутся из словарей (src/lib/ui-strings), а не из литералов: тесты проверяют,
// что применён словарь выбранного языка, и продолжат работать после перевода.
import { expect, test, type Page } from '@playwright/test';
import {
  UI_DICTIONARIES,
  UI_LOCALE_MOUNT_SCRIPT,
  UI_LOCALE_STORAGE_KEY,
  UI_LOCALES,
  type UiLocale,
} from '../../src/lib/ui-locale';

/** Русские разделы, куда ведут ссылки главной, навбара и футера, включая вложенные страницы. */
const RU_SECTIONS = [
  'setup/',
  'turn/',
  'turn/not-my-turn/',
  'reference/',
  'rules/',
  'rules/card-cost/',
  'faq/',
  'faq/meditation-last-trophy/',
  'board/',
  'about/',
];

const hydrated = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0);

/** Язык применён: атрибут `<html>`, значение селекта, защитный CSS снят. */
async function expectUiLocale(page: Page, locale: UiLocale) {
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-ui-locale', locale);
  await expect(html).toHaveAttribute('data-ui-ready', '');
  await expect(html).not.toHaveAttribute('data-ui-pending');
  await expect(page.getByTestId('ui-locale')).toHaveValue(locale);
  await expect(page.getByTestId('ui-locale')).toBeVisible();
}

/** Каждая локализуемая строка страницы — из словаря `locale`, видима и с языком текста словаря. */
async function expectDictionaryApplied(page: Page, locale: UiLocale) {
  const { strings, textLang } = UI_DICTIONARIES[locale];
  const dict = new Map<string, string>(Object.entries(strings));
  const rendered = await page.evaluate(() => ({
    texts: [...document.querySelectorAll<HTMLElement>('[data-i18n]')].map((el) => ({
      key: el.dataset['i18n'] ?? '',
      text: el.textContent,
      lang: el.closest('[lang]')?.getAttribute('lang'),
      hidden: getComputedStyle(el).visibility === 'hidden',
    })),
    attrs: [...document.querySelectorAll<HTMLElement>('[data-i18n-attr]')].flatMap((el) =>
      (el.dataset['i18nAttr'] ?? '').split(/\s+/).map((pair) => {
        const [attr = '', key = ''] = pair.split(':');
        return { key, value: el.getAttribute(attr) };
      }),
    ),
    title: document.title,
  }));

  expect(rendered.texts.length).toBeGreaterThan(5);
  for (const { key, text, lang, hidden } of rendered.texts) {
    expect(text, key).toBe(dict.get(key));
    expect(lang, key).toBe(textLang);
    expect(hidden, key).toBe(false);
  }
  for (const { key, value } of rendered.attrs) expect(value, key).toBe(dict.get(key));
  expect(rendered.title).toContain(strings['site.name']);
}

/** Пометки «раздел на русском»: ссылки и заметка на странице. */
async function expectRuMarks(page: Page, visible: boolean) {
  const marks = page.locator('[data-ru-mark]');
  expect(await marks.count()).toBeGreaterThan(0);
  for (const mark of await marks.all()) {
    if (visible) await expect(mark).toBeVisible();
    else await expect(mark).toBeHidden();
  }
}

/** Ссылки главной, навбара и футера на разделы (без «К содержимому» и логотипа). */
const sectionLinks = (page: Page) => page.locator('.tabbar a, main a, .site-footer a');

/**
 * Покадровое наблюдение (дополнительная проверка; детерминированная — контрольная точка перед
 * mount ниже). На каждом кадре (requestAnimationFrame идёт перед отрисовкой) до готовности
 * фиксируется, видна ли хоть одна локализуемая строка и какой язык стоит на `<html>`.
 *
 * Пустой список кадров сам по себе ничего не доказывает (сэмплер мог не запуститься), поэтому
 * отдельно запоминается состояние первого увиденного кадра: `ready` — словарь применён ещё до
 * первой отрисовки, и кадров «до готовности» быть не должно; `pending` — кадры обязаны быть.
 */
type Frame = { locale: string | null; visible: number };
type FrameLog = { first: 'pending' | 'ready' | null; frames: Frame[] };

async function recordFramesBeforeReady(page: Page) {
  await page.addInitScript(() => {
    const log: FrameLog = { first: null, frames: [] };
    (window as unknown as { __uiFrames: FrameLog }).__uiFrames = log;
    const sample = () => {
      // Init-скрипт выполняется раньше, чем парсер дойдёт до <body>: до него рисовать нечего.
      const root = document.documentElement as HTMLElement | null;
      if (!root || !document.body) {
        requestAnimationFrame(sample);
        return;
      }
      const ready = root.hasAttribute('data-ui-ready');
      log.first ??= ready ? 'ready' : 'pending';
      if (ready) return;
      log.frames.push({
        locale: root.getAttribute('data-ui-locale'),
        visible: [...document.querySelectorAll('[data-i18n]')].filter(
          (el) => getComputedStyle(el).visibility !== 'hidden',
        ).length,
      });
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}

/** Сэмплер точно отработал хотя бы один кадр; каждый кадр до готовности проходит `check`. */
async function expectFramesBeforeReady(page: Page, check: (frame: Frame) => void) {
  const read = () =>
    page.evaluate(() => (window as unknown as { __uiFrames: FrameLog }).__uiFrames);
  await expect
    .poll(async () => (await read()).first, { message: 'сэмплер кадров не запустился' })
    .not.toBeNull();
  const { first, frames } = await read();
  if (first === 'ready') expect(frames).toEqual([]);
  else expect(frames.length).toBeGreaterThan(0);
  for (const frame of frames) check(frame);
}

/**
 * Контрольная точка: inline-скрипт, который вставляется в HTML из `dist/` прямо перед
 * parser-inline скриптом mount и снимает состояние страницы в этот момент. Функция уходит
 * в страницу через `toString()` — только глобальные объекты браузера.
 */
type Checkpoint = {
  locale: string | null;
  pending: boolean;
  ready: boolean;
  selectHidden: boolean;
  texts: { key: string; text: string; hidden: boolean }[];
};

function captureCheckpoint() {
  const root = document.documentElement;
  const hidden = (el: Element) => getComputedStyle(el).visibility === 'hidden';
  const select = document.querySelector('[data-ui-locale-select]');
  const checkpoint: Checkpoint = {
    locale: root.getAttribute('data-ui-locale'),
    pending: root.hasAttribute('data-ui-pending'),
    ready: root.hasAttribute('data-ui-ready'),
    selectHidden: !!select && hidden(select),
    texts: [...document.querySelectorAll<HTMLElement>('[data-i18n]')].map((el) => ({
      key: el.dataset['i18n'] ?? '',
      text: el.textContent ?? '',
      hidden: hidden(el),
    })),
  };
  (window as unknown as { __uiCheckpoint: Checkpoint }).__uiCheckpoint = checkpoint;
}

/** Ответ навигации — HTML из `dist/` + контрольная точка перед mount. Production не меняется. */
async function injectCheckpointBeforeMount(page: Page) {
  const injected: string[] = [];
  await page.route('**/*', async (route) => {
    if (!route.request().isNavigationRequest()) return route.fallback();
    const response = await route.fetch();
    const html = await response.text();
    const at = html.indexOf(UI_LOCALE_MOUNT_SCRIPT);
    const start = html.lastIndexOf('<script', at);
    // Ровно один mount-скрипт, и он — всё тело своего тега; иначе ответ не трогаем,
    // и тест упадёт на проверке `injected`.
    const single = at >= 0 && !html.includes(UI_LOCALE_MOUNT_SCRIPT, at + 1);
    const wholeTag =
      start >= 0 &&
      /^<script[^>]*>$/.test(html.slice(start, at)) &&
      html.startsWith('</script>', at + UI_LOCALE_MOUNT_SCRIPT.length);
    if (!single || !wholeTag) {
      return route.fulfill({ response });
    }
    const headers = { ...response.headers() };
    delete headers['content-length'];
    delete headers['content-encoding'];
    injected.push(route.request().url());
    await route.fulfill({
      response,
      headers,
      body: `${html.slice(0, start)}<script>(${captureCheckpoint.toString()})()</script>${html.slice(start)}`,
    });
  });
  return injected;
}

for (const [browserLocale, expected] of [
  ['ru-RU', 'ru'],
  ['en-US', 'en'],
  ['pl-PL', 'pl'],
  ['fr-FR', 'en'],
] as const) {
  test.describe(`локаль браузера ${browserLocale}`, () => {
    test.use({ locale: browserLocale });

    test(`главная и оболочка — на языке ${expected}`, async ({ page }) => {
      await recordFramesBeforeReady(page);
      await page.goto('');

      // Браузер действительно сообщает выбранную локаль (хотя бы основной язык).
      const language = await page.evaluate(() => navigator.language);
      expect(language.split('-')[0]).toBe(browserLocale.split('-')[0]);

      await expectUiLocale(page, expected);
      await expectDictionaryApplied(page, expected);
      // Главная целиком из словаря: язык текста документа — из словаря.
      const { textLang, strings } = UI_DICTIONARIES[expected];
      await expect(page.locator('html')).toHaveAttribute('lang', textLang);

      await expectFramesBeforeReady(page, (frame) => {
        expect(frame.locale).toBe(expected);
        if (expected !== 'ru') expect(frame.visible).toBe(0);
      });

      // Селект: доступное имя из словаря, ровно RU/EN/PL.
      const select = page.getByRole('combobox', { name: strings['shell.localeLabel'] });
      await expect(select).toHaveValue(expected);
      const options = await select
        .locator('option')
        .evaluateAll((els) => els.map((el) => el.getAttribute('value')));
      expect(options).toEqual([...UI_LOCALES]);

      // Все ссылки главной, навбара и футера на разделы — русские и с пометкой.
      const links = sectionLinks(page);
      const hrefs = await links.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
      for (const section of RU_SECTIONS.filter((s) => !/^(rules|faq)\/./.test(s))) {
        expect(
          hrefs.some((href) => href?.endsWith(`/${section}`)),
          section,
        ).toBe(true);
      }
      for (const link of await links.all()) {
        await expect(link).toHaveAttribute('hreflang', 'ru');
        await expect(link.locator('[data-ru-mark]')).toHaveCount(1);
      }
      await expectRuMarks(page, expected !== 'ru');
      // Сама главная не русский раздел — заметки нет.
      await expect(page.locator('main [role="note"][data-ru-mark]')).toHaveCount(0);
    });

    test(`прямые ссылки на разделы: язык ${expected}, страницы остаются русскими`, async ({
      page,
    }) => {
      for (const section of RU_SECTIONS) {
        await page.goto(section);
        await expectUiLocale(page, expected);
        await expectDictionaryApplied(page, expected);
        await expect(page.locator('html'), section).toHaveAttribute('lang', 'ru');
        const note = page.locator('main [role="note"][data-ru-mark]');
        await expect(note, section).toHaveCount(1);
        if (expected === 'ru') await expect(note, section).toBeHidden();
        else await expect(note, section).toBeVisible();
        await expectRuMarks(page, expected !== 'ru');
      }
    });
  });
}

test.describe('браузер с локалью pl-PL', () => {
  test.use({ locale: 'pl-PL' });

  test('недоступный localStorage не ломает выбор языка', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Доступ запрещён', 'SecurityError');
        },
      });
    });
    await page.goto('');
    await expectUiLocale(page, 'pl');
    await expectDictionaryApplied(page, 'pl');
    await page.getByTestId('ui-locale').selectOption('en');
    await expectUiLocale(page, 'en');
    await expectDictionaryApplied(page, 'en');
  });

  test.describe('узкий экран 320 px', () => {
    test.use({ viewport: { width: 320, height: 640 } });

    test('таббар с бейджами не переполняется, бейдж не наезжает на подпись', async ({ page }) => {
      await page.goto('');
      await expectUiLocale(page, 'pl');
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth).toBeLessThanOrEqual(320);
      const tabs = page.locator('.tabbar a');
      await expect(tabs).toHaveCount(4);
      for (const tab of await tabs.all()) {
        const box = (await tab.boundingBox())!;
        const badge = (await tab.locator('[data-ru-mark]').boundingBox())!;
        const label = (await tab.locator(':scope > [data-i18n]').boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(320);
        expect(badge.x).toBeGreaterThanOrEqual(box.x);
        expect(badge.x + badge.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
        expect(badge.y).toBeGreaterThanOrEqual(box.y);
        // Бейдж целиком выше подписи (место под него зарезервировано).
        expect(badge.y + badge.height).toBeLessThanOrEqual(label.y + 0.5);
      }
    });
  });
});

// Детерминированная проверка «до первой отрисовки»: контрольная точка выполняется парсером прямо
// перед inline-скриптом mount, т. е. в последний момент, когда страница может быть отрисована
// без словаря. Service Worker заблокирован, чтобы навигация гарантированно шла через page.route.
for (const [browserLocale, expected] of [
  ['en-US', 'en'],
  ['pl-PL', 'pl'],
] as const) {
  test.describe(`контрольная точка перед mount (браузер ${browserLocale})`, () => {
    test.use({ locale: browserLocale, serviceWorkers: 'block' });

    test(`до mount язык ${expected} выбран, строки скрыты; после — видны`, async ({ page }) => {
      const injected = await injectCheckpointBeforeMount(page);
      await page.goto('');
      expect(injected).toHaveLength(1);

      const before = await page.evaluate(
        () => (window as unknown as { __uiCheckpoint?: Checkpoint }).__uiCheckpoint,
      );
      expect(before, 'контрольная точка не выполнилась').toBeDefined();
      expect(before!.locale).toBe(expected);
      expect(before!.pending).toBe(true);
      expect(before!.ready).toBe(false);
      expect(before!.selectHidden).toBe(true);
      // Вся локализуемая оболочка и главная уже в разметке, но спрятана; текст ещё SSR-шный.
      const ssr = new Map<string, string>(Object.entries(UI_DICTIONARIES.ru.strings));
      expect(before!.texts.length).toBeGreaterThan(5);
      for (const { key, text, hidden } of before!.texts) {
        expect(hidden, key).toBe(true);
        expect(text.trim(), key).toBe(ssr.get(key));
      }

      await expectUiLocale(page, expected);
      await expectDictionaryApplied(page, expected);
    });
  });
}

test.describe('приоритет и сохранение выбора (браузер en-US)', () => {
  test.use({ locale: 'en-US' });

  test('сохранённый выбор главнее языка браузера, невалидный — игнорируется', async ({ page }) => {
    await page.goto('');
    await expectUiLocale(page, 'en');

    await page.evaluate((key) => localStorage.setItem(key, 'pl'), UI_LOCALE_STORAGE_KEY);
    await page.reload();
    await expectUiLocale(page, 'pl');

    await page.evaluate((key) => localStorage.setItem(key, 'de'), UI_LOCALE_STORAGE_KEY);
    await page.reload();
    await expectUiLocale(page, 'en');
  });

  test('выбор в селекте применяется на месте и сохраняется при reload и переходе', async ({
    page,
  }) => {
    await recordFramesBeforeReady(page);
    await page.goto('');
    const select = page.getByTestId('ui-locale');
    await select.selectOption('ru');
    await expectUiLocale(page, 'ru');
    await expectDictionaryApplied(page, 'ru');
    await expectRuMarks(page, false);
    const saved = await page.evaluate((key) => localStorage.getItem(key), UI_LOCALE_STORAGE_KEY);
    expect(saved).toBe('ru');

    await select.selectOption('pl');
    await expectUiLocale(page, 'pl');
    await expectDictionaryApplied(page, 'pl');
    await expectRuMarks(page, true);

    await page.reload();
    await expectUiLocale(page, 'pl');
    await expectDictionaryApplied(page, 'pl');
    await expectFramesBeforeReady(page, (frame) => {
      expect(frame).toEqual({ locale: 'pl', visible: 0 });
    });

    // Переход по ссылке навбара: язык сохраняется, раздел остаётся русским.
    await page.locator('.tabbar a').first().click();
    await expect(page).toHaveURL(/\/setup\/$/);
    await expectUiLocale(page, 'pl');
    await expectDictionaryApplied(page, 'pl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page.locator('main [role="note"][data-ru-mark]')).toBeVisible();
  });

  test('смена языка не сбрасывает мастер', async ({ page }) => {
    await page.goto('setup/');
    await hydrated(page);
    await page.getByRole('button', { name: /^3 игрок/ }).click();
    const heading = page.locator('.wizard-node h2');
    await expect(heading).toBeVisible();
    const step = (await heading.textContent())!.trim();
    await page.locator('.wizard-checklist').getByRole('checkbox').first().check();

    await page.getByTestId('ui-locale').selectOption('pl');
    await expectUiLocale(page, 'pl');
    await expectDictionaryApplied(page, 'pl');
    await expect(heading).toHaveText(step);
    await expect(page.locator('.wizard-checklist').getByRole('checkbox').first()).toBeChecked();
  });
});

test.describe('без JavaScript', () => {
  test.use({ locale: 'en-US', javaScriptEnabled: false });

  test('остаётся русский интерфейс, пометки и селект скрыты', async ({ page }) => {
    await page.goto('');
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-ui-locale', 'ru');
    await expect(html).toHaveAttribute('lang', 'ru');
    const ru = UI_DICTIONARIES.ru.strings;
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(ru['home.heading']);
    await expect(page.locator('.tabbar [data-i18n]').first()).toHaveText(ru['nav.setup']);
    await expect(page.getByTestId('ui-locale')).toBeHidden();
    await expectRuMarks(page, false);
  });
});
