// Wizard хода, фаза I (ROADMAP R3.2, SPEC 8.2, 8.4): перемещение, действие локации, выход в фазу II.
// Пример стр. 30–32: все 21 шаг SPEC 17.1 (R3.5, R4.3).
import { expect, test, type Page } from '@playwright/test';

const heading = (page: Page) => page.locator('.wizard-node h2');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

test('фаза I: перемещение с иконками, действие локации и обратно, затем фаза II', async ({
  page,
}, testInfo) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  await button(page, /^2 игрока/).click();
  await button(page, /^Медведь/).click();
  await expect(heading(page)).toHaveText('Ваш ход');
  await button(page, 'Далее →').click();

  await expect(heading(page)).toHaveText('Фаза I. Перемещаетесь?');
  await button(page, /^Да, перемещаюсь/).click();

  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expect(page.locator('.wizard-checklist .wizard-icon svg')).toHaveCount(4);
  await expect(page.locator('.wizard-board')).toBeVisible();
  await button(page, 'Я переместился сюда: Вызима').click();

  await expect(heading(page)).toHaveText('Вы в новой локации');
  await testInfo.attach('p1-arrived', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
  // Локация известна: сразу её действие, без выбора символа.
  await button(page, /^Действие локации/).click();

  await expect(heading(page)).toHaveText('Золото и чистка ряда');
  // Шаги действия из коллекции location-actions + напоминание узла.
  await expect(page.locator('.wizard-checklist')).toContainText('Если у вас 0 золота');
  await expect(page.locator('.wizard-checklist')).toContainText('1 раз за ход');
  await button(page, 'Далее →').click();

  await expect(heading(page)).toHaveText('Вы в новой локации');
  await button(page, /^Закончить фазу I/).click();
  await expect(heading(page)).toHaveText('Фаза II: одно действие');
});

/** Нажать вариант, затем «Далее →» на шаге, который он открыл. */
async function doStep(page: Page, option: RegExp) {
  await button(page, option).click();
  await button(page, 'Далее →').click();
}

/** Шаги 1–9 SPEC 17.1 (2 игрока, Медведь): фаза I примера и выбор битвы с монстром. */
async function examplePhase1(page: Page) {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^2 игрока/).click();
  await button(page, /^Медведь/).click();

  // 1. Начало хода в Венгерберге: действие там нельзя, сразу перемещение.
  await expect(heading(page)).toHaveText('Ваш ход');
  await page.getByLabel('Ваш ведьмак в локации').selectOption({ label: 'Венгерберг' });
  await button(page, 'Далее →').click();
  const arrived = () => expect(heading(page)).toHaveText('Вы в новой локации');
  /** Вариант `option`, затем перемещение в соседнюю локацию `name`. */
  const moveTo = async (option: RegExp, name: string) => {
    await button(page, option).click();
    await button(page, `Я переместился сюда: ${name}`).click();
    await arrived();
  };
  /** Действие текущей локации: шаг открывается сразу, без выбора символа. */
  const locationAction = async (title: string) => {
    await button(page, /^Действие локации/).click();
    await expect(heading(page)).toHaveText(title);
    await button(page, 'Далее →').click();
    await arrived();
  };
  // 2. Водная карта → Бан Ард.
  await moveTo(/^Да, перемещаюсь/, 'Бан Ард');
  // 3. Бан Ард: повышение навыка (алхимия → эликсир).
  await locationAction('Повышение навыка');
  // 4. Горная карта → Каэр Морхен.
  await moveTo(/^Переместиться ещё/, 'Каэр Морхен');
  // 5. Покер с ведьмаком.
  await button(page, /^Покер с ведьмаком/).click();
  await doStep(page, /^Да, играем/);
  await arrived();
  // 6. Тренировка защиты в чужой школе.
  await locationAction('Тренировка в школе');
  // 7. Джокер → Хенгфорс.
  await moveTo(/^Переместиться ещё/, 'Хенгфорс');
  // 8. Хенгфорс: задание на выслеживание.
  await locationAction('Задание на выслеживание');
  // 9. Конец фазы I, битва.
  await button(page, /^Закончить фазу I/).click();
  await expect(heading(page)).toHaveText('Фаза II: одно действие');
  await button(page, /^Битва/).click();
  await expect(heading(page)).toHaveText('С кем битва?');
  await button(page, /^Монстр/).click();
  await expect(heading(page)).toHaveText('Особая способность монстра');
}

test('пример хода стр. 30–32, шаги 1–9: фаза I до битвы; затем ход через исследование', async ({
  page,
}) => {
  await examplePhase1(page);
  // Отказ от битвы и исследование до конца хода.
  await button(page, /^Не могу/).click();
  await expect(heading(page)).toHaveText('Фаза II: одно действие');
  await button(page, /^Исследование/).click();
  await doStep(page, /^Окрестности/);
  await doStep(page, /^Задание/);
  for (const title of [
    'Фаза III: сбросьте лишнее',
    'Доберите до трёх',
    'Возьмите карту из ряда',
    'Восполните ряд',
  ]) {
    await expect(heading(page)).toHaveText(title);
    await button(page, 'Далее →').click();
  }
  await expect(heading(page)).toHaveText('Ход завершён');
  await button(page, 'Мой следующий ход').click();
  // Снова t-start, школа и число игроков не спрашиваются заново.
  await expect(heading(page)).toHaveText('Ваш ход');
  await expect(page.locator('.school-badge__name')).toHaveText('Школа Медведя');
});

test('пример хода стр. 30–32 целиком: битва с архиспорой, победа, фаза III до конца хода', async ({
  page,
}) => {
  await examplePhase1(page);
  // 10. Условие архиспоры: сбросить эликсир — выполнено.
  await doStep(page, /^Условия нет или выполняю/);
  // 11. Есть след монстра — первым ходит ведьмак.
  await expect(heading(page)).toHaveText('Кто ходит первым?');
  await button(page, /^Да — первым хожу я/).click();
  const meta = page.locator('.wizard-loop-meta');
  const hint = page.locator('.wizard-loop-hint');
  await expect(heading(page)).toHaveText('Ход ведьмака');
  await expect(meta).toContainText('Ход 1');
  // 12. Монстр: укус. При 2 игроках тип атаки выбирает соперник.
  await button(page, /^Ход монстра/).click();
  await expect(heading(page)).toHaveText('Ход монстра');
  await expect(meta).toContainText('Ход 2');
  await expect(hint).toContainText('соперник');
  // 13–14. Ход ведьмака и снова монстр.
  await button(page, /^Ход ведьмака/).click();
  await button(page, /^Ход монстра/).click();
  // 15. Третий ход ведьмака: монстр побеждён.
  await button(page, /^Ход ведьмака/).click();
  await expect(meta).toContainText('Ход 5');
  await button(page, 'Битва окончена').click();
  await expect(heading(page)).toHaveText('Чем кончилась битва?');
  // 16. Победа: жетон из игры, +2 золота, трофей.
  await doStep(page, /^Победа/);
  await expect(heading(page)).toHaveText('Верх шкалы?');
  await button(page, /^Нет/).click();
  // 17–18. Истощение, новый монстр, завершение битвы.
  for (const title of ['Истощение', 'Новый монстр — уровнем выше', 'Завершение битвы']) {
    await expect(heading(page)).toHaveText(title);
    await button(page, 'Далее →').click();
  }
  // 19. Фаза III: рука пуста, добор 3 карт без штрафа.
  await expect(heading(page)).toHaveText('Фаза III: сбросьте лишнее');
  await expect(page.locator('.wizard-checklist')).toContainText('рука пуста');
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Доберите до трёх');
  await expect(page.locator('.wizard-checklist')).not.toContainText('на 1 карту меньше');
  await button(page, 'Далее →').click();
  // 20–21. Покупка из ряда и восполнение ряда.
  for (const title of ['Возьмите карту из ряда', 'Восполните ряд']) {
    await expect(heading(page)).toHaveText(title);
    await button(page, 'Далее →').click();
  }
  await expect(heading(page)).toHaveText('Ход завершён');
});

test('битва с монстром при 3 игроках: кто выбирает атаку, поражение, фаза III с добором на 1 меньше', async ({
  page,
}) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^3 игрока/).click();
  await button(page, /^Волк/).click();
  await button(page, 'Далее →').click();
  await button(page, /^Нет/).click();
  await button(page, /^Битва/).click();
  await button(page, /^Монстр/).click();
  await doStep(page, /^Условия нет/);
  await expect(heading(page)).toHaveText('Кто ходит первым?');
  await button(page, /^Нет — первым ходит монстр/).click();

  const hint = page.locator('.wizard-loop-hint');
  await expect(heading(page)).toHaveText('Ход монстра');
  await expect(page.locator('.wizard-loop-meta')).toContainText('Ход 1');
  await expect(hint).toContainText('игрок справа от вас');
  await button(page, /^Ход ведьмака/).click();
  await expect(heading(page)).toHaveText('Ход ведьмака');
  await expect(hint).toHaveCount(0);
  await button(page, /^Ход монстра/).click();
  await expect(page.locator('.wizard-loop-meta')).toContainText('Ход 3');
  await expect(hint).toContainText('игрок слева от вас');

  await button(page, 'Битва окончена').click();
  await expect(heading(page)).toHaveText('Чем кончилась битва?');
  await button(page, /^Поражение/).click();
  await expect(heading(page)).toHaveText('Поражение');
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Завершение битвы');
  await expect(page.locator('.wizard-board')).toBeVisible();
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Фаза III: сбросьте лишнее');
  await expect(page.locator('.wizard-checklist')).toContainText('рука пуста');
  await button(page, 'Далее →').click();
  await expect(page.locator('.wizard-checklist')).toContainText('на 1 карту меньше');
});

test('битва с ведьмаком при 2 игроках: предупреждение о покере, без ставок, проигрыш нападающего', async ({
  page,
}) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^2 игрока/).click();
  await button(page, /^Кот/).click();
  await button(page, 'Далее →').click();
  await button(page, /^Да, перемещаюсь/).click();
  // Покер возможен только после перемещения (стр. 13): из Стигги в соседний Дувод.
  await button(page, 'Я переместился сюда: Дувод').click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await button(page, /^Покер с ведьмаком/).click();
  await doStep(page, /^Да, играем/);
  await button(page, /^Закончить фазу I/).click();
  await button(page, /^Битва/).click();
  await button(page, /^Ведьмак/).click();

  await expect(heading(page)).toHaveText('Можно напасть на ведьмака?');
  await expect(page.locator('.wizard-warning').first()).toContainText('играли в покер');
  await button(page, /^Да — нападаю/).click();
  await expect(heading(page)).toHaveText('Запасы жизни');
  await button(page, 'Далее →').click();

  const meta = page.locator('.wizard-loop-meta');
  await expect(heading(page)).toHaveText('Ход в битве ведьмаков');
  await expect(meta).toContainText('Ход 1');
  await expect(meta).toContainText('Ходит: вы');
  await button(page, /^Следующий ход/).click();
  await expect(meta).toContainText('Ход 2');
  await expect(meta).toContainText('Ходит: соперник');

  await button(page, /^Кто-то потерял сознание/).click();
  await button(page, /^Победил соперник/).click();
  await expect(heading(page)).toHaveText('Победил соперник');
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Завершение битвы');
  await expect(page.locator('.wizard-checklist')).not.toContainText('Ставки');
  await expect(page.locator('.wizard-board')).toBeVisible();
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Фаза III: сбросьте лишнее');
  await button(page, 'Далее →').click();
  await expect(page.locator('.wizard-checklist')).toContainText('на 1 карту меньше');
});

test('битва с ведьмаком при 3 игроках: ставки, победа нападающего, ставки в завершении', async ({
  page,
}) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^3 игрока/).click();
  await button(page, /^Грифон/).click();
  await button(page, 'Далее →').click();
  await button(page, /^Нет/).click();
  await button(page, /^Битва/).click();
  await button(page, /^Ведьмак/).click();

  await expect(page.locator('.wizard-warning')).toHaveCount(0);
  await button(page, /^Да — нападаю/).click();
  await expect(heading(page)).toHaveText('Ставки');
  await button(page, 'Далее →').click();
  await button(page, 'Далее →').click();
  await button(page, /^Кто-то потерял сознание/).click();
  await button(page, /^Я победил/).click();
  await expect(heading(page)).toHaveText('Победа над ведьмаком');
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Верх шкалы?');
  await button(page, /^Нет/).click();
  await expect(heading(page)).toHaveText('Истощение');
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Завершение битвы');
  await expect(page.locator('.wizard-checklist')).toContainText('Ставки');
});

// Панель локации ведьмака (openspec add-witcher-state, группа 4).
test('локация ведьмака: локация школы, ручной выбор переживает перезагрузку, «Назад» его отменяет', async ({
  page,
}) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^2 игрока/).click();
  await button(page, /^Медведь/).click();
  await expect(heading(page)).toHaveText('Ваш ход');
  const location = page.getByLabel('Ваш ведьмак в локации');
  // Без сохранённой локации — локация школы (стр. 8).
  await expect(location).toHaveValue('haern-caduch');

  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Фаза I. Перемещаетесь?');
  await location.selectOption({ label: 'Новиград' });
  await expect(location).toHaveValue('novigrad');

  await page.reload();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(heading(page)).toHaveText('Фаза I. Перемещаетесь?');
  await expect(location).toHaveValue('novigrad');

  await button(page, /Назад/).click();
  await expect(heading(page)).toHaveText('Ваш ход');
  await expect(location).toHaveValue('haern-caduch');
});

// Шаг перемещения (openspec add-movement-guide, группа 3): соседи, «Я переместился сюда», «Назад».
test('перемещение: соседи и оплата, два перехода, «Назад» возвращает прежнюю локацию', async ({
  page,
}) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^2 игрока/).click();
  await button(page, /^Волк/).click();
  await button(page, 'Далее →').click();
  await button(page, /^Да, перемещаюсь/).click();

  const location = page.getByLabel('Ваш ведьмак в локации');
  const neighbors = page.locator('.move-picker__name');
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expect(location).toHaveValue('kaer-morhen');
  await expect(neighbors).toHaveText(['Хенгфорс', 'Бан Ард', 'Вызима']);
  const banArd = page.locator('.move-picker__item', { hasText: 'Бан Ард' });
  await expect(banArd).toContainText('1 карта с символом воды');
  await expect(banArd).toContainText('1 карта-джокер');

  await button(page, 'Я переместился сюда: Бан Ард').click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await expect(location).toHaveValue('ban-ard');

  await button(page, /^Переместиться ещё/).click();
  await expect(neighbors).toHaveText(['Бехельт Нар', 'Каэр Морхен', 'Вызима', 'Венгерберг']);
  await button(page, 'Я переместился сюда: Венгерберг').click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await expect(location).toHaveValue('vengerberg');

  await button(page, /Назад/).click();
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expect(location).toHaveValue('ban-ard');
  await expect(neighbors).toContainText(['Венгерберг']);
});

// Дорога до дальней локации (openspec add-route-planner, группа 3): дороги и цена, «Я дошёл», «Назад».
test('дорога: две дороги до Венгерберга, «Я дошёл» и «Назад» возвращает Каэр Морхен', async ({
  page,
}) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^2 игрока/).click();
  await button(page, /^Волк/).click();
  await button(page, 'Далее →').click();
  await button(page, /^Да, перемещаюсь/).click();

  const location = page.getByLabel('Ваш ведьмак в локации');
  const far = page.getByLabel('Куда-то дальше');
  const routes = page.locator('.route-planner__route');
  const actions = page.getByRole('region', { name: 'Что можно сделать здесь' });
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expect(location).toHaveValue('kaer-morhen');
  await expect(routes).toHaveCount(0);

  // «Далее →» с выбранной, но не пройденной дорогой: ведьмак на месте.
  await far.selectOption({ label: 'Венгерберг' });
  await expect(routes).toHaveCount(2);
  await expect(routes.nth(0)).toContainText('Бан Ард — вода');
  await expect(routes.nth(0)).toContainText('Венгерберг — лес');
  await expect(routes.nth(0)).toContainText('на шаг: воды, леса');
  await expect(routes.nth(1)).toContainText('на шаг: леса, леса');
  await expect(routes.nth(1)).toContainText('4 любые карты, или 2 любые карты и 2 золота');
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await expect(location).toHaveValue('kaer-morhen');
  await expect(actions).toContainText('ещё не перемещались');

  await button(page, /^Переместиться ещё/).click();
  await expect(far).toHaveValue('');
  await far.selectOption({ label: 'Венгерберг' });
  await button(page, 'Я дошёл: Венгерберг').click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await expect(location).toHaveValue('vengerberg');
  await expect(actions).toContainText('Локация «Венгерберг»');
  await expect(actions).not.toContainText('ещё не перемещались');

  await button(page, /Назад/).click();
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expect(location).toHaveValue('kaer-morhen');
  await expect(far).toHaveValue('');
  await expect(routes).toHaveCount(0);
});

// Счётчики карт и золота (openspec add-route-planner, группа 4): куда дойти этим ходом,
// очистка после перемещения («Я дошёл», сосед, «Назад», перезагрузка) и не хранятся.
const counter = (page: Page, label: string) =>
  page.getByRole('group', { name: label, exact: true }).getByRole('status');
const reach = (page: Page) => page.getByRole('region', { name: 'Куда можно дойти этим ходом' });
const places = (page: Page) => reach(page).locator('.route-planner__place .route-planner__title');
const COUNTERS = ['Карты леса', 'Карты гор', 'Карты воды', 'Карты-джокеры', 'Золото'];

async function expectEmptyCounters(page: Page) {
  for (const label of COUNTERS) await expect(counter(page, label)).toHaveText('0');
  await expect(reach(page)).toHaveCount(0);
}

test('счётчики: без ввода как раньше, куда дойти, очистка после перемещения', async ({ page }) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^2 игрока/).click();
  await button(page, /^Волк/).click();
  await button(page, 'Далее →').click();
  await button(page, /^Да, перемещаюсь/).click();

  const location = page.getByLabel('Ваш ведьмак в локации');
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expectEmptyCounters(page);
  await expect(page.locator('.move-picker__name')).toHaveText(['Хенгфорс', 'Бан Ард', 'Вызима']);

  await button(page, 'Больше: Карты леса').click();
  await button(page, 'Больше: Карты воды').click();
  await expect(counter(page, 'Карты воды')).toHaveText('1');
  await expect(places(page)).toHaveText([
    'Бан Ард',
    'Хенгфорс',
    'Вызима',
    'Бехельт Нар',
    'Венгерберг',
  ]);
  const vengerberg = reach(page).locator('.route-planner__place', { hasText: 'Венгерберг' });
  await expect(vengerberg.locator('.route-planner__steps > li')).toHaveText([
    'Бан Ард — 1 карта с символом воды',
    'Венгерберг — 1 карта с символом леса',
  ]);
  // Список только дополняет экран: соседи остаются.
  await expect(page.locator('.move-picker__name')).toHaveText(['Хенгфорс', 'Бан Ард', 'Вызима']);

  // Перезагрузка: введённое не сохраняется.
  await page.reload();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expectEmptyCounters(page);

  await button(page, 'Больше: Карты леса').click();
  await button(page, 'Больше: Карты воды').click();
  await reach(page).getByRole('button', { name: 'Я дошёл: Венгерберг' }).click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await expect(location).toHaveValue('vengerberg');

  // «Назад» и «Переместиться ещё» — снова на шаге, счётчики пусты.
  await button(page, /Назад/).click();
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expect(location).toHaveValue('kaer-morhen');
  await expectEmptyCounters(page);

  await button(page, 'Больше: Золото').click();
  await expect(reach(page)).toContainText('никуда не дойти');
  await button(page, 'Я переместился сюда: Бан Ард').click();
  await expect(location).toHaveValue('ban-ard');
  await button(page, /^Переместиться ещё/).click();
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expectEmptyCounters(page);
});

test('счётчики: ручная смена локации их не сбрасывает, к новому ходу они пусты', async ({
  page,
}) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await button(page, /^2 игрока/).click();
  await button(page, /^Волк/).click();
  await button(page, 'Далее →').click();
  await button(page, /^Да, перемещаюсь/).click();

  const location = page.getByLabel('Ваш ведьмак в локации');
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await location.selectOption({ label: 'Новиград' });
  await button(page, 'Больше: Карты воды').click();
  await expect(places(page).first()).toBeVisible();
  await expect(reach(page)).not.toContainText('Бан Ард');

  // Смена в панели, не уходя с шага: счётчик остаётся, список от новой локации.
  await location.selectOption({ label: 'Каэр Морхен' });
  await expect(counter(page, 'Карты воды')).toHaveText('1');
  await expect(places(page)).toHaveText(['Бан Ард']);

  // «Далее →» без перехода и дальше до конца хода.
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await button(page, /^Закончить фазу I/).click();
  await button(page, /^Исследование/).click();
  await doStep(page, /^Окрестности/);
  await doStep(page, /^Задание/);
  for (const title of [
    'Фаза III: сбросьте лишнее',
    'Доберите до трёх',
    'Возьмите карту из ряда',
    'Восполните ряд',
  ]) {
    await expect(heading(page)).toHaveText(title);
    await button(page, 'Далее →').click();
  }
  await expect(heading(page)).toHaveText('Ход завершён');
  await button(page, 'Мой следующий ход').click();
  await button(page, 'Далее →').click();
  await button(page, /^Да, перемещаюсь/).click();
  await expect(heading(page)).toHaveText('Перемещение в соседнюю локацию');
  await expectEmptyCounters(page);
});

// Действия локации (openspec add-movement-guide, группа 4): условия, отметки, уход и возвращение,
// новый ход. Золото не спрашивается: только кнопки-отметки.
test('действия локации: отметка, уход и возвращение, покер по школам, новый ход сбрасывает', async ({
  page,
}) => {
  await page.goto('turn/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  // 3 игрока: соперников двое, после одной партии вторая ещё доступна.
  await button(page, /^3 игрока/).click();
  await button(page, /^Волк/).click();
  await button(page, 'Далее →').click();
  await button(page, /^Да, перемещаюсь/).click();

  const actions = page.getByRole('region', { name: 'Что можно сделать здесь' });
  const raise = button(page, 'Выполнено: Повышение навыка: алхимия');
  const cat = button(page, 'Сыграли: Школа Кота');
  // «Далее →» без выбора соседа: ведьмак остался в стартовой локации, действовать нельзя (стр. 13).
  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await expect(actions).toContainText('ещё не перемещались');
  for (const option of [/^Действие локации/, /^Покер с ведьмаком/, /^Выполнить задание/]) {
    await expect(button(page, option)).toHaveCount(0);
  }
  await button(page, /^Переместиться ещё/).click();
  await button(page, 'Я переместился сюда: Бан Ард').click();
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await expect(actions).toContainText('Локация «Бан Ард»');
  await expect(actions).toContainText('Навык «алхимия» не выше уровня ведьмака');
  await expect(actions.locator('input')).toHaveCount(0);
  await expect(raise).toHaveAttribute('aria-pressed', 'false');
  await raise.click();
  await expect(raise).toHaveAttribute('aria-pressed', 'true');
  await cat.click();
  await expect(cat).toHaveAttribute('aria-pressed', 'true');

  // Уход в стартовую локацию школы: ведьмак уже перемещался, действие доступно.
  await button(page, /^Переместиться ещё/).click();
  await button(page, 'Я переместился сюда: Каэр Морхен').click();
  await expect(actions).toContainText('ваша школа (Школа Волка)');
  await expect(actions).toContainText('алхимия или специализация');
  await expect(actions).toContainText('Цена в золоте: значение навыка + 1');
  await expect(button(page, 'Выполнено: Тренировка в школе')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(cat).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Сыграли: Школа Медведя')).toHaveAttribute('aria-pressed', 'false');

  // Возвращение: действие Бан Арда уже использовано; отметки переживают перезагрузку.
  await button(page, /^Переместиться ещё/).click();
  await button(page, 'Я переместился сюда: Бан Ард').click();
  await page.reload();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(heading(page)).toHaveText('Вы в новой локации');
  await expect(raise).toHaveAttribute('aria-pressed', 'true');
  await expect(actions).toContainText('Уже выполнено в этом ходу');
  await expect(button(page, /^Действие локации/)).toHaveCount(0);

  // Покер, отмеченный «Сыграли», предупреждает в битве с ведьмаком.
  await button(page, /^Закончить фазу I/).click();
  await button(page, /^Битва/).click();
  await button(page, /^Ведьмак/).click();
  await expect(heading(page)).toHaveText('Можно напасть на ведьмака?');
  await expect(page.locator('.wizard-warning').first()).toContainText('играли в покер');
  await button(page, /^Нет — выбрать другое действие/).click();

  // Конец хода через исследование, затем новый ход.
  await button(page, /^Исследование/).click();
  await doStep(page, /^Окрестности/);
  await doStep(page, /^Задание/);
  for (const title of [
    'Фаза III: сбросьте лишнее',
    'Доберите до трёх',
    'Возьмите карту из ряда',
    'Восполните ряд',
  ]) {
    await expect(heading(page)).toHaveText(title);
    await button(page, 'Далее →').click();
  }
  await expect(heading(page)).toHaveText('Ход завершён');
  await button(page, 'Мой следующий ход').click();
  await expect(heading(page)).toHaveText('Ваш ход');

  await button(page, 'Далее →').click();
  await expect(heading(page)).toHaveText('Фаза I. Перемещаетесь?');
  await button(page, /^Да, перемещаюсь/).click();
  await button(page, 'Я переместился сюда: Вызима').click();
  await button(page, /^Переместиться ещё/).click();
  await button(page, 'Я переместился сюда: Бан Ард').click();
  await expect(raise).toHaveAttribute('aria-pressed', 'false');
  await expect(cat).toHaveAttribute('aria-pressed', 'false');
});
