// @vitest-environment happy-dom
// Экран действий текущей локации (openspec add-movement-guide, группа 4): условия, отметки, покер.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { LocationActions } from '../../src/islands/LocationActions';
import { ChoiceStep } from '../../src/islands/steps/ChoiceStep';
import type { StepActions } from '../../src/islands/steps/shared';
import { LocationMapSchema } from '../../src/lib/content-schemas';
import { RELOCATED_FLAG } from '../../src/lib/location-turn';
import { setFlag, type Flags, type School, type WizardState } from '../../src/lib/wizard-engine';
import type { SchoolView, ViewNode } from '../../src/lib/wizard-view';

afterEach(cleanup);

const map = LocationMapSchema.parse(
  parseYaml(readFileSync(resolve('src/content/map/continent.yaml'), 'utf8')),
);
const actionTitles = Object.fromEntries(
  ['school-training', 'poker-town', 'skill-raise', 'hunt', 'gold-row', 'card-swap', 'elixir'].map(
    (id) => [
      id,
      (
        parseYaml(readFileSync(resolve(`src/content/location-actions/${id}.yaml`), 'utf8')) as {
          title: string;
        }
      ).title,
    ],
  ),
);
const actionPages = { 'school-training': 36, 'poker-town': [35, 14] };
const schoolNames: Record<School, string> = {
  wolf: 'Школа Волка',
  griffin: 'Школа Грифона',
  bear: 'Школа Медведя',
  cat: 'Школа Кота',
  viper: 'Школа Змеи',
};
const schools = Object.fromEntries(
  Object.entries(schoolNames).map(([id, name]): [string, SchoolView] => [
    id,
    {
      id: id as School,
      name,
      specialization: 'Спец',
      timing: '',
      effect: '',
      page: 34,
      color: '#3d6fb6',
    },
  ]),
);
const moved: Flags = { [RELOCATED_FLAG]: true };

const show = (location: string, flags: Flags = moved, onMark = vi.fn(), school: School = 'wolf') =>
  render(
    <LocationActions
      map={map}
      location={location}
      school={school}
      flags={flags}
      actionTitles={actionTitles}
      actionPages={actionPages}
      schools={schools}
      onMark={onMark}
    />,
  );
const region = () => within(screen.getByRole('region', { name: 'Что можно сделать здесь' }));
const actionItem = (name: string) =>
  within(screen.getByRole('heading', { level: 4, name: new RegExp(`^${name}`) }).closest('li')!);
const terms = (name: string) =>
  actionItem(name)
    .getAllByRole('listitem')
    .map((li) => li.textContent);
const rivals = () =>
  [...document.querySelectorAll('.location-actions__rival-name')].map((e) => e.textContent);

describe('<LocationActions>: действия и условия', () => {
  it('своя школа (Волк в Каэр Морхене): тренировка с ценой и специализацией', () => {
    show('kaer-morhen');
    expect(region().getByText(/Локация «Каэр Морхен» — ваша школа \(Школа Волка\)/)).toBeTruthy();
    expect(actionItem('Тренировка в школе').getByText('стр. 36', { exact: false })).toBeTruthy();
    expect(terms('Тренировка в школе')).toEqual([
      'Навык на выбор: сражение, защита, алхимия или специализация',
      'Цена в золоте: значение навыка + 1',
    ]);
  });

  it('чужая школа (Волк в Стигге): специализация только в своей школе', () => {
    show('stygga');
    expect(region().getByText(/— чужая школа \(Школа Кота\)/)).toBeTruthy();
    expect(terms('Тренировка в школе')).toEqual([
      'Навык на выбор: сражение, защита или алхимия; специализация — только в своей школе',
      'Цена в золоте: значение навыка + 1',
    ]);
  });

  it('локация тренировки без школы (Бехельт Нар): без пометки школы, специализации нет', () => {
    show('behelt-nar');
    expect(region().queryByText(/школа \(/)).toBeNull();
    expect(terms('Тренировка в школе')[0]).toMatch(/специализация — только в своей школе/);
  });

  it('покер с горожанами (Новиград): ставка 1 золото, выигрыш 3 золота', () => {
    show('novigrad');
    expect(actionItem('Покер с горожанами').getByText(/стр\. 14, 35/)).toBeTruthy();
    expect(terms('Покер с горожанами')).toEqual(['Ставка 1 золото, выигрыш 3 золота']);
  });

  it('повышение навыка: навык локации и условие «не выше уровня»', () => {
    show('ban-ard');
    expect(terms('Повышение навыка: алхимия')).toEqual(['Навык «алхимия» не выше уровня ведьмака']);
  });

  it.each([
    ['hengfors', 'Задание на выслеживание', ['Сразу +1 золото', /ни следа, ни задания/]],
    ['vizima', 'Золото и чистка ряда', ['+1 золото, только если у вас 0 золота']],
    ['vengerberg', 'Обмен карты', [/не дороже убранной \+ 1/]],
  ] as const)('%s: %s с условиями', (location, title, expected) => {
    show(location);
    const list = terms(title);
    expect(list).toHaveLength(expected.length);
    expected.forEach((e, i) => expect(list[i]).toMatch(e));
  });

  it('только действие текущей локации', () => {
    show('novigrad');
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Покер с горожанами · стр. 14, 35',
    ]);
  });

  it('золото не спрашивается: ни полей ввода, ни вопросов, только кнопки отметок', () => {
    show('kaer-morhen');
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    for (const b of screen.getAllByRole('button')) {
      expect(b.getAttribute('aria-label')).toMatch(/^(Выполнено|Сыграли): /);
    }
  });
});

describe('<LocationActions>: отметки хода', () => {
  it('«Выполнено» ставит флаг used:<локация>; использованное показано и снимается', () => {
    const onMark = vi.fn();
    show('kaer-morhen', moved, onMark);
    const mark = screen.getByRole('button', { name: 'Выполнено: Тренировка в школе' });
    expect(mark.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByText('Уже выполнено в этом ходу')).toBeNull();
    fireEvent.click(mark);
    expect(onMark).toHaveBeenCalledWith('used:kaer-morhen', true);
    cleanup();

    show('kaer-morhen', { ...moved, 'used:kaer-morhen': true }, onMark);
    const pressed = screen.getByRole('button', { name: 'Выполнено: Тренировка в школе' });
    expect(pressed.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Уже выполнено в этом ходу')).toBeTruthy();
    fireEvent.click(pressed);
    expect(onMark).toHaveBeenLastCalledWith('used:kaer-morhen', false);
  });

  it('отметка другой локации не влияет на текущую', () => {
    show('ban-ard', { ...moved, 'used:kaer-morhen': true });
    expect(
      screen
        .getByRole('button', { name: 'Выполнено: Повышение навыка: алхимия' })
        .getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it('покер: соперники — другие школы; сыгранная школа отмечена, с другой можно играть', () => {
    const onMark = vi.fn();
    show('novigrad', { ...moved, 'poker:cat': true }, onMark);
    expect(rivals()).toEqual(['Школа Грифона', 'Школа Медведя', 'Школа Кота', 'Школа Змеи']);
    const cat = screen.getByRole('button', { name: 'Сыграли: Школа Кота' });
    expect(cat.getAttribute('aria-pressed')).toBe('true');
    expect(within(cat.closest('li')!).getByText('уже играли в этом ходу')).toBeTruthy();
    const bear = screen.getByRole('button', { name: 'Сыграли: Школа Медведя' });
    expect(bear.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(bear);
    expect(onMark).toHaveBeenCalledWith('poker:bear', true);
    fireEvent.click(cat);
    expect(onMark).toHaveBeenLastCalledWith('poker:cat', false);
  });

  it('до перемещения (стартовая локация): предупреждение, отметок нет', () => {
    show('kaer-morhen', {});
    expect(screen.getByText(/ещё не перемещались/)).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(terms('Тренировка в школе')).toHaveLength(2);
  });

  it('после перемещения предупреждения нет', () => {
    show('kaer-morhen');
    expect(screen.queryByText(/ещё не перемещались/)).toBeNull();
  });
});

describe('<ChoiceStep> с widget location-actions', () => {
  const node: ViewNode = {
    id: 'p1-arrived',
    type: 'choice',
    title: 'Вы в новой локации',
    phase: 'phase1',
    pages: 13,
    widget: 'location-actions',
    options: [
      { label: 'Действие локации', next: 'p1-loc-action' },
      { label: 'Закончить фазу I', next: 'p2-choose' },
    ],
  };
  const state = (location?: string, school?: School): WizardState => ({
    v: 1,
    graph: 'turn',
    params: { players: 5, ...(school && { school }) },
    current: 'p1-arrived',
    history: [],
    flags: { ...moved },
    counters: {},
    checked: {},
    updatedAt: 0,
    ...(location && { witcher: { v: 1, location } }),
  });
  const noop = () => undefined;
  const act: StepActions = {
    advance: noop,
    choose: noop,
    toggle: noop,
    moveTo: noop,
    setFlag: vi.fn(),
    openAction: vi.fn(),
    resetTurn: noop,
    restartAll: noop,
  };
  const step = (s: WizardState, withMap = true, n = node) =>
    render(
      <ChoiceStep
        node={n}
        state={s}
        act={act}
        {...(withMap && { map })}
        actionTitles={actionTitles}
        schools={schools}
      />,
    );

  it('без карты, локации или школы шаг как раньше: только варианты', () => {
    const { container } = step(state('kaer-morhen', 'wolf'), false);
    const before = container.innerHTML;
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Действие локации',
      'Закончить фазу I',
    ]);
    expect(screen.queryByRole('region')).toBeNull();
    cleanup();
    expect(step(state(undefined, 'wolf')).container.innerHTML).toBe(before);
    cleanup();
    expect(step(state('kaer-morhen')).container.innerHTML).toBe(before);
  });

  it('с картой, локацией и школой: действия над вариантами, отметка идёт в setFlag', () => {
    step(state('kaer-morhen', 'wolf'));
    expect(region().getByText(/Каэр Морхен/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Закончить фазу I' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Выполнено: Тренировка в школе' }));
    expect(act.setFlag).toHaveBeenCalledWith('used:kaer-morhen', true);
  });

  it('у choice без widget действий нет даже с картой', () => {
    step(state('kaer-morhen', 'wolf'), true, { ...node, widget: undefined });
    expect(screen.queryByRole('region')).toBeNull();
  });

  describe('вариант «Действие локации»', () => {
    const optionLabels = () =>
      screen
        .getAllByRole('button', { name: /^(Действие локации|Закончить)/ })
        .map((b) => b.textContent);
    const renderWith = (s: WizardState, withMap = true) => {
      const own: StepActions = { ...act, choose: vi.fn(), openAction: vi.fn() };
      render(<ChoiceStep node={node} state={s} act={own} {...(withMap && { map })} />);
      return own;
    };

    it('с картой открывает действие текущей локации, минуя выбор символа', () => {
      const own = renderWith(state('ban-ard', 'wolf'));
      fireEvent.click(screen.getByRole('button', { name: 'Действие локации' }));
      expect(own.openAction).toHaveBeenCalledWith('skill-raise');
      expect(own.choose).not.toHaveBeenCalled();
      // Индексы остальных вариантов не сдвигаются.
      fireEvent.click(screen.getByRole('button', { name: 'Закончить фазу I' }));
      expect(own.choose).toHaveBeenCalledWith(1);
    });

    it('скрыт, пока ведьмак не переместился, и после отметки «Выполнено»', () => {
      renderWith({ ...state('ban-ard', 'wolf'), flags: { moved: true } });
      expect(optionLabels()).toEqual(['Закончить фазу I']);
      cleanup();
      renderWith({ ...state('ban-ard', 'wolf'), flags: { ...moved, 'used:ban-ard': true } });
      expect(optionLabels()).toEqual(['Закончить фазу I']);
    });

    it('без карты — обычный выбор символа', () => {
      const own = renderWith(state('ban-ard', 'wolf'), false);
      fireEvent.click(screen.getByRole('button', { name: 'Действие локации' }));
      expect(own.choose).toHaveBeenCalledWith(0);
      expect(own.openAction).not.toHaveBeenCalled();
    });
  });

  describe('варианты после перемещения: действие, покер, задание', () => {
    const full: ViewNode = {
      ...node,
      options: [
        { label: 'Действие локации', next: 'p1-loc-action' },
        { label: 'Покер с ведьмаком', next: 'p1-poker-check' },
        { label: 'Выполнить задание', next: 'p1-quest' },
        { label: 'Переместиться ещё', next: 'p1-move-how', set: { moved: true } },
        { label: 'Закончить фазу I', next: 'p2-choose' },
      ],
    };
    const labels = () =>
      [...document.querySelectorAll('.wizard-option__label')].map((b) => b.textContent);
    const renderWith = (flags: Flags, withMap = true) => {
      const own: StepActions = { ...act, choose: vi.fn(), openAction: vi.fn() };
      render(
        <ChoiceStep
          node={full}
          state={{ ...state('vizima', 'wolf'), flags }}
          act={own}
          {...(withMap && { map })}
        />,
      );
      return own;
    };
    const all = [
      'Действие локации',
      'Покер с ведьмаком',
      'Выполнить задание',
      'Переместиться ещё',
      'Закончить фазу I',
    ];
    const rivals: School[] = ['griffin', 'bear', 'cat', 'viper'];
    const playedAll: Flags = Object.fromEntries(rivals.map((s) => [`poker:${s}`, true]));

    it('до перемещения скрыты все три действия (стр. 13)', () => {
      renderWith({ moved: true });
      expect(labels()).toEqual(['Переместиться ещё', 'Закончить фазу I']);
    });

    it('после перемещения доступны все варианты', () => {
      const own = renderWith(moved);
      expect(labels()).toEqual(all);
      fireEvent.click(screen.getByRole('button', { name: 'Выполнить задание' }));
      expect(own.choose).toHaveBeenCalledWith(2);
      fireEvent.click(screen.getByRole('button', { name: 'Покер с ведьмаком' }));
      expect(own.choose).toHaveBeenCalledWith(1);
    });

    it('покер скрыт после отметки последнего соперника и возвращается после снятия', () => {
      renderWith({ ...moved, ...playedAll });
      expect(screen.queryByRole('button', { name: 'Покер с ведьмаком' })).toBeNull();
      expect(labels()).toEqual([
        'Действие локации',
        'Выполнить задание',
        'Переместиться ещё',
        'Закончить фазу I',
      ]);
      cleanup();
      renderWith({ ...moved, ...playedAll, 'poker:viper': false });
      expect(screen.getByRole('button', { name: 'Покер с ведьмаком' })).toBeTruthy();
    });

    it.each<[string, Flags, 2 | 3, boolean]>([
      ['отметка при 2 игроках', { 'poker:cat': true }, 2, false],
      ['партия без отметки при 2 игроках', { pokerPlayed: true }, 2, false],
      ['отметка при 3 игроках', { 'poker:cat': true }, 3, true],
      ['отметка и партия без неё — одна партия', { 'poker:cat': true, pokerPlayed: true }, 3, true],
      ['две отметки при 3 игроках', { 'poker:cat': true, 'poker:bear': true }, 3, false],
    ])('покер и число игроков: %s', (_, flags, players, offered) => {
      const base = state('vizima', 'wolf');
      render(
        <ChoiceStep
          node={full}
          state={{ ...base, params: { ...base.params, players }, flags: { ...moved, ...flags } }}
          act={act}
          map={map}
        />,
      );
      expect(screen.queryByRole('button', { name: 'Покер с ведьмаком' }) !== null).toBe(offered);
    });

    it('без карты все варианты как раньше', () => {
      renderWith({ moved: true, ...playedAll }, false);
      expect(labels()).toEqual(all);
    });
  });
});

describe('setFlag', () => {
  it('ставит и снимает флаг без перехода и истории', () => {
    const s: WizardState = {
      v: 1,
      graph: 'turn',
      params: {},
      current: 'p1-arrived',
      history: [],
      flags: { moved: true },
      counters: {},
      checked: {},
      updatedAt: 0,
    };
    const on = setFlag(s, 'used:x', true);
    expect(on.flags).toEqual({ moved: true, 'used:x': true });
    expect(on.current).toBe('p1-arrived');
    expect(on.history).toEqual([]);
    expect(on.updatedAt).toBeGreaterThan(0);
    expect(s.flags).toEqual({ moved: true });
    expect(setFlag(on, 'used:x', false).flags).toEqual({ moved: true, 'used:x': false });
  });
});
