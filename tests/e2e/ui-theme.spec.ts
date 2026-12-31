// Тема интерфейса (карточка t_8018b91c): нативный селект «Тема» с видимой подписью в шапке рядом
// с языком, режимы system / light / dark. В режиме system тема следует prefers-color-scheme и
// меняется на лету. Ручной выбор главнее системы, переживает reload и переход по ссылке и виден
// с первого кадра. Возврат к system снимает сохранение.
//
// Тема проверяется поведением, а не атрибутом на `<html>`: вычисленный фон `<body>`, вычисленный
// `color-scheme` и действующий `<meta name="theme-color">`. Эталоны тёмной и светлой темы снимаются
// со страницы без сохранённого выбора при соответствующей системной схеме.
import { expect, test, type Browser, type Page, type Route, type TestInfo } from '@playwright/test';
import { UI_LOCALES, type UiLocale } from '../../src/lib/ui-locale';

type Scheme = 'light' | 'dark';
const SCHEMES = ['light', 'dark'] as const;
const opposite = (scheme: Scheme): Scheme => (scheme === 'dark' ? 'light' : 'dark');

const THEME_MODES = ['system', 'light', 'dark'] as const;
const THEME_STORAGE_KEY = 'twow:ui-theme';
/** theme-color: тёмный — как в манифесте PWA, светлый — фон светлой темы. */
const THEME_COLOR: Readonly<Record<Scheme, string>> = { dark: '#14201a', light: '#f4f1ea' };
/** Подпись и режимы (в порядке THEME_MODES) — точные переводы. */
const THEME_UI: Readonly<Record<UiLocale, { label: string; options: string[] }>> = {
  ru: { label: 'Тема', options: ['Системная', 'Светлая', 'Тёмная'] },
  en: { label: 'Theme', options: ['System', 'Light', 'Dark'] },
  pl: { label: 'Motyw', options: ['Systemowy', 'Jasny', 'Ciemny'] },
};
const BROWSER_LOCALE: Readonly<Record<UiLocale, string>> = {
  ru: 'ru-RU',
  en: 'en-US',
  pl: 'pl-PL',
};

/** Внешний вид страницы, по которому определяется применённая тема. */
type Look = { bg: string; scheme: string; themeColor: string | null };

/**
 * Снимок внешнего вида. Функция уходит в страницу через `toString()` (контрольная точка,
 * покадровая запись), поэтому самодостаточна: только глобальные объекты браузера.
 * Действующий theme-color — первый `<meta name="theme-color">` без `media` или с совпавшим `media`.
 */
function captureLook(): Look {
  const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
  const active = metas.find((meta) => !meta.media || matchMedia(meta.media).matches);
  return {
    bg: getComputedStyle(document.body).backgroundColor,
    scheme: getComputedStyle(document.documentElement)
      .colorScheme.replace(/\bonly\b/, '')
      .trim(),
    themeColor: active ? active.content.trim().toLowerCase() : null,
  };
}

const readLook = (page: Page) => page.evaluate(captureLook);

/** Эталоны тем: страница без сохранённого выбора при системной схеме `scheme`. */
let REF: Record<Scheme, Look>;

async function measureReferences(browser: Browser, testInfo: TestInfo) {
  const baseURL = testInfo.project.use.baseURL!;
  const entries = await Promise.all(
    SCHEMES.map(async (scheme) => {
      const context = await browser.newContext({ colorScheme: scheme, locale: 'en-US' });
      const page = await context.newPage();
      await page.goto(baseURL);
      await shellReady(page);
      const look = await readLook(page);
      await context.close();
      return [scheme, look] as const;
    }),
  );
  REF = Object.fromEntries(entries) as Record<Scheme, Look>;
}

test.beforeAll(async ({ browser }, testInfo) => {
  await measureReferences(browser, testInfo);
});

/** Применена тема `scheme`: фон, color-scheme и theme-color совпадают с эталоном. */
async function expectTheme(page: Page, scheme: Scheme) {
  await expect
    .poll(() => readLook(page), { message: `ожидалась тема ${scheme}` })
    .toEqual(REF[scheme]);
}

/** Оболочка готова: язык применён, селекты показаны. */
const shellReady = (page: Page) =>
  expect(page.locator('html')).toHaveAttribute('data-ui-ready', '');

const themeSelect = (page: Page, locale: UiLocale = 'en') =>
  page.locator('header').getByRole('combobox', { name: THEME_UI[locale].label, exact: true });

const themeLabel = (page: Page, locale: UiLocale) =>
  page.locator('header').getByText(THEME_UI[locale].label, { exact: true });

/** Видимая подпись и селект с режимами на языке `locale`. */
async function expectThemeControl(page: Page, locale: UiLocale) {
  await expect(themeLabel(page, locale)).toBeVisible();
  const select = themeSelect(page, locale);
  await expect(select).toBeVisible();
  const options = select.locator('option');
  await expect(options).toHaveText(THEME_UI[locale].options);
  const values = await options.evaluateAll((els) => els.map((el) => el.getAttribute('value')));
  expect(values).toEqual([...THEME_MODES]);
}

/** Обычный выбор режима в UI. */
async function chooseTheme(page: Page, mode: (typeof THEME_MODES)[number]) {
  const select = themeSelect(page);
  await select.selectOption(mode);
  await expect(select).toHaveValue(mode);
}

const savedTheme = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY);

/** Переход по обычной ссылке навбара: на touch-устройстве — тапом. */
async function followTabLink(page: Page, hasTouch: boolean) {
  const link = page.locator('.tabbar a').first();
  if (hasTouch) await link.tap();
  else await link.click();
  await expect(page).toHaveURL(/\/setup\/$/);
}

type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box) =>
  a.x + a.width <= b.x + 0.5 ||
  b.x + b.width <= a.x + 0.5 ||
  a.y + a.height <= b.y + 0.5 ||
  b.y + b.height <= a.y + 0.5;

/** Шапка в пределах ширины: нет горизонтальной прокрутки, элементы не наезжают друг на друга. */
async function expectHeaderFits(page: Page, locale: UiLocale, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  const header = page.locator('header');
  const parts = {
    title: header.locator('.site-title'),
    locale: page.getByTestId('ui-locale'),
    label: themeLabel(page, locale),
    theme: themeSelect(page, locale),
    // С 768 px таббар — в шапке; уже — закреплён снизу.
    ...(width >= 768 ? { tabbar: header.locator('.tabbar') } : {}),
  };
  const boxes = await Promise.all(
    Object.entries(parts).map(async ([name, part]) => [name, (await part.boundingBox())!] as const),
  );
  for (const [name, box] of boxes) {
    expect(box.x, name).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, name).toBeLessThanOrEqual(width);
  }
  for (const [i, [a, boxA]] of boxes.entries()) {
    for (const [b, boxB] of boxes.slice(i + 1)) {
      expect(apart(boxA, boxB), `${a} и ${b}`).toBe(true);
    }
  }
}

test('эталоны тем различимы, theme-color — согласованные цвета', () => {
  expect(REF.dark.bg).not.toBe(REF.light.bg);
  expect(REF.dark.scheme).toBe('dark');
  expect(REF.light.scheme).toBe('light');
  expect(REF.dark.themeColor).toBe(THEME_COLOR.dark);
  expect(REF.light.themeColor).toBe(THEME_COLOR.light);
});

for (const locale of UI_LOCALES) {
  test.describe(`интерфейс ${locale}`, () => {
    test.use({ locale: BROWSER_LOCALE[locale] });

    test('нативный селект с видимой подписью, по умолчанию system', async ({ page }) => {
      await page.goto('');
      await shellReady(page);
      await expectThemeControl(page, locale);
      const select = themeSelect(page, locale);
      await expect(select).toHaveValue('system');
      const native = await select.evaluate((el) => ({
        tag: el.tagName,
        height: el.getBoundingClientRect().height,
        fontSize: parseFloat(getComputedStyle(el).fontSize),
      }));
      expect(native.tag).toBe('SELECT');
      expect(native.height, 'зона нажатия --tap-min').toBeGreaterThanOrEqual(48);
      expect(native.fontSize, 'iOS не увеличивает страницу при фокусе').toBeGreaterThanOrEqual(16);
    });

    for (const viewport of [
      { width: 320, height: 640 },
      { width: 768, height: 1024 },
    ]) {
      test.describe(`ширина ${viewport.width} px`, () => {
        test.use({ viewport });

        test('шапка с языком и темой помещается без наложений', async ({ page }) => {
          for (const route of ['', 'setup/']) {
            await page.goto(route);
            await shellReady(page);
            await expectHeaderFits(page, locale, viewport.width);
          }
        });
      });
    }
  });
}

test.describe('смена языка интерфейса на лету', () => {
  test.use({ locale: 'en-US', colorScheme: 'light' });

  test('подпись и режимы переводятся, выбранная тема остаётся', async ({ page }) => {
    await page.goto('');
    await shellReady(page);
    await chooseTheme(page, 'dark');
    for (const locale of ['pl', 'ru', 'en'] as const) {
      await page.getByTestId('ui-locale').selectOption(locale);
      await expectThemeControl(page, locale);
      await expect(themeSelect(page, locale)).toHaveValue('dark');
      await expectTheme(page, 'dark');
    }
  });
});

for (const system of SCHEMES) {
  const manual = opposite(system);

  test.describe(`системная схема ${system}`, () => {
    test.use({ locale: 'en-US', colorScheme: system });

    test('system: тема следует за системой и меняется на открытой странице', async ({ page }) => {
      await page.goto('');
      await shellReady(page);
      await expect(themeSelect(page)).toHaveValue('system');
      await expectTheme(page, system);

      await page.emulateMedia({ colorScheme: manual });
      await expectTheme(page, manual);
      await page.emulateMedia({ colorScheme: system });
      await expectTheme(page, system);
    });

    test(`ручной ${manual} главнее системы, переживает reload и переход; system снимает выбор`, async ({
      page,
      hasTouch,
    }) => {
      await page.goto('');
      await shellReady(page);
      await chooseTheme(page, manual);
      await expectTheme(page, manual);

      // Смена системной схемы не перебивает ручной выбор, в т. ч. совпадающая с ним.
      await page.emulateMedia({ colorScheme: manual });
      await expectTheme(page, manual);
      await page.emulateMedia({ colorScheme: system });
      await expectTheme(page, manual);

      // Ручной выбор той же темы, что и система, — тоже ручной: смена системы его не трогает.
      await chooseTheme(page, system);
      await expectTheme(page, system);
      await page.emulateMedia({ colorScheme: manual });
      await expectTheme(page, system);
      await page.emulateMedia({ colorScheme: system });
      await chooseTheme(page, manual);

      await page.reload();
      await shellReady(page);
      await expect(themeSelect(page)).toHaveValue(manual);
      await expectTheme(page, manual);

      await followTabLink(page, hasTouch);
      await shellReady(page);
      await expect(themeSelect(page)).toHaveValue(manual);
      await expectTheme(page, manual);
      expect(await savedTheme(page)).toBe(manual);

      // Возврат к system: сразу тема системы, сохранение снято, дальше — снова следует системе.
      await chooseTheme(page, 'system');
      await expectTheme(page, system);
      expect(await savedTheme(page)).toBeNull();
      await page.emulateMedia({ colorScheme: manual });
      await expectTheme(page, manual);

      await page.reload();
      await shellReady(page);
      await expect(themeSelect(page)).toHaveValue('system');
      await expectTheme(page, manual);
      await page.emulateMedia({ colorScheme: system });
      await expectTheme(page, system);
    });
  });
}

test.describe('системная схема dark, особые случаи', () => {
  test.use({ locale: 'en-US', colorScheme: 'dark' });

  test('невалидное сохранённое значение игнорируется', async ({ page }) => {
    await page.goto('');
    await page.evaluate((key) => localStorage.setItem(key, 'purple'), THEME_STORAGE_KEY);
    await page.reload();
    await shellReady(page);
    await expect(themeSelect(page)).toHaveValue('system');
    await expectTheme(page, 'dark');
  });

  test('Tab переводит фокус с языка на тему, фокус виден', async ({ page }) => {
    await page.goto('');
    await shellReady(page);
    await page.getByTestId('ui-locale').focus();
    await page.keyboard.press('Tab');
    const select = themeSelect(page);
    await expect(select).toBeFocused();
    const focus = await select.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        visible: el.matches(':focus-visible'),
        outline: style.outlineStyle,
        width: parseFloat(style.outlineWidth),
      };
    });
    expect(focus.visible).toBe(true);
    expect(focus.outline).not.toBe('none');
    expect(focus.width).toBeGreaterThanOrEqual(2);
  });

  test('недоступный localStorage: тема переключается без ошибок, после reload — system', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Доступ запрещён', 'SecurityError');
        },
      });
    });

    await page.goto('');
    await shellReady(page);
    await expect(themeSelect(page)).toHaveValue('system');
    await expectTheme(page, 'dark');

    await chooseTheme(page, 'light');
    await expectTheme(page, 'light');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expectTheme(page, 'light');

    await chooseTheme(page, 'system');
    await expectTheme(page, 'dark');
    await chooseTheme(page, 'light');

    await page.reload();
    await shellReady(page);
    await expect(themeSelect(page)).toHaveValue('system');
    await expectTheme(page, 'dark');
    expect(errors).toEqual([]);
  });
});

/**
 * Контрольная точка: inline-скрипт сразу после открывающего `<body>` в HTML из `dist/` — первый
 * момент, когда странице есть что рисовать. Парсерный скрипт ждёт таблиц стилей из `<head>`,
 * поэтому вычисленные стили здесь — те, с которыми страница будет нарисована. Production не меняется.
 */
type Checkpoint = Look & { parsing: boolean };

async function injectCheckpointAtBodyStart(page: Page) {
  const injected: string[] = [];
  const script =
    `<script>window.__themeCheckpoint=Object.assign((${captureLook.toString()})(),` +
    `{parsing:document.readyState==='loading'})</script>`;
  await page.route('**/*', async (route) => {
    if (!route.request().isNavigationRequest()) return route.fallback();
    const response = await route.fetch();
    const html = await response.text();
    const tags = html.match(/<body\b[^>]*>/g) ?? [];
    // Ровно один <body>; иначе ответ не трогаем, и тест упадёт на проверке `injected`.
    if (tags.length !== 1) return route.fulfill({ response });
    const at = html.indexOf(tags[0]!) + tags[0]!.length;
    const headers = { ...response.headers() };
    delete headers['content-length'];
    delete headers['content-encoding'];
    injected.push(route.request().url());
    await route.fulfill({ response, headers, body: html.slice(0, at) + script + html.slice(at) });
  });
  return injected;
}

async function expectCheckpoint(page: Page, scheme: Scheme) {
  const read = () =>
    page.evaluate(
      () => (window as unknown as { __themeCheckpoint?: Checkpoint }).__themeCheckpoint,
    );
  await expect.poll(read, { message: 'контрольная точка не выполнилась' }).toBeDefined();
  const { parsing, ...look } = (await read())!;
  expect(parsing, 'контрольная точка выполнилась после разбора документа').toBe(true);
  expect(look).toEqual(REF[scheme]);
}

/**
 * Модули островов Astro (`_astro/*.js`) задерживаются до `release`: страница уже рисуется,
 * а внешний JS ещё не выполнялся. Тема не должна от него зависеть. Синхронный registerSW.js
 * в `<head>` не задерживается: он остановил бы парсер, и рисовать было бы нечего.
 */
async function holdExternalScripts(page: Page) {
  let open!: () => void;
  const gate = new Promise<void>((resolve) => (open = resolve));
  const held: string[] = [];
  const handler = async (route: Route) => {
    const request = route.request();
    if (request.resourceType() !== 'script' || !request.url().includes('/_astro/')) {
      return route.fallback();
    }
    held.push(request.url());
    await gate;
    // Со страницы могли уже уйти — запрос отменён.
    await route.fallback().catch(() => {});
  };
  await page.route('**/*', handler);
  return {
    held,
    async release() {
      open();
      await page.unroute('**/*', handler);
    },
  };
}

/** Покадровая запись: rAF идёт перед каждой отрисовкой, первый записанный кадр — первый кадр. */
type FrameLog = { frames: Look[]; stop: boolean };

function recordFrames(capture: () => Look) {
  const log: FrameLog = { frames: [], stop: false };
  (window as unknown as { __themeFrames: FrameLog }).__themeFrames = log;
  const sample = () => {
    if (log.stop) return;
    // Init-скрипт выполняется раньше, чем парсер дойдёт до <body>: до него рисовать нечего.
    if (document.body) log.frames.push(capture());
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
}

async function expectFrames(page: Page, scheme: Scheme) {
  const count = () =>
    page.evaluate(
      () => (window as unknown as { __themeFrames: FrameLog }).__themeFrames.frames.length,
    );
  await expect.poll(count, { message: 'страница не отрисовала ни кадра' }).toBeGreaterThan(0);
  const frames = await page.evaluate(() => {
    const log = (window as unknown as { __themeFrames: FrameLog }).__themeFrames;
    log.stop = true;
    return log.frames;
  });
  for (const frame of frames) expect(frame).toEqual(REF[scheme]);
}

for (const system of SCHEMES) {
  const saved = opposite(system);

  // Service Worker заблокирован, чтобы навигация гарантированно шла через page.route.
  test.describe(`первый кадр: сохранена ${saved}, система ${system}`, () => {
    test.use({ locale: 'en-US', colorScheme: system, serviceWorkers: 'block' });

    test('сохранённая тема — с первого кадра, до внешних скриптов: reload и переход', async ({
      page,
      hasTouch,
    }) => {
      // Reload и переход — на страницах с островом (`/turn/` → `/setup/`): скрипт футера
      // маленький и встраивается в HTML, на главной внешнего JS нет и задерживать нечего.
      await page.goto('turn/');
      await shellReady(page);
      await chooseTheme(page, saved);

      const injected = await injectCheckpointAtBodyStart(page);
      await page.addInitScript({
        content: `(${recordFrames.toString()})(${captureLook.toString()})`,
      });

      const navigations = [
        () => page.reload({ waitUntil: 'commit' }),
        () => followTabLink(page, hasTouch),
      ];
      for (const navigate of navigations) {
        const scripts = await holdExternalScripts(page);
        await navigate();
        await expectCheckpoint(page, saved);
        await expectFrames(page, saved);
        expect(scripts.held, 'внешние скрипты не задержаны').not.toEqual([]);
        await scripts.release();
        await shellReady(page);
        await expectTheme(page, saved);
      }
      expect(injected).toHaveLength(2);
    });
  });
}
