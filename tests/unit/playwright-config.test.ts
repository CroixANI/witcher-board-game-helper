// Конфиг E2E: порт preview из E2E_PORT, без переиспользования чужого сервера.
// Импортируется реальный playwright.config.ts; браузер и сервер не запускаются.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlaywrightTestConfig } from '@playwright/test';

// Контракт: base path сайта (astro.config.mjs) — e2e-тесты ходят по относительным путям.
const BASE_PATH = '/witcher-board-game-helper/';

type WebServer = Exclude<NonNullable<PlaywrightTestConfig['webServer']>, unknown[]>;

afterEach(() => {
  vi.unstubAllEnvs();
});

type Env = { E2E_PORT?: string; CI?: string; PW_CHROMIUM_EXECUTABLE?: string };

/** Свежий импорт конфига; не переданные ключи считаются отсутствующими. */
async function load(env: Env = {}) {
  vi.stubEnv('E2E_PORT', env.E2E_PORT);
  vi.stubEnv('CI', env.CI);
  vi.stubEnv('PW_CHROMIUM_EXECUTABLE', env.PW_CHROMIUM_EXECUTABLE);
  vi.resetModules();
  const config: PlaywrightTestConfig = (await import('../../playwright.config')).default;
  return { config, server: config.webServer as WebServer };
}

async function expectPort(env: Env, port: number) {
  const { config, server } = await load(env);
  const url = `http://localhost:${port}${BASE_PATH}`;
  expect(config.use?.baseURL).toBe(url);
  expect(server.url).toBe(url);
  expect(server.command).toBe(`npm run preview -- --port ${port} --ignore-lock`);
}

describe('playwright.config: E2E_PORT', () => {
  it('без E2E_PORT — 4321', () => expectPort({}, 4321));

  it.each([
    ['5173', 5173],
    ['1', 1],
    ['65535', 65535],
    ['04322', 4322],
  ])('E2E_PORT=%s — порт %i', (raw, port) => expectPort({ E2E_PORT: raw }, port));

  it('порт применяется и в CI', () => expectPort({ E2E_PORT: '6123', CI: 'true' }, 6123));

  it.each([
    ['пустая строка', ''],
    ['ноль', '0'],
    ['одни нули', '0000'],
    ['больше 65535', '65536'],
    ['отрицательный', '-1'],
    ['знак плюс', '+4321'],
    ['дробный', '4321.5'],
    ['экспонента', '4e3'],
    ['шестнадцатеричный', '0x10E1'],
    ['пробел', ' 4321'],
    ['финальный перевод строки', '4321\n'],
    ['нецифровой', 'abc'],
  ])('E2E_PORT: %s — ошибка с именем переменной и диапазоном', async (_name, raw) => {
    await expect(load({ E2E_PORT: raw })).rejects.toThrow(/E2E_PORT[\s\S]*1[\s\S]*65535/);
  });
});

describe('playwright.config: reuseExistingServer', () => {
  it.each([
    ['локально', {}],
    ['в CI', { CI: 'true' }],
  ])('%s — false', async (_name, env) => {
    expect((await load(env)).server.reuseExistingServer).toBe(false);
  });
});

describe('playwright.config: браузерные проекты', () => {
  it.each([
    ['без PW_CHROMIUM_EXECUTABLE', {}],
    ['с пустым PW_CHROMIUM_EXECUTABLE', { PW_CHROMIUM_EXECUTABLE: '' }],
  ])('%s — Pixel 7 и iPhone 14, launchOptions не задан', async (_name, env) => {
    const { config } = await load(env);
    expect(config.projects?.map((p) => p.name)).toEqual(['Pixel 7', 'iPhone 14']);
    expect(config.projects?.[0]?.use?.launchOptions).toBeUndefined();
  });

  it('с PW_CHROMIUM_EXECUTABLE — только Pixel 7 (Chromium) с заданным executablePath', async () => {
    const executablePath = '/opt/pw-browsers/chrome-headless-shell';
    const { config } = await load({ PW_CHROMIUM_EXECUTABLE: executablePath });
    expect(config.projects?.map((p) => p.name)).toEqual(['Pixel 7']);
    expect(config.projects?.[0]?.use?.defaultBrowserType).toBe('chromium');
    expect(config.projects?.[0]?.use?.launchOptions).toEqual({ executablePath });
  });
});
