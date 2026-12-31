// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { WizardIsland } from '../../src/islands/WizardIsland';
import { DEMO_WIZARD } from '../../src/data/demo-wizard';
import { LocationMapSchema } from '../../src/lib/content-schemas';
import { createSafeStorage, type SafeStorage } from '../../src/lib/safe-storage';
import { PARAMS_KEY, storageKey, type School, type WizardState } from '../../src/lib/wizard-engine';
import { WITCHER_KEY } from '../../src/lib/witcher-state';
import type { ViewNode, WizardData } from '../../src/lib/wizard-view';

afterEach(cleanup);

/** Хранилище в памяти, но «постоянное» — как рабочий localStorage. */
function memoryStorage(): SafeStorage {
  const map = new Map<string, string>();
  return createSafeStorage(() => ({
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  }));
}

/** localStorage недоступен: любое обращение бросает (приватный режим iOS, SecurityError). */
function brokenStorage(): SafeStorage {
  const fail = () => {
    throw new Error('SecurityError');
  };
  return createSafeStorage(() => ({ getItem: fail, setItem: fail, removeItem: fail }));
}

const saved = (storage: SafeStorage, graph: 'setup' | 'turn' = 'turn') =>
  JSON.parse(storage.get(storageKey(graph)) ?? 'null') as WizardState | null;

const demo: WizardData = {
  ...DEMO_WIZARD,
  rules: {
    'setup-action-row': {
      id: 'setup-action-row',
      title: 'Ряд карт действий',
      page: 6,
      summary: 'Как разложить ряд.',
      important: false,
      html: '<p>Полный текст правила</p>',
    },
    'hand-limit': {
      id: 'hand-limit',
      title: 'Максимум карт в руке',
      page: 9,
      summary: 'Не больше 7.',
      important: true,
      html: '<p>Семь</p>',
    },
  },
  components: {
    'action-card': {
      id: 'action-card',
      name: 'Карта действия',
      iconSvg: '<svg aria-hidden="true"></svg>',
      howToTell: 'Рубашка с медальоном',
    },
  },
};

// Тестовый граф из 4 узлов (подготовка): step → info → choice → end, с прогрессом.
const setupNodes: ViewNode[] = [
  {
    id: 'a',
    type: 'step',
    title: 'Поле',
    phase: 'setup',
    pages: 6,
    checklist: [{ text: 'Разложите поле' }],
    next: 'b',
  },
  { id: 'b', type: 'info', title: 'Пояснение', phase: 'setup', pages: 7, body: 'Текст', next: 'c' },
  {
    id: 'c',
    type: 'choice',
    title: 'Первый игрок',
    phase: 'setup',
    pages: 8,
    options: [
      { label: 'Выбрали', next: 'd' },
      { label: 'Ещё нет', next: 'b' },
    ],
  },
  { id: 'd', type: 'end', title: 'Готово', phase: 'setup', pages: 8, outcome: 'setup-complete' },
];
const setup: WizardData = {
  graph: 'setup',
  title: 'Подготовка',
  entry: 'a',
  nodes: setupNodes,
  progress: setupNodes.map((n) => n.id),
  rules: {},
  components: {},
};

const heading = () => screen.getByRole('heading', { level: 2 });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const backButton = () => screen.getByRole('button', { name: '← Назад' });

const pause = () => new Promise((resolve) => setTimeout(resolve, 100));

/**
 * Открывает блок и жмёт `Esc` без `act`: он выполнил бы отложенные эффекты до нажатия и скрыл
 * гонку (#131).
 */
async function openAndEscape(opener: HTMLElement, block: string) {
  // Даём пройти отложенным эффектам прошлых тестов и этого монтирования.
  await pause();
  opener.click();
  // Только микрозадачи: перерисовка прошла, отложенные до следующего кадра эффекты — ещё нет.
  for (let i = 0; i < 10 && !document.querySelector(block); i++) await Promise.resolve();
  expect(document.querySelector(block)).not.toBeNull();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await pause();
  expect(document.querySelector(block)).toBeNull();
  expect(opener.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(opener);
}

describe('<WizardIsland> на графе из 4 узлов (подготовка)', () => {
  it('проходит step → info → choice → end, показывает прогресс N/M и «стр. N»', () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    expect(heading().textContent).toBe('Поле');
    expect(screen.getByText('Подготовка 1/4')).toBeTruthy();
    expect(screen.getByText('стр. 6')).toBeTruthy();
    expect(backButton().hasAttribute('disabled')).toBe(true);

    click('Далее →');
    expect(heading().textContent).toBe('Пояснение');
    expect(screen.getByText('Текст')).toBeTruthy();
    click('Далее →');
    expect(screen.getByText('Подготовка 3/4')).toBeTruthy();
    click(/Выбрали/);
    expect(heading().textContent).toBe('Готово');
    expect((screen.getByRole('progressbar') as HTMLProgressElement).value).toBe(4);

    click('Начать подготовку заново');
    expect(heading().textContent).toBe('Поле');
    expect(backButton().hasAttribute('disabled')).toBe(true);
  });

  it('«⟲ Заново» спрашивает подтверждение; «Отмена» ничего не сбрасывает', () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    click('Далее →');
    click('⟲ Начать Заново');
    const dialog = screen.getByRole('alertdialog');
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Да, заново' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Отмена' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(heading().textContent).toBe('Пояснение');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '⟲ Начать Заново' }));

    click('⟲ Начать Заново');
    click('Да, заново');
    expect(heading().textContent).toBe('Поле');
  });
  it('Esc закрывает подтверждение, ничего не сбрасывает и возвращает фокус на «Заново» (R6.2)', () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    click('Далее →');
    click('⟲ Начать Заново');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Да, заново' }), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(heading().textContent).toBe('Пояснение');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '⟲ Начать Заново' }));
  });

  it('Esc закрывает подтверждение, даже если фокус ушёл из него (R6.2)', () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    click('Далее →');
    click('⟲ Начать Заново');
    fireEvent.keyDown(backButton(), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(heading().textContent).toBe('Пояснение');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '⟲ Начать Заново' }));
  });

  it('Esc сразу после появления подтверждения закрывает его, фокус на «Заново» (#131)', async () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    await openAndEscape(screen.getByRole('button', { name: '⟲ Начать Заново' }), '.wizard-confirm');
  });

  it('Esc не трогает страницу, пока подтверждение закрыто', () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    const before = document.activeElement;
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(document.activeElement).toBe(before);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('«Да, заново» на первом шаге: галочки сброшены, фокус на заголовке', () => {
    const storage = memoryStorage();
    render(<WizardIsland data={setup} storage={storage} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Разложите поле' }));
    click('⟲ Начать Заново');
    click('Да, заново');
    expect(heading().textContent).toBe('Поле');
    expect(document.activeElement).toBe(heading());
    expect(saved(storage, 'setup')?.checked).toEqual({});
  });

  it('клик по галочке закрывает открытое подтверждение', () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    click('⟲ Начать Заново');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Разложите поле' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('тело Markdown узла — в свёрнутом блоке «Подробнее»', () => {
    const nodes = setupNodes.map((n) =>
      n.id === 'a' ? { ...n, detailsHtml: '<p>Подробный <em>текст</em></p>' } : n,
    );
    const { container } = render(
      <WizardIsland data={{ ...setup, nodes }} storage={memoryStorage()} />,
    );
    const details = container.querySelector('details.wizard-details');
    expect(details?.querySelector('summary')?.textContent).toBe('Подробнее');
    expect(details?.hasAttribute('open')).toBe(false);
    expect(details?.innerHTML).toContain('<p>Подробный <em>текст</em></p>');
    click('Далее →');
    expect(container.querySelector('details.wizard-details')).toBeNull();
  });
});

describe('<WizardIsland>: кнопка «?» (SPEC 10.2)', () => {
  const faqLink = () => screen.getByRole('link', { name: /Частые вопросы об этой фазе/ });

  it('ведёт на /faq/?phase=<фаза узла>', () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    expect(faqLink().getAttribute('href')).toBe('/faq/?phase=setup');
  });

  it('faqPhase узла важнее phase', () => {
    const nodes = setupNodes.map((n) => (n.id === 'a' ? { ...n, faqPhase: 'battle' as const } : n));
    render(<WizardIsland data={{ ...setup, nodes }} storage={memoryStorage()} />);
    expect(faqLink().getAttribute('href')).toBe('/faq/?phase=battle');
  });
});

describe('<WizardIsland> на демо-графе (все типы узлов)', () => {
  it('choice ставит players: пункт чек-листа с showIf виден только при 4–5 игроках', () => {
    render(<WizardIsland data={demo} storage={memoryStorage()} />);
    expect(heading().textContent).toBe('Сколько игроков?');
    expect(screen.getByText('Добавляется доп. стопка монстров')).toBeTruthy();
    click(/^2 игрока/);
    expect(heading().textContent).toBe('Ряд карт действий');
    expect(screen.queryByText('Только при 4–5 игроках: доп. пункт')).toBeNull();

    fireEvent.click(backButton());
    click(/^5 игроков/);
    expect(screen.getByText('Только при 4–5 игроках: доп. пункт')).toBeTruthy();
  });

  it('step: схема поля и ссылка на /board/, компоненты, предупреждение, свёрнутые карточки правил (и из чек-листа)', () => {
    const { container } = render(<WizardIsland data={demo} storage={memoryStorage()} />);
    click(/^2 игрока/);
    expect(container.querySelector('[data-highlight="z-action-row"]')).toBeTruthy();
    expect(container.querySelector('[data-highlight="z-action-deck"]')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Подробнее о поле →' }).getAttribute('href')).toMatch(
      /\/board\/#z-action-row$/,
    );
    expect(screen.getByRole('link', { name: 'Карта действия' }).getAttribute('href')).toMatch(
      /reference\/#action-card$/,
    );
    expect(screen.getByText(/Карты стоимостью 0/)).toBeTruthy();

    const cards = container.querySelectorAll('details.rule-card');
    expect([...cards].map((d) => d.querySelector('.rule-card__title')?.textContent)).toEqual([
      'Ряд карт действий',
      'Максимум карт в руке',
    ]);
    expect([...cards].every((d) => !d.hasAttribute('open'))).toBe(true);
    expect(cards[0]?.querySelector('.rule-card__pages')?.textContent).toBe('стр. 6');
    expect(cards[0]?.innerHTML).toContain('<p>Полный текст правила</p>');
    expect(cards[1]?.classList.contains('rule-card--important')).toBe(true);
  });

  it('галочки чек-листа сохраняются и не блокируют «Далее»', () => {
    const storage = memoryStorage();
    render(<WizardIsland data={demo} storage={storage} />);
    click(/^2 игрока/);
    const box = screen.getByRole('checkbox', { name: 'Разложите ряд из 6 карт' });
    fireEvent.click(box);
    expect((box as HTMLInputElement).checked).toBe(true);
    expect(saved(storage)?.checked).toEqual({ 'd-table': [1] });
    click('Далее →');
    expect(heading().textContent).toBe('Будет битва?');
  });

  it('question «Да» ставит флаг, «Назад» восстанавливает флаги на момент входа в узел', () => {
    const storage = memoryStorage();
    render(<WizardIsland data={demo} storage={storage} />);
    click(/^2 игрока/);
    click('Далее →');
    expect(screen.getByText('Вы выбрали битву в фазе II?')).toBeTruthy();
    click(/^Да/);
    expect(saved(storage)?.flags).toEqual({ fought: true });

    fireEvent.click(backButton());
    expect(heading().textContent).toBe('Будет битва?');
    expect(saved(storage)?.flags).toEqual({});
  });

  it('loop: счётчик «Ход N» и «Ходит: …», новая итерация — чистый чек-лист, фокус, объявление', () => {
    const { container } = render(<WizardIsland data={demo} storage={memoryStorage()} />);
    click(/^2 игрока/);
    click('Далее →');
    click(/^Да/);
    expect(screen.getByText('Ход 1')).toBeTruthy();
    expect(screen.getByText('Ходит: вы')).toBeTruthy();
    const box = () =>
      screen.getByRole('checkbox', { name: 'Сыграйте комбинацию' }) as HTMLInputElement;
    fireEvent.click(box());
    click(/Следующий ход/);
    expect(screen.getByText('Ход 2')).toBeTruthy();
    expect(box().checked).toBe(false);
    expect(document.activeElement).toBe(heading());
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe('Шаг: Битва, ход 2');
    fireEvent.click(backButton());
    expect(screen.getByText('Ход 1')).toBeTruthy();
    click(/Битва окончена/);
    expect(heading().textContent).toBe('Итоги');
    expect(screen.getByText('Второй абзац.')).toBeTruthy();
  });

  it('end «Ход завершён» → «Мой следующий ход»: в resetTo, параметры сохранены, флаги сброшены', () => {
    const storage = memoryStorage();
    render(<WizardIsland data={demo} storage={storage} />);
    click(/^3 игрока/);
    click('Далее →');
    click(/^Да/);
    click(/Битва окончена/);
    click('Далее →');
    expect(screen.getByText(/Передайте ход/)).toBeTruthy();
    click('Мой следующий ход');
    expect(heading().textContent).toBe('Будет битва?');
    expect(saved(storage)).toMatchObject({ params: { players: 3 }, flags: {}, history: [] });
    expect(JSON.parse(storage.get(PARAMS_KEY) ?? '{}')).toEqual({ players: 3 });
  });
});

describe('<WizardIsland>: сохранение, хранилище, доступность', () => {
  it('перезагрузка (новый монтаж с тем же хранилищем) сохраняет шаг, «Назад» и отметки', () => {
    const storage = memoryStorage();
    const first = render(<WizardIsland data={demo} storage={storage} />);
    click(/^4 игрока/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Разложите ряд из 6 карт' }));
    click('Далее →');
    first.unmount();

    render(<WizardIsland data={demo} storage={storage} />);
    expect(heading().textContent).toBe('Будет битва?');
    fireEvent.click(backButton());
    expect(heading().textContent).toBe('Ряд карт действий');
    expect(
      (screen.getByRole('checkbox', { name: 'Разложите ряд из 6 карт' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(screen.getByText('Только при 4–5 игроках: доп. пункт')).toBeTruthy();
  });

  it('без localStorage: баннер «прогресс не сохранится», wizard работает в памяти', () => {
    render(<WizardIsland data={demo} storage={brokenStorage()} />);
    expect(screen.getByRole('status').textContent).toMatch(/Прогресс не сохранится/);
    click(/^2 игрока/);
    click('Далее →');
    click(/^Да/);
    expect(heading().textContent).toBe('Битва');
    fireEvent.click(backButton());
    expect(heading().textContent).toBe('Будет битва?');
  });

  it('с рабочим хранилищем баннера нет', () => {
    render(<WizardIsland data={demo} storage={memoryStorage()} />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('по умолчанию берёт localStorage окружения', () => {
    localStorage.clear();
    const first = render(<WizardIsland data={demo} />);
    click(/^2 игрока/);
    first.unmount();
    expect(JSON.parse(localStorage.getItem(storageKey('turn')) ?? '{}').current).toBe('d-table');
    render(<WizardIsland data={demo} />);
    expect(heading().textContent).toBe('Ряд карт действий');
    localStorage.clear();
  });

  it('фокус на заголовке нового узла и объявление через aria-live (SPEC 6.7)', () => {
    const { container } = render(<WizardIsland data={demo} storage={memoryStorage()} />);
    const live = container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe('');
    expect(document.activeElement).not.toBe(heading());

    click(/^2 игрока/);
    expect(heading().getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(heading());
    expect(live?.textContent).toBe('Шаг: Ряд карт действий');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Разложите ряд из 6 карт' }));
    expect(live?.textContent).toBe('Шаг: Ряд карт действий');
  });

  it('восстановление после перезагрузки не уводит фокус', () => {
    const storage = memoryStorage();
    const first = render(<WizardIsland data={demo} storage={storage} />);
    click(/^2 игрока/);
    first.unmount();
    render(<WizardIsland data={demo} storage={storage} />);
    expect(heading().textContent).toBe('Ряд карт действий');
    expect(document.activeElement).not.toBe(heading());
    const live = document.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe('');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Разложите ряд из 6 карт' }));
    expect(live?.textContent).toBe('');
  });

  it('варианты — кнопки, чек-лист — нативные чекбоксы', () => {
    render(<WizardIsland data={demo} storage={memoryStorage()} />);
    expect(screen.getAllByRole('button', { name: /игрок/ })).toHaveLength(4);
    click(/^2 игрока/);
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  });
});

// R6.0: страницу могут перезагрузить сразу после клика, не дожидаясь отрисовки кадра.
// Таймеры и requestAnimationFrame заморожены, клики — нативные (fireEvent оборачивает их
// в act(), который сам выполняет отложенные эффекты и скрыл бы сбой).
describe('<WizardIsland>: перезагрузка сразу после действия (R6.0)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    // Очередь эффектов Preact общая на модуль — её надо опустошить до возврата таймеров.
    vi.runAllTimers();
    vi.useRealTimers();
  });

  const box = () =>
    screen.getByRole('checkbox', { name: 'Разложите ряд из 6 карт' }) as HTMLInputElement;

  /** Клик и только микрозадачи: Preact успевает перерисовать, но не нарисовать кадр. */
  async function tap(element: HTMLElement) {
    element.click();
    await Promise.resolve();
  }

  /** Старая страница исчезает вместе с таймерами; новая видит только то, что уже в хранилище. */
  function reload(storage: SafeStorage) {
    const copy = memoryStorage();
    for (const key of [storageKey('turn'), PARAMS_KEY]) {
      const value = storage.get(key);
      if (value !== null) copy.set(key, value);
    }
    cleanup();
    render(<WizardIsland data={demo} storage={copy} />);
  }

  /** Монтаж с уже выполненными эффектами, затем — шаг с чек-листом. */
  async function openChecklist() {
    const storage = memoryStorage();
    render(<WizardIsland data={demo} storage={storage} />);
    await tap(screen.getByRole('button', { name: /^2 игрока/ }));
    expect(heading().textContent).toBe('Ряд карт действий');
    vi.runAllTimers();
    return storage;
  }

  it('отметка чек-листа восстанавливается', async () => {
    const storage = await openChecklist();
    await tap(box());
    reload(storage);
    expect(heading().textContent).toBe('Ряд карт действий');
    expect(box().checked).toBe(true);
  });

  it('переход на следующий шаг восстанавливается', async () => {
    const storage = await openChecklist();
    await tap(screen.getByRole('button', { name: 'Далее →' }));
    reload(storage);
    expect(heading().textContent).toBe('Будет битва?');
  });

  it('выбор параметра партии восстанавливается вместе с общим ключом параметров', async () => {
    const storage = memoryStorage();
    render(<WizardIsland data={demo} storage={storage} />);
    await tap(screen.getByRole('button', { name: /^5 игроков/ }));
    reload(storage);
    expect(heading().textContent).toBe('Ряд карт действий');
    expect(JSON.parse(storage.get(PARAMS_KEY) ?? '{}')).toEqual({ players: 5 });
  });

  it('сбой записи при действии сразу показывает баннер, wizard работает дальше', async () => {
    let full = false;
    const map = new Map<string, string>();
    const storage = createSafeStorage(() => ({
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        if (full) throw new Error('QuotaExceededError');
        map.set(k, v);
      },
      removeItem: (k) => void map.delete(k),
    }));
    render(<WizardIsland data={demo} storage={storage} />);
    full = true;
    await tap(screen.getByRole('button', { name: /^2 игрока/ }));
    await Promise.resolve();
    expect(screen.getByRole('status').textContent).toMatch(/Прогресс не сохранится/);
    expect(heading().textContent).toBe('Ряд карт действий');
  });
});

describe('<WizardIsland> графа хода: школа и параметры партии (R3.1)', () => {
  const turnNodes: ViewNode[] = [
    {
      id: 't-params',
      type: 'choice',
      title: 'Сколько игроков?',
      phase: 'general',
      pages: 9,
      showIf: { missingParam: 'players' },
      options: [
        { label: '2 игрока', next: 't-school', setParam: { key: 'players', value: 2 } },
        { label: '4 игрока', next: 't-school', setParam: { key: 'players', value: 4 } },
      ],
    },
    {
      id: 't-school',
      type: 'choice',
      title: 'Ваша школа?',
      phase: 'general',
      pages: 34,
      showIf: { missingParam: 'school' },
      options: [
        { label: 'Медведь', next: 't-start', setParam: { key: 'school', value: 'bear' } },
        { label: 'Кот', next: 't-start', setParam: { key: 'school', value: 'cat' } },
      ],
    },
    { id: 't-start', type: 'info', title: 'Ваш ход', phase: 'general', pages: 12, next: 'p3' },
    { id: 'p3', type: 'info', title: 'Фаза III', phase: 'phase3', pages: 18, next: 'end' },
    {
      id: 'end',
      type: 'end',
      title: 'Ход завершён',
      phase: 'phase3',
      pages: 12,
      outcome: 'turn-complete',
      resetTo: 't-start',
    },
  ];
  const school = (id: 'bear' | 'cat', name: string, specialization: string) => ({
    id,
    name,
    specialization,
    timing: `Когда срабатывает ${specialization}`,
    effect: `Эффект ${specialization}`,
    page: 34,
    color: '#3d6fb6',
  });
  const turn: WizardData = {
    graph: 'turn',
    title: 'Ход',
    entry: 't-params',
    nodes: turnNodes,
    rules: {},
    components: {},
    schools: {
      bear: school('bear', 'Школа Медведя', 'Доспехи'),
      cat: school('cat', 'Школа Кота', 'Прыть'),
    },
  };
  const badge = () => document.querySelector('details.school-badge');
  const menuButton = () => screen.getByRole('button', { name: /Параметры партии/ });
  const openMenu = () => fireEvent.click(menuButton());

  it('пустые params: оба вопроса, затем бейдж школы виден на каждом шаге', () => {
    render(<WizardIsland data={turn} storage={memoryStorage()} />);
    expect(heading().textContent).toBe('Сколько игроков?');
    expect(badge()).toBeNull();
    click(/^4 игрока/);
    expect(heading().textContent).toBe('Ваша школа?');
    click(/^Медведь/);
    expect(heading().textContent).toBe('Ваш ход');
    for (const title of ['Ваш ход', 'Фаза III', 'Ход завершён']) {
      expect(heading().textContent).toBe(title);
      expect(badge()?.textContent).toContain('Школа Медведя');
      expect(badge()?.textContent).toContain('Доспехи');
      if (title !== 'Ход завершён') click('Далее →');
    }
  });

  it('бейдж раскрывается: условие, эффект, «только текущий уровень», страница', () => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 2, school: 'cat' }));
    render(<WizardIsland data={turn} storage={storage} />);
    expect(heading().textContent).toBe('Ваш ход');
    const details = badge() as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('Когда срабатывает Прыть');
    expect(details.textContent).toContain('Эффект Прыть');
    expect(details.textContent).toMatch(/только эффект текущего уровня/);
    expect(details.textContent).toContain('стр. 34');
  });

  it('заданные params (из подготовки) — сразу «Ваш ход»', () => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 4, school: 'bear' }));
    render(<WizardIsland data={turn} storage={storage} />);
    expect(heading().textContent).toBe('Ваш ход');
    expect(backButton().hasAttribute('disabled')).toBe(true);
  });

  it('меню: «Сменить школу» спрашивает школу заново, число игроков сохраняется', () => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 4, school: 'bear' }));
    render(<WizardIsland data={turn} storage={storage} />);
    click('Далее →');
    expect(heading().textContent).toBe('Фаза III');

    expect(screen.queryByRole('button', { name: 'Сменить школу' })).toBeNull();
    openMenu();
    click('Сменить школу');
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Сменить школу' })).toBeNull();
    expect(heading().textContent).toBe('Ваша школа?');
    expect(badge()).toBeNull();
    expect(saved(storage)?.params).toEqual({ players: 4 });
    expect(document.activeElement).toBe(heading());

    click(/^Кот/);
    expect(heading().textContent).toBe('Ваш ход');
    expect(badge()?.textContent).toContain('Школа Кота');
    expect(JSON.parse(storage.get(PARAMS_KEY) ?? '{}')).toEqual({ players: 4, school: 'cat' });
  });

  it('меню: «Сменить число игроков» показывает текущее и спрашивает только его', () => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 4, school: 'bear' }));
    render(<WizardIsland data={turn} storage={storage} />);
    openMenu();
    click('Сменить число игроков (сейчас 4)');
    expect(heading().textContent).toBe('Сколько игроков?');
    click(/^2 игрока/);
    expect(heading().textContent).toBe('Ваш ход');
    expect(saved(storage)?.params).toEqual({ players: 2, school: 'bear' });
  });

  it('Esc закрывает меню и возвращает фокус на «Параметры партии»; без меню Esc ничего не делает (R6.2)', () => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 4, school: 'bear' }));
    render(<WizardIsland data={turn} storage={storage} />);
    fireEvent.keyDown(menuButton(), { key: 'Escape' });
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');

    openMenu();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Сменить школу' }), { key: 'Escape' });
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Сменить школу' })).toBeNull();
    expect(document.activeElement).toBe(menuButton());
    expect(heading().textContent).toBe('Ваш ход');
    expect(saved(storage)?.params).toEqual({ players: 4, school: 'bear' });
  });

  it('Esc закрывает меню, даже если фокус ушёл из него; меню и подтверждение не открыты вместе (R6.2)', () => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 4, school: 'bear' }));
    render(<WizardIsland data={turn} storage={storage} />);
    openMenu();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menuButton());

    openMenu();
    click(/Заново/);
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    openMenu();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');
  });

  it('Esc сразу после появления меню закрывает его, фокус на «Параметры партии» (#131)', async () => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 4, school: 'bear' }));
    render(<WizardIsland data={turn} storage={storage} />);
    await openAndEscape(menuButton(), '#wizard-menu-panel');
  });

  it('меню есть только у хода; пункт для незаданного параметра недоступен', () => {
    render(<WizardIsland data={turn} storage={memoryStorage()} />);
    openMenu();
    expect(screen.getByRole('button', { name: 'Сменить школу' }).hasAttribute('disabled')).toBe(
      true,
    );
    cleanup();
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    expect(screen.queryByRole('button', { name: /Параметры партии/ })).toBeNull();
  });
  it('«Не забудь» и «Сейчас не мой ход»: на каждом шаге хода, пометка по фазе узла (R3.4)', () => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 2, school: 'bear' }));
    const reminders = [
      {
        id: 'r1',
        text: 'Помни о фазе III',
        page: 18,
        phases: ['phase3' as const],
        rule: { id: 'phase3-draw', title: 'Добор' },
      },
    ];
    render(<WizardIsland data={{ ...turn, reminders }} storage={storage} />);
    for (const title of ['Ваш ход', 'Фаза III']) {
      expect(heading().textContent).toBe(title);
      const link = screen.getByRole('link', { name: 'Сейчас не мой ход →' });
      expect(link.getAttribute('href')).toMatch(/turn\/not-my-turn\/$/);
      fireEvent.click(screen.getByRole('button', { name: /Не забудь/ }));
      expect(document.querySelector('dialog')!.open).toBe(true);
      expect(document.querySelectorAll('.reminder--now')).toHaveLength(
        title === 'Фаза III' ? 1 : 0,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
      click('Далее →');
    }
  });

  it('у подготовки нет «Не забудь» и ссылки «Не мой ход»', () => {
    render(<WizardIsland data={setup} storage={memoryStorage()} />);
    expect(screen.queryByRole('button', { name: /Не забудь/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /не мой ход/ })).toBeNull();
  });

  describe('панель локации ведьмака (add-witcher-state)', () => {
    // Настоящая карта Континента: локации школ — из неё.
    const map = LocationMapSchema.parse(
      parseYaml(
        // В happy-dom `import.meta.url` не file-URL: путь от корня проекта (vitest запускается из него).
        readFileSync(resolve('src/content/map/continent.yaml'), 'utf8'),
      ),
    );
    const tracked: WizardData = { ...turn, map };
    const select = () =>
      screen.getByRole('combobox', { name: 'Ваш ведьмак в локации' }) as HTMLSelectElement;
    const shown = () => {
      const { value, options } = select();
      return [...options].find((o) => o.value === value)?.textContent;
    };
    const pick = (name: string) => {
      const option = [...select().options].find((o) => o.textContent === name);
      fireEvent.change(select(), { target: { value: option?.value } });
    };
    const savedWitcher = (storage: SafeStorage) =>
      JSON.parse(storage.get(WITCHER_KEY) ?? 'null') as unknown;
    const withSchool = (school: School, players = 2) => {
      const storage = memoryStorage();
      storage.set(PARAMS_KEY, JSON.stringify({ players, school }));
      return storage;
    };

    it.each<[School, string]>([
      ['wolf', 'Каэр Морхен'],
      ['griffin', 'Каэр Серен'],
      ['bear', 'Хаэрн Кадух'],
      ['cat', 'Стигга'],
      ['viper', 'Гортур Гваэд'],
    ])('без сохранённой локации ведьмак школы %s — в локации «%s»', (school, name) => {
      render(<WizardIsland data={tracked} storage={withSchool(school)} />);
      expect(heading().textContent).toBe('Ваш ход');
      expect(shown()).toBe(name);
      click('Далее →');
      expect(shown()).toBe(name);
    });

    it('до выбора школы и без карты панели нет', () => {
      render(<WizardIsland data={tracked} storage={memoryStorage()} />);
      expect(screen.queryByRole('combobox')).toBeNull();
      click(/^2 игрока/);
      click(/^Медведь/);
      expect(shown()).toBe('Хаэрн Кадух');
      cleanup();
      render(<WizardIsland data={turn} storage={withSchool('bear')} />);
      expect(heading().textContent).toBe('Ваш ход');
      expect(screen.queryByRole('combobox')).toBeNull();
    });

    it('в списке все локации карты по алфавиту', () => {
      render(<WizardIsland data={tracked} storage={withSchool('bear')} />);
      const names = [...select().options].map((o) => o.textContent ?? '');
      expect(names).toHaveLength(map.length);
      expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b, 'ru')));
    });

    it('ручной выбор сохраняется после перезагрузки и следующего хода, «Назад» его отменяет', () => {
      const storage = withSchool('bear');
      render(<WizardIsland data={tracked} storage={storage} />);
      click('Далее →');
      expect(heading().textContent).toBe('Фаза III');
      pick('Новиград');
      expect(shown()).toBe('Новиград');
      expect(savedWitcher(storage)).toEqual({ v: 1, location: 'novigrad' });

      cleanup();
      render(<WizardIsland data={tracked} storage={storage} />);
      expect(heading().textContent).toBe('Фаза III');
      expect(shown()).toBe('Новиград');

      fireEvent.click(backButton());
      expect(heading().textContent).toBe('Ваш ход');
      expect(shown()).toBe('Хаэрн Кадух');
      expect(savedWitcher(storage)).toEqual({ v: 1, location: 'haern-caduch' });

      click('Далее →');
      pick('Новиград');
      click('Далее →');
      click('Мой следующий ход');
      expect(heading().textContent).toBe('Ваш ход');
      expect(shown()).toBe('Новиград');
    });

    it('ручная правка на первом шаге после выбора школы: «Назад» возвращает локацию школы', () => {
      const storage = memoryStorage();
      render(<WizardIsland data={tracked} storage={storage} />);
      click(/^2 игрока/);
      click(/^Медведь/);
      expect(heading().textContent).toBe('Ваш ход');
      pick('Новиград');
      expect(shown()).toBe('Новиград');

      fireEvent.click(backButton());
      expect(shown()).toBe('Хаэрн Кадух');
      expect(savedWitcher(storage)).toEqual({ v: 1, location: 'haern-caduch' });
      click(/^Медведь/);
      expect(heading().textContent).toBe('Ваш ход');
      expect(shown()).toBe('Хаэрн Кадух');

      // Снимок переживает перезагрузку.
      pick('Новиград');
      cleanup();
      render(<WizardIsland data={tracked} storage={storage} />);
      expect(shown()).toBe('Новиград');
      fireEvent.click(backButton());
      expect(shown()).toBe('Хаэрн Кадух');
    });

    it('«Назад» к вопросу о школе и другая школа: ведьмак в локации новой школы', () => {
      render(<WizardIsland data={tracked} storage={memoryStorage()} />);
      click(/^2 игрока/);
      click(/^Медведь/);
      expect(shown()).toBe('Хаэрн Кадух');
      fireEvent.click(backButton());
      click(/^Кот/);
      expect(shown()).toBe('Стигга');
    });

    it('повторный выбор той же школы после смены: локация новой школы, а не прежней', () => {
      const storage = memoryStorage();
      render(<WizardIsland data={tracked} storage={storage} />);
      click(/^2 игрока/);
      click(/^Медведь/);
      fireEvent.click(backButton());
      click(/^Кот/);
      expect(shown()).toBe('Стигга');
      fireEvent.click(backButton());
      expect(shown()).toBe('Стигга');
      expect(savedWitcher(storage)).toEqual({ v: 1, location: 'stygga' });
      click(/^Кот/);
      expect(heading().textContent).toBe('Ваш ход');
      expect(shown()).toBe('Стигга');
    });

    it('«Назад» на шаги до выбора школы отменяет ручную правку', () => {
      render(<WizardIsland data={tracked} storage={memoryStorage()} />);
      click(/^2 игрока/);
      click(/^Медведь/);
      fireEvent.click(backButton());
      pick('Новиград');

      fireEvent.click(backButton());
      expect(shown()).toBe('Хаэрн Кадух');
    });

    it('после смены школы на ранних шагах тоже локация новой школы', () => {
      render(<WizardIsland data={tracked} storage={memoryStorage()} />);
      click(/^2 игрока/);
      click(/^Медведь/);
      fireEvent.click(backButton());
      click(/^Кот/);

      fireEvent.click(backButton());
      fireEvent.click(backButton());
      expect(shown()).toBe('Стигга');
    });

    it('выбранная вручную локация не меняется при смене школы через меню', () => {
      render(<WizardIsland data={tracked} storage={withSchool('bear')} />);
      pick('Новиград');
      openMenu();
      click('Сменить школу');
      click(/^Кот/);
      expect(shown()).toBe('Новиград');
    });

    it('новая партия удаляет локацию: снова локация школы', () => {
      const storage = withSchool('bear');
      render(<WizardIsland data={tracked} storage={storage} />);
      pick('Новиград');
      cleanup();
      const won: WizardData = {
        ...tracked,
        nodes: tracked.nodes.map((n) =>
          n.id === 'end' ? { ...n, outcome: 'game-won' as const } : n,
        ),
      };
      render(<WizardIsland data={won} storage={storage} />);
      click('Далее →');
      click('Далее →');
      click('Новая партия');
      expect(storage.get(WITCHER_KEY)).toBeNull();
      click(/^2 игрока/);
      click(/^Медведь/);
      expect(shown()).toBe('Хаэрн Кадух');
    });

    it('без localStorage: предупреждение в панели, выбор помнится в памяти', () => {
      render(<WizardIsland data={tracked} storage={brokenStorage()} />);
      expect(screen.queryByRole('combobox')).toBeNull();
      click(/^2 игрока/);
      click(/^Кот/);
      expect(shown()).toBe('Стигга');
      expect(screen.getByText(/Локация не сохранится после перезагрузки/)).toBeTruthy();
      pick('Новиград');
      click('Далее →');
      expect(shown()).toBe('Новиград');
    });

    it('с рабочим хранилищем предупреждения о локации нет', () => {
      render(<WizardIsland data={tracked} storage={withSchool('cat')} />);
      expect(screen.queryByText(/Локация не сохранится/)).toBeNull();
    });

    describe('«Я переместился сюда» (add-movement-guide, группа 3)', () => {
      const moveNodes: ViewNode[] = [
        ...turnNodes.filter((n) => n.id !== 't-start'),
        { id: 't-start', type: 'info', title: 'Ваш ход', phase: 'general', pages: 12, next: 'mv' },
        {
          id: 'mv',
          type: 'step',
          title: 'Перемещение в соседнюю локацию',
          phase: 'phase1',
          pages: 12,
          widget: 'move-picker',
          checklist: [{ text: 'Сбросьте карты' }],
          next: 'arrived',
        },
        {
          id: 'arrived',
          type: 'choice',
          title: 'Вы в новой локации',
          phase: 'phase1',
          pages: 13,
          options: [
            { label: 'Переместиться ещё', next: 'mv', set: { moved: true } },
            { label: 'Закончить фазу I', next: 'p3' },
          ],
        },
      ];
      const moving: WizardData = { ...tracked, nodes: moveNodes };
      const neighborNames = () =>
        screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

      it('локация становится текущей, открывается следующий шаг; соседи — от новой локации', () => {
        const storage = withSchool('wolf');
        render(<WizardIsland data={moving} storage={storage} />);
        click('Далее →');
        expect(heading().textContent).toBe('Перемещение в соседнюю локацию');
        expect(neighborNames()).toEqual(['Хенгфорс', 'Бан Ард', 'Вызима']);

        click('Я переместился сюда: Бан Ард');
        expect(heading().textContent).toBe('Вы в новой локации');
        expect(shown()).toBe('Бан Ард');
        expect(savedWitcher(storage)).toEqual({ v: 1, location: 'ban-ard' });
        expect(document.activeElement).toBe(heading());

        click(/^Переместиться ещё/);
        expect(neighborNames()).toEqual(['Бехельт Нар', 'Каэр Морхен', 'Вызима', 'Венгерберг']);
        click('Я переместился сюда: Венгерберг');
        expect(shown()).toBe('Венгерберг');
      });

      it('«Назад» после перехода возвращает прежнюю локацию', () => {
        const storage = withSchool('wolf');
        render(<WizardIsland data={moving} storage={storage} />);
        click('Далее →');
        click('Я переместился сюда: Бан Ард');
        click(/^Переместиться ещё/);
        click('Я переместился сюда: Вызима');
        expect(shown()).toBe('Вызима');

        fireEvent.click(backButton());
        expect(heading().textContent).toBe('Перемещение в соседнюю локацию');
        expect(shown()).toBe('Бан Ард');
        fireEvent.click(backButton());
        fireEvent.click(backButton());
        expect(heading().textContent).toBe('Перемещение в соседнюю локацию');
        expect(shown()).toBe('Каэр Морхен');
        expect(neighborNames()).toEqual(['Хенгфорс', 'Бан Ард', 'Вызима']);
        expect(savedWitcher(storage)).toEqual({ v: 1, location: 'kaer-morhen' });
      });

      it('«Далее →» на шаге перемещения не меняет локацию', () => {
        render(<WizardIsland data={moving} storage={withSchool('wolf')} />);
        click('Далее →');
        click('Далее →');
        expect(heading().textContent).toBe('Вы в новой локации');
        expect(shown()).toBe('Каэр Морхен');
      });

      it('без карты шаг перемещения без соседей', () => {
        render(<WizardIsland data={{ ...moving, map: undefined }} storage={withSchool('wolf')} />);
        click('Далее →');
        expect(heading().textContent).toBe('Перемещение в соседнюю локацию');
        expect(screen.queryByRole('region', { name: 'Куда перейти' })).toBeNull();
        expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
      });
    });

    describe('действия локации на «Вы в новой локации» (add-movement-guide, группа 4)', () => {
      const battleWitcher = parseYaml(
        readFileSync(resolve('src/content/turn/battle-witcher.yaml'), 'utf8'),
      ) as { nodes: ViewNode[] };
      const bwAlerts = battleWitcher.nodes.find((n) => n.id === 'bw-check')!.alerts;
      const actionNodes: ViewNode[] = [
        ...turnNodes.filter((n) => n.id !== 't-start'),
        { id: 't-start', type: 'info', title: 'Ваш ход', phase: 'general', pages: 12, next: 'q' },
        {
          id: 'q',
          type: 'choice',
          title: 'Перемещаетесь?',
          phase: 'phase1',
          pages: 12,
          options: [
            { label: 'Да, перемещаюсь', next: 'mv', set: { moved: true } },
            { label: 'Нет', next: 'p3' },
          ],
        },
        {
          id: 'mv',
          type: 'step',
          title: 'Перемещение в соседнюю локацию',
          phase: 'phase1',
          pages: 12,
          widget: 'move-picker',
          checklist: [{ text: 'Сбросьте карты' }],
          next: 'arrived',
        },
        {
          id: 'arrived',
          type: 'choice',
          title: 'Вы в новой локации',
          phase: 'phase1',
          pages: 13,
          widget: 'location-actions',
          options: [
            { label: 'Действие локации', next: 'p1-loc-action' },
            { label: 'Покер с ведьмаком', next: 'p1-poker-check' },
            { label: 'Выполнить задание', next: 'p1-quest' },
            { label: 'Переместиться ещё', next: 'mv', set: { moved: true } },
            { label: 'Битва с ведьмаком', next: 'bw-check' },
            { label: 'Закончить фазу I', next: 'p3' },
          ],
        },
        {
          id: 'p1-loc-action',
          type: 'choice',
          title: 'Какой символ действия под локацией?',
          phase: 'phase1',
          pages: [35, 36],
          options: [
            { label: 'Повышение навыка', next: 'la-skill' },
            { label: 'Тренировка в школе', next: 'la-school' },
          ],
        },
        ...(
          [
            ['la-skill', 'Повышение навыка', 'skill-raise'],
            ['la-school', 'Тренировка в школе', 'school-training'],
          ] as const
        ).map(([id, title, locationAction]): ViewNode => ({
          id,
          type: 'step',
          title,
          phase: 'phase1',
          pages: 35,
          locationAction,
          checklist: [{ text: 'Действие этой локации — 1 раз за ход' }],
          next: 'arrived',
        })),
        ...(
          [
            ['p1-poker-check', 'Покер с ведьмаком'],
            ['p1-quest', 'Выполнение задания'],
          ] as const
        ).map(([id, title]): ViewNode => ({
          id,
          type: 'step',
          title,
          phase: 'phase1',
          pages: 13,
          checklist: [{ text: 'Сделайте это' }],
          next: 'arrived',
        })),
        {
          // Предупреждение — из настоящего узла bw-check (battle-witcher.yaml).
          id: 'bw-check',
          type: 'question',
          title: 'Можно напасть на ведьмака?',
          phase: 'battle',
          pages: [15, 20],
          alerts: bwAlerts,
          question: 'Нападаете?',
          yes: { label: 'Да — нападаю', next: 'p3' },
          no: { label: 'Нет', next: 'arrived' },
        },
      ];
      const acting: WizardData = {
        ...tracked,
        nodes: actionNodes,
        actionTitles: {
          'school-training': 'Тренировка в школе',
          'skill-raise': 'Повышение навыка',
          'gold-row': 'Золото и чистка ряда',
        },
        actionPages: { 'school-training': 36, 'skill-raise': 35 },
      };
      const pressed = (name: string) =>
        screen.getByRole('button', { name }).getAttribute('aria-pressed');
      const goTo = (name: string) => click(`Я переместился сюда: ${name}`);
      const savedFlags = (storage: SafeStorage) => (saved(storage) as WizardState).flags;

      it('действие текущей локации; после отметки, ухода и возвращения — использовано', () => {
        const storage = withSchool('wolf');
        render(<WizardIsland data={acting} storage={storage} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Бан Ард');
        expect(heading().textContent).toBe('Вы в новой локации');
        const region = within(screen.getByRole('region', { name: 'Что можно сделать здесь' }));
        expect(region.getByText(/Локация «Бан Ард»/)).toBeTruthy();
        expect(pressed('Выполнено: Повышение навыка: алхимия')).toBe('false');

        click('Выполнено: Повышение навыка: алхимия');
        expect(pressed('Выполнено: Повышение навыка: алхимия')).toBe('true');
        expect(heading().textContent).toBe('Вы в новой локации');
        expect(savedFlags(storage)).toMatchObject({ moved: true, 'used:ban-ard': true });

        // Уход в стартовую локацию: ведьмак переместился, значит действовать в ней можно.
        click(/^Переместиться ещё/);
        goTo('Каэр Морхен');
        expect(screen.queryByText(/ещё не перемещались/)).toBeNull();
        expect(pressed('Выполнено: Тренировка в школе')).toBe('false');
        expect(screen.getByText(/ваша школа/)).toBeTruthy();

        click(/^Переместиться ещё/);
        goTo('Бан Ард');
        expect(pressed('Выполнено: Повышение навыка: алхимия')).toBe('true');
        expect(screen.getByText('Уже выполнено в этом ходу')).toBeTruthy();
      });

      describe('«Я дошёл» по дороге (add-route-planner, группа 3)', () => {
        const far = () =>
          screen.getByRole('combobox', { name: 'Куда-то дальше' }) as HTMLSelectElement;
        const chooseFar = (id: string) => fireEvent.change(far(), { target: { value: id } });

        it('конечная локация текущая, ведьмак переместился, «Назад» возвращает всё как было', () => {
          const storage = withSchool('wolf');
          render(<WizardIsland data={acting} storage={storage} />);
          click('Далее →');
          click(/^Да, перемещаюсь/);
          const before = savedFlags(storage);
          chooseFar('vengerberg');
          click('Я дошёл: Венгерберг');

          expect(heading().textContent).toBe('Вы в новой локации');
          expect(shown()).toBe('Венгерберг');
          expect(savedWitcher(storage)).toEqual({ v: 1, location: 'vengerberg' });
          expect(savedFlags(storage)).toMatchObject({ relocated: true });
          // Действия по пути (Бан Ард или Вызима) не предлагаются и не отмечены.
          const region = within(screen.getByRole('region', { name: 'Что можно сделать здесь' }));
          expect(region.getByText(/Локация «Венгерберг»/)).toBeTruthy();
          expect(screen.queryByText(/ещё не перемещались/)).toBeNull();
          expect(Object.keys(savedFlags(storage)).filter((k) => k.startsWith('used:'))).toEqual([]);

          fireEvent.click(backButton());
          expect(heading().textContent).toBe('Перемещение в соседнюю локацию');
          expect(shown()).toBe('Каэр Морхен');
          expect(savedFlags(storage)).toEqual(before);
          expect(far().value).toBe('');
          click('Далее →');
          expect(screen.getByText(/ещё не перемещались/)).toBeTruthy();
        });

        it('«Далее →» после выбора дальней локации без «Я дошёл» локацию не меняет', () => {
          const storage = withSchool('wolf');
          render(<WizardIsland data={acting} storage={storage} />);
          click('Далее →');
          click(/^Да, перемещаюсь/);
          chooseFar('vengerberg');
          click('Далее →');
          expect(heading().textContent).toBe('Вы в новой локации');
          expect(shown()).toBe('Каэр Морхен');
          expect(savedFlags(storage)).not.toHaveProperty('relocated');
          expect(screen.getByText(/ещё не перемещались/)).toBeTruthy();
        });

        it('ручная смена локации в панели сбрасывает выбор и строит список от новой', () => {
          render(<WizardIsland data={acting} storage={withSchool('wolf')} />);
          click('Далее →');
          click(/^Да, перемещаюсь/);
          chooseFar('ban-ard');
          expect(screen.getByRole('button', { name: 'Я дошёл: Бан Ард' })).toBeTruthy();
          pick('Бан Ард');
          expect(far().value).toBe('');
          expect(screen.queryByRole('button', { name: /^Я дошёл/ })).toBeNull();
          const options = [...far().options].map((o) => o.textContent);
          expect(options).toContain('Каэр Морхен');
          expect(options).not.toContain('Бан Ард');
        });

        it('после «Я дошёл» и «Переместиться ещё» выбор пуст', () => {
          render(<WizardIsland data={acting} storage={withSchool('wolf')} />);
          click('Далее →');
          click(/^Да, перемещаюсь/);
          chooseFar('behelt-nar');
          click('Я дошёл: Бехельт Нар');
          click(/^Переместиться ещё/);
          expect(far().value).toBe('');
        });
      });

      it('покер: сыгранная школа отмечена до конца хода, другая доступна', () => {
        render(<WizardIsland data={acting} storage={withSchool('wolf', 5)} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Вызима');
        click('Сыграли: Школа Кота');
        expect(pressed('Сыграли: Школа Кота')).toBe('true');
        click(/^Переместиться ещё/);
        goTo('Бан Ард');
        expect(pressed('Сыграли: Школа Кота')).toBe('true');
        expect(pressed('Сыграли: Школа Медведя')).toBe('false');
      });

      it('покер с ведьмаком скрыт, когда со всеми школами сыграли, и возвращается после снятия', () => {
        const poker = () => screen.queryByRole('button', { name: /^Покер с ведьмаком/ });
        render(<WizardIsland data={acting} storage={withSchool('wolf', 5)} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Вызима');
        // Без названий в данных школа подписана своим id.
        for (const rival of ['Школа Кота', 'Школа Медведя', 'griffin']) {
          click(`Сыграли: ${rival}`);
          expect(poker()).toBeTruthy();
        }
        click('Сыграли: viper');
        expect(poker()).toBeNull();
        click('Сыграли: viper');
        click(/^Покер с ведьмаком/);
        expect(heading().textContent).toBe('Покер с ведьмаком');
      });

      it('партия на двоих: после одной отметки покера нет, снятие и новый ход возвращают', () => {
        const poker = () => screen.queryByRole('button', { name: /^Покер с ведьмаком/ });
        render(<WizardIsland data={acting} storage={withSchool('wolf')} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Вызима');
        click('Сыграли: Школа Кота');
        expect(poker()).toBeNull();
        expect(screen.queryByRole('button', { name: 'Сыграли: Школа Медведя' })).toBeNull();
        expect(screen.getByText(/Партии со всеми другими игроками/)).toBeTruthy();
        click('Сыграли: Школа Кота');
        expect(poker()).toBeTruthy();

        click('Сыграли: Школа Кота');
        click(/^Закончить фазу I/);
        click('Далее →');
        click('Мой следующий ход');
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Бан Ард');
        expect(poker()).toBeTruthy();
      });

      it('«Назад» на прежний шаг снимает отметку, сделанную после ухода с него', () => {
        render(<WizardIsland data={acting} storage={withSchool('wolf')} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Бан Ард');
        click(/^Переместиться ещё/);
        goTo('Вызима');
        click('Выполнено: Золото и чистка ряда');
        fireEvent.click(backButton());
        fireEvent.click(backButton());
        expect(heading().textContent).toBe('Вы в новой локации');
        expect(shown()).toBe('Бан Ард');
        click(/^Переместиться ещё/);
        goTo('Вызима');
        expect(pressed('Выполнено: Золото и чистка ряда')).toBe('false');
      });

      it('новый ход сбрасывает отметки действий и покера', () => {
        const storage = withSchool('wolf');
        render(<WizardIsland data={acting} storage={storage} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Бан Ард');
        click('Выполнено: Повышение навыка: алхимия');
        click('Сыграли: Школа Кота');
        click(/^Закончить фазу I/);
        click('Далее →');
        expect(heading().textContent).toBe('Ход завершён');
        click('Мой следующий ход');
        expect(heading().textContent).toBe('Ваш ход');
        expect(savedFlags(storage)).toEqual({});

        // Ведьмак начинает ход в Бан Арде: пока не ушёл, действовать там нельзя (стр. 13).
        expect(shown()).toBe('Бан Ард');
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Вызима');
        click(/^Переместиться ещё/);
        goTo('Бан Ард');
        expect(pressed('Выполнено: Повышение навыка: алхимия')).toBe('false');
        expect(pressed('Сыграли: Школа Кота')).toBe('false');
      });

      it('без карты на «Вы в новой локации» только варианты', () => {
        render(<WizardIsland data={{ ...acting, map: undefined }} storage={withSchool('wolf')} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        click('Далее →');
        expect(heading().textContent).toBe('Вы в новой локации');
        expect(screen.queryByRole('region', { name: 'Что можно сделать здесь' })).toBeNull();
        // Без карты «Действие локации» по-прежнему открывает выбор символа.
        click(/^Действие локации/);
        expect(heading().textContent).toBe('Какой символ действия под локацией?');
      });

      it('«Далее →» вместо выбора соседа: ведьмак в стартовой локации, действовать нельзя', () => {
        const storage = withSchool('wolf');
        render(<WizardIsland data={acting} storage={storage} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        click('Далее →');
        expect(heading().textContent).toBe('Вы в новой локации');
        expect(shown()).toBe('Каэр Морхен');
        expect(screen.getByText(/ещё не перемещались/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: /^Выполнено/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Сыграли/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Действие локации/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Покер с ведьмаком/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Выполнить задание/ })).toBeNull();
        expect(savedFlags(storage)).toEqual({ moved: true });

        // Настоящий уход открывает действия; «Назад» к шагу перемещения снова их закрывает.
        click(/^Переместиться ещё/);
        goTo('Бан Ард');
        expect(pressed('Выполнено: Повышение навыка: алхимия')).toBe('false');
        expect(screen.getByRole('button', { name: /^Покер с ведьмаком/ })).toBeTruthy();
        click(/^Выполнить задание/);
        expect(heading().textContent).toBe('Выполнение задания');
        fireEvent.click(backButton());
        fireEvent.click(backButton());
        fireEvent.click(backButton());
        expect(shown()).toBe('Каэр Морхен');
        expect(screen.getByText(/ещё не перемещались/)).toBeTruthy();
      });

      it('«Действие локации» ведёт к действию текущей локации и скрыт после отметки', () => {
        render(<WizardIsland data={acting} storage={withSchool('wolf')} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Бан Ард');
        click(/^Действие локации/);
        expect(heading().textContent).toBe('Повышение навыка');
        fireEvent.click(backButton());
        expect(heading().textContent).toBe('Вы в новой локации');

        click(/^Действие локации/);
        click('Далее →');
        expect(heading().textContent).toBe('Вы в новой локации');
        click('Выполнено: Повышение навыка: алхимия');
        expect(screen.queryByRole('button', { name: /^Действие локации/ })).toBeNull();
        click('Выполнено: Повышение навыка: алхимия');
        expect(screen.getByRole('button', { name: /^Действие локации/ })).toBeTruthy();

        click(/^Переместиться ещё/);
        goTo('Каэр Морхен');
        click(/^Действие локации/);
        expect(heading().textContent).toBe('Тренировка в школе');
      });

      it('«Сыграли» на шаге локации включает предупреждение в bw-check, снятие — выключает', () => {
        const warned = () => screen.queryByText(/играли в покер с ведьмаком/);
        render(<WizardIsland data={acting} storage={withSchool('wolf')} />);
        click('Далее →');
        click(/^Да, перемещаюсь/);
        goTo('Вызима');
        click(/^Битва с ведьмаком/);
        expect(heading().textContent).toBe('Можно напасть на ведьмака?');
        expect(warned()).toBeNull();

        click(/^Нет/);
        click('Сыграли: Школа Кота');
        click(/^Битва с ведьмаком/);
        expect(warned()).toBeTruthy();

        click(/^Нет/);
        click('Сыграли: Школа Кота');
        click(/^Битва с ведьмаком/);
        expect(warned()).toBeNull();
      });
    });
  });
});

describe('<WizardIsland>: иконки вариантов и пунктов чек-листа (R3.2)', () => {
  const nodes: ViewNode[] = [
    {
      id: 'move',
      type: 'step',
      title: 'Перемещение',
      phase: 'phase1',
      pages: 12,
      checklist: [
        { text: '1 карта местности', iconSvg: '<svg data-icon="move-terrain"></svg>' },
        { text: '2 любые карты' },
      ],
      next: 'where',
    },
    {
      id: 'where',
      type: 'choice',
      title: 'Какое действие?',
      phase: 'phase1',
      pages: 35,
      options: [
        { label: 'Эликсир', iconSvg: '<svg data-icon="loc-elixir"></svg>', next: 'end' },
        { label: 'Без иконки', next: 'end' },
      ],
    },
    {
      id: 'end',
      type: 'end',
      title: 'Конец',
      phase: 'phase3',
      pages: 12,
      outcome: 'turn-complete',
    },
  ];
  const data: WizardData = {
    graph: 'turn',
    title: 'Ход',
    entry: 'move',
    nodes,
    rules: {},
    components: {},
    schools: {},
  };

  it('иконка декоративная, подпись — текст пункта или варианта', () => {
    const { container } = render(<WizardIsland data={data} storage={memoryStorage()} />);
    const terrain = container.querySelector('[data-icon="move-terrain"]');
    expect(terrain?.closest('.wizard-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('checkbox', { name: '1 карта местности' })).toBeTruthy();
    expect(container.querySelectorAll('.wizard-checklist .wizard-icon')).toHaveLength(1);

    click('Далее →');
    expect(screen.getByRole('button', { name: 'Эликсир' })).toBeTruthy();
    expect(container.querySelector('.wizard-option [data-icon="loc-elixir"]')).toBeTruthy();
    expect(container.querySelectorAll('.wizard-option .wizard-icon')).toHaveLength(1);
  });
});

describe('<WizardIsland>: условные предупреждения alerts (R4.2)', () => {
  const nodes: ViewNode[] = [
    {
      id: 'q',
      type: 'question',
      title: 'Можно напасть?',
      phase: 'battle',
      pages: 15,
      alerts: [
        { text: 'Вы играли в покер', showIf: { flags: { pokerPlayed: true } } },
        { text: 'Всегда видно' },
      ],
      question: 'Нападаете?',
      yes: { label: 'Да', next: 'end' },
      no: { label: 'Нет', next: 'end' },
    },
    {
      id: 'end',
      type: 'end',
      title: 'Конец',
      phase: 'phase3',
      pages: 12,
      outcome: 'turn-complete',
    },
  ];
  const data: WizardData = {
    graph: 'turn',
    title: 'Ход',
    entry: 'q',
    nodes,
    rules: {},
    components: {},
    schools: {},
  };
  const withFlags = (flags: Record<string, boolean>) => {
    const storage = memoryStorage();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 3, school: 'wolf' }));
    const state: WizardState = {
      v: 1,
      graph: 'turn',
      params: { players: 3, school: 'wolf' },
      current: 'q',
      history: [],
      flags,
      counters: {},
      checked: {},
      updatedAt: 1,
    };
    storage.set(storageKey('turn'), JSON.stringify(state));
    return storage;
  };
  const alerts = (container: Element) =>
    [...container.querySelectorAll('.wizard-warning')].map((p) => p.textContent);

  it('предупреждение с showIf видно только при выполненном условии, до кнопок', () => {
    const { container } = render(
      <WizardIsland data={data} storage={withFlags({ pokerPlayed: true })} />,
    );
    expect(alerts(container)).toEqual(['⚠ Вы играли в покер', '⚠ Всегда видно']);
    const warning = container.querySelector('.wizard-warning')!;
    const button = screen.getByRole('button', { name: 'Да' });
    expect(warning.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();

    const other = render(<WizardIsland data={data} storage={withFlags({})} />);
    expect(alerts(other.container)).toEqual(['⚠ Всегда видно']);
  });
});
