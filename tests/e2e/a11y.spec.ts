// Доступность (SPEC 13.3, ROADMAP R6.2): axe на страницах (на PR — по одной на шаблон, ночью — все,
// a11y-routes.ts) и ключевых узлах wizard'ов в обеих темах, панели с динамическим содержимым, клавиатура и prefers-reduced-motion.
import AxeBuilder from '@axe-core/playwright';
import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { UI_DICTIONARIES } from '../../src/lib/ui-locale';
import { routesToCheck } from './a11y-routes';

const DIST = new URL('../../dist/', import.meta.url);
const ZONE = 'z-action-row-minus1';
const SCHEMES = ['dark', 'light'] as const;

/** Маршруты собранных страниц без служебных `/dev/*` (noindex, не для пользователей). */
function builtRoutes(): string[] {
  return readdirSync(DIST, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('index.html') && !file.startsWith('dev/'))
    .map((file) => file.slice(0, -'index.html'.length))
    .sort();
}

const hydrated = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0);
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const heading = (page: Page) => page.locator('.wizard-node h2');

/** Один узел wizard'а хода: ожидаемый заголовок и переход дальше. */
type TurnStep = [title: string, advance: (page: Page) => Promise<void>];

const next: TurnStep[1] = async (page) => {
  await button(page, 'Далее →').click();
};
const pick =
  (name: string | RegExp): TurnStep[1] =>
  async (page) => {
    await button(page, name).click();
  };
const pickAndNext =
  (name: string | RegExp): TurnStep[1] =>
  async (page) => {
    await pick(name)(page);
    await next(page);
  };

/** Проходит узлы по порядку; на каждом проверяет заголовок и прогоняет axe. */
async function walkTurn(page: Page, steps: TurnStep[]) {
  for (const [title, advance] of steps) {
    await expect(heading(page)).toHaveText(title);
    await expectAccessible(page, `/turn/ — ${title}`);
    await advance(page);
  }
}

/** 0 нарушений serious/critical; в сообщении — правило, узлы и подсказка axe. */
async function expectAccessible(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const blocking = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      rule: `${v.id} (${v.impact})`,
      help: v.help,
      nodes: v.nodes.map(
        (n) => `${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim()}`,
      ),
    }));
  expect(blocking, label).toEqual([]);
}

for (const scheme of SCHEMES) {
  test.describe(`тема: ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    for (const route of routesToCheck(builtRoutes(), process.env.E2E_FULL === '1')) {
      test(`страница /${route}`, async ({ page }) => {
        await page.goto(route);
        await hydrated(page);
        await expectAccessible(page, `/${route}`);
      });
    }

    test('/board/: схема, выбранная зона', async ({ page }) => {
      await page.goto(`board/#${ZONE}`);
      await hydrated(page);
      await expectAccessible(page, '/board/#зона');
      await page.locator('#z-supply .zone-card__anchor').click();
      await expectAccessible(page, '/board/ после выбора зоны');
    });

    test('открытая панель зоны (ZoneSheet)', async ({ page }) => {
      await page.goto('rules/card-cost/');
      await hydrated(page);
      await page.locator(`a.zone-link[data-zone="${ZONE}"]`).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page, 'ZoneSheet');
    });

    test('FAQ: результаты поиска и фильтр', async ({ page }) => {
      await page.goto('faq/');
      await hydrated(page);
      await page.getByRole('searchbox').first().fill('медитация');
      await expect(page.locator('.faq-search__result').first()).toBeVisible();
      await expectAccessible(page, '/faq/ с результатами');
      await page.goto('faq/?phase=battle');
      await hydrated(page);
      await expectAccessible(page, '/faq/?phase=battle');
    });

    test('«Сейчас не мой ход»: все ситуации раскрыты', async ({ page }) => {
      await page.goto('turn/not-my-turn/');
      await hydrated(page);
      for (const summary of await page.locator('details.situation > summary').all()) {
        await summary.click();
      }
      await expectAccessible(page, '/turn/not-my-turn/ раскрыто');
    });

    // 5 игроков добавляют шаг «Дополнительно для 4–5 игроков».
    for (const players of [3, 5]) {
      test(`wizard подготовки на ${players} игроков: каждый шаг`, async ({ page }) => {
        await page.goto('setup/');
        await hydrated(page);
        await expectAccessible(page, '/setup/ выбор числа игроков');
        await button(page, new RegExp(`^${players} игрок`)).click();
        for (let i = 0; i < 20; i++) {
          const title = (await heading(page).textContent())!.trim();
          await expectAccessible(page, `/setup/ (${players}) — ${title}`);
          if (title === 'Подготовка завершена') return;
          await button(page, 'Далее →').click();
          await expect(heading(page)).not.toHaveText(title);
        }
        throw new Error('Не дошли до итога подготовки');
      });
    }

    test('wizard хода: выбор, узлы с картой и вариантами, панель «Не забудь»', async ({ page }) => {
      await page.goto('turn/');
      await hydrated(page);
      await expectAccessible(page, '/turn/ выбор числа игроков');
      await button(page, /^2 игрока/).click();
      await expect(heading(page)).toHaveText('Ваша школа?');
      await expectAccessible(page, '/turn/ выбор школы');
      await button(page, /^Медведь/).click();
      await expect(heading(page)).toHaveText('Ваш ход');

      await expectAccessible(page, '/turn/ — Ваш ход');
      await button(page, 'Далее →').click();
      await button(page, /^Да, перемещаюсь/).click();
      await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
      await expectAccessible(page, '/turn/ — перемещение (схема, чек-лист)');
      await button(page, 'Больше: Карты леса').click();
      await button(page, 'Больше: Карты воды').click();
      await expect(page.getByRole('region', { name: 'Куда можно дойти этим ходом' })).toBeVisible();
      await expectAccessible(page, '/turn/ — перемещение со счётчиками и списком достижимых');
      await button(page, 'Я переместился сюда: Вызима').click();
      await expect(heading(page)).toHaveText('Вы в новой локации');
      await expect(page.getByRole('region', { name: 'Что можно сделать здесь' })).toBeVisible();
      await expectAccessible(page, '/turn/ — действия локации и варианты');

      await page.getByRole('button', { name: /Не забудь/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page, '/turn/ — ReminderSheet');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();

      await button(page, /Заново/).click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      await expectAccessible(page, '/turn/ — подтверждение «Начать заново?»');
    });

    test('wizard хода: битва с монстром — question, loop, info и конец хода', async ({ page }) => {
      test.slow(); // 14–19 прогонов axe подряд: на 2-ядерном раннере CI не укладываются в 30 с
      await page.goto('turn/');
      await hydrated(page);
      await button(page, /^3 игрока/).click();
      await button(page, /^Волк/).click();
      await walkTurn(page, [
        ['Ваш ход', next],
        ['Фаза I. Перемещаетесь?', pick(/^Нет/)],
        ['Фаза II: одно действие', pick(/^Битва/)],
        ['С кем битва?', pick(/^Монстр/)],
        ['Особая способность монстра', pickAndNext(/^Условия нет/)],
        ['Кто ходит первым?', pick(/^Нет — первым ходит монстр/)],
        ['Ход монстра', pick(/^Ход ведьмака/)],
        ['Ход ведьмака', pick('Битва окончена')],
        ['Чем кончилась битва?', pick(/^Победа/)],
        ['Монстр побеждён', next],
        ['Верх шкалы?', pick(/^Нет/)],
        ['Истощение', next],
        ['Новый монстр — уровнем выше', next],
        ['Завершение битвы', next],
        ['Фаза III: сбросьте лишнее', next],
        ['Доберите до трёх', next],
        ['Возьмите карту из ряда', next],
        ['Восполните ряд', next],
        ['Ход завершён', async () => {}],
      ]);
    });

    test('wizard хода: битва с ведьмаком — question, loop, исходы', async ({ page }) => {
      test.slow(); // 14–19 прогонов axe подряд: на 2-ядерном раннере CI не укладываются в 30 с
      await page.goto('turn/');
      await hydrated(page);
      await button(page, /^2 игрока/).click();
      await button(page, /^Кот/).click();
      await walkTurn(page, [
        ['Ваш ход', next],
        ['Фаза I. Перемещаетесь?', pick(/^Да, перемещаюсь/)],
        // Покер возможен только после перемещения (стр. 13): из Стигги в соседний Дувод.
        ['Перемещение в соседнюю локацию', pick('Я переместился сюда: Дувод')],
        ['Вы в новой локации', pick(/^Покер с ведьмаком/)],
        ['Покер с ведьмаком', pickAndNext(/^Да, играем/)],
        ['Вы в новой локации', pick(/^Закончить фазу I/)],
        ['Фаза II: одно действие', pick(/^Битва/)],
        ['С кем битва?', pick(/^Ведьмак/)],
        ['Можно напасть на ведьмака?', pick(/^Да — нападаю/)],
        ['Запасы жизни', next],
        ['Ход в битве ведьмаков', pick(/^Кто-то потерял сознание/)],
        ['Чем кончилась битва?', pick(/^Победил соперник/)],
        ['Победил соперник', next],
        ['Завершение битвы', next],
        ['Фаза III: сбросьте лишнее', next],
      ]);
    });
  });
}

/** WebKit на macOS по умолчанию не ставит ссылки в Tab-порядок (настройка Safari); в CI на Linux он
 * ведёт себя как остальные браузеры. Вызывается только в тестах, которые идут по ссылкам клавишей Tab. */
function skipLinkTabbingOnMacWebKit(browserName: string) {
  test.skip(
    browserName === 'webkit' && process.platform === 'darwin',
    'WebKit на macOS не фокусирует ссылки по Tab',
  );
}

test.describe('клавиатура', () => {
  // Ссылка «К содержимому» — строка локализуемой оболочки: язык интерфейса зафиксирован
  // (браузер ru-RU), имя ссылки — из русского словаря.
  test.use({ locale: 'ru-RU' });

  test('первый Tab — «К содержимому», Enter переводит фокус к main', async ({
    page,
    browserName,
  }) => {
    skipLinkTabbingOnMacWebKit(browserName);
    await page.goto('');
    await expect(page.locator('html')).toHaveAttribute('data-ui-locale', 'ru');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: UI_DICTIONARIES.ru.strings['shell.skipLink'] });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
    // Переход по якорю сдвигает точку отсчёта Tab в <main>: следующий фокус — уже внутри него.
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
  });

  test('у сфокусированных элементов виден контур', async ({ page, browserName }) => {
    skipLinkTabbingOnMacWebKit(browserName);
    await page.goto('');
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const outline = await page.evaluate(() => {
        const style = getComputedStyle(document.activeElement!);
        return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
      });
      expect(outline.style, `Tab ${i + 1}`).not.toBe('none');
      expect(outline.width, `Tab ${i + 1}`).toBeGreaterThanOrEqual(2);
    }
  });

  test('wizard подготовки проходится без мыши', async ({ page }) => {
    await page.goto('setup/');
    await hydrated(page);
    const players = button(page, /^3 игрок/);
    await players.focus();
    await page.keyboard.press('Enter');
    await expect(heading(page)).toBeVisible();
    const first = (await heading(page).textContent())!.trim();

    const box = page.locator('.wizard-checklist').getByRole('checkbox').first();
    await box.focus();
    await page.keyboard.press('Space');
    await expect(box).toBeChecked();

    await button(page, 'Далее →').focus();
    await page.keyboard.press('Enter');
    await expect(heading(page)).not.toHaveText(first);
    // После перехода фокус на заголовке нового шага: экранный диктор объявляет шаг.
    await expect(heading(page)).toBeFocused();
  });

  test('панель зоны: фокус внутри, Tab не уходит за панель, Esc возвращает фокус', async ({
    page,
    browserName,
  }) => {
    skipLinkTabbingOnMacWebKit(browserName);
    await page.goto('rules/card-cost/');
    await hydrated(page);
    const link = page.locator(`a.zone-link[data-zone="${ZONE}"]`);
    await link.focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    // Модальный <dialog> делает остальную страницу inert: фокус остаётся в панели либо уходит
    // в интерфейс браузера (тогда в странице активен body), но не на элементы под панелью.
    let inside = 0;
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const where = await sheet.evaluate((el) =>
        el.contains(document.activeElement)
          ? 'panel'
          : document.activeElement === document.body
            ? 'browser'
            : 'behind',
      );
      expect(where, `Tab ${i + 1}: фокус ушёл под панель`).not.toBe('behind');
      if (where === 'panel') inside++;
    }
    expect(inside, 'Tab доходит до элементов панели').toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(link).toBeFocused();
  });

  test('wizard: Esc закрывает «Заново» и меню параметров, фокус возвращается на кнопку', async ({
    page,
  }) => {
    await page.goto('turn/');
    await hydrated(page);
    await button(page, /^2 игрока/).click();
    await button(page, /^Медведь/).click();
    // Wizard сам переносит фокус на заголовок нового шага, но уже после клика: без ожидания
    // он уводит фокус с «Заново», и Enter не открывает подтверждение.
    await expect(heading(page)).toBeFocused();

    const restart = button(page, /Заново/);
    await restart.focus();
    await page.keyboard.press('Enter');
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    await expect(button(page, 'Да, заново')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(restart).toBeFocused();
    await expect(heading(page)).toHaveText('Ваш ход');

    // Фокус ушёл из подтверждения (Shift+Tab) — Esc всё равно закрывает его.
    await page.keyboard.press('Enter');
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(button(page, 'Да, заново')).not.toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(restart).toBeFocused();

    const menu = button(page, /Параметры партии/);
    await menu.focus();
    await page.keyboard.press('Enter');
    await expect(button(page, 'Сменить школу')).toBeVisible();
    await expectAccessible(page, '/turn/ — открытое меню параметров');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(button(page, 'Сменить школу')).toBeHidden();
    await expect(menu).toBeFocused();
  });

  test('/board/: зона выбирается с клавиатуры по якорю в заголовке', async ({ page }) => {
    await page.goto('board/');
    await hydrated(page);
    const anchor = page.locator('#z-supply .zone-card__anchor');
    await anchor.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.board-schematic [data-highlight="z-supply"]')).toBeVisible();
  });
});

test.describe('prefers-reduced-motion: reduce', () => {
  test.use({ reducedMotion: 'reduce' });

  test('панель не выезжает, подсветка зоны не пульсирует', async ({ page }) => {
    await page.goto('rules/card-cost/');
    await hydrated(page);
    await page.locator(`a.zone-link[data-zone="${ZONE}"]`).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    expect(await sheet.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    // Анимация задана на <rect> внутри группы `[data-highlight]`, а не на самой группе.
    const pulse = sheet.locator(`[data-highlight="${ZONE}"] > rect`);
    expect(await pulse.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });

  // Контроль: без `reduce` тот же элемент пульсирует. Иначе проверка выше прошла бы и при
  // неверном селекторе.
  test.describe('без reduce (контроль)', () => {
    test.use({ reducedMotion: 'no-preference' });

    test('подсветка зоны пульсирует, панель выезжает', async ({ page }) => {
      await page.goto('rules/card-cost/');
      await hydrated(page);
      await page.locator(`a.zone-link[data-zone="${ZONE}"]`).click();
      const sheet = page.getByRole('dialog');
      await expect(sheet).toBeVisible();
      const pulse = sheet.locator(`[data-highlight="${ZONE}"] > rect`);
      expect(await pulse.evaluate((el) => getComputedStyle(el).animationName)).toBe(
        'board-schematic-pulse',
      );
    });
  });

  test('ни один элемент страницы не анимируется дольше мгновения', async ({ page }) => {
    for (const route of ['', 'setup/', 'board/#z-supply']) {
      await page.goto(route);
      await hydrated(page);
      const slow = await page.evaluate(() =>
        document
          .getAnimations()
          .map((a) => ({
            name: (a as CSSAnimation).animationName,
            time: a.effect?.getTiming().duration,
          }))
          .filter(({ time }) => typeof time === 'number' && time > 1),
      );
      expect(slow, route).toEqual([]);
    }
  });
});

// Страховка от тихого пропуска: пустой dist не должен давать зелёный прогон.
test('в сборке есть маршруты для проверки', () => {
  expect(builtRoutes().length).toBeGreaterThan(90);
});
