// @vitest-environment happy-dom
// Шаг перемещения (openspec add-movement-guide, группа 3): соседи локации и чем заплатить.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { MovePicker } from '../../src/islands/MovePicker';
import { ChecklistStep } from '../../src/islands/steps/ChecklistStep';
import type { StepActions } from '../../src/islands/steps/shared';
import { LocationMapSchema, type Location } from '../../src/lib/content-schemas';
import type { WizardState } from '../../src/lib/wizard-engine';
import type { ViewNode } from '../../src/lib/wizard-view';

afterEach(cleanup);

const loc = (
  id: string,
  name: string,
  terrain: Location['terrain'],
  neighbors: Location['neighbors'],
  actions: Location['actions'] = [],
): Location => ({ id, name, terrain, neighbors, actions });

const map: Location[] = [
  loc('a', 'Альфа', 'water', [
    { id: 'f', path: 'land' },
    { id: 'm', path: 'land' },
    { id: 'm', path: 'sea' },
    { id: 'x', path: 'sea' },
  ]),
  loc('f', 'Лесная', 'forest', [{ id: 'a', path: 'land' }], [{ id: 'hunt' }]),
  loc(
    'm',
    'Горная',
    'mountain',
    [{ id: 'a', path: 'land' }],
    [{ id: 'skill-raise', skill: 'alchemy' }],
  ),
  loc('x', 'Тройная', 'any', [{ id: 'a', path: 'sea' }]),
  loc('far', 'Дальняя', 'forest', []),
];
const titles = { hunt: 'Задание на выслеживание', 'skill-raise': 'Повышение навыка' };

const item = (name: string) => {
  const h = screen.getByRole('heading', { name });
  return within(h.closest('li')!);
};
const payments = (name: string) =>
  item(name)
    .getAllByRole('listitem')
    .map((li) => li.textContent);

describe('<MovePicker>', () => {
  it('только соседи текущей локации, по одному на соседа, с местностью, путями и действием', () => {
    render(<MovePicker map={map} location="a" actionTitles={titles} onMove={() => {}} />);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Лесная',
      'Горная',
      'Тройная',
    ]);
    expect(screen.queryByRole('heading', { name: 'Дальняя' })).toBeNull();
    expect(screen.getByText(/Соседи локации «Альфа»/)).toBeTruthy();
    expect(item('Горная').getByText(/Местность: горы · по дороге или морем/)).toBeTruthy();
    expect(item('Горная').getByText('Действие: Повышение навыка: алхимия')).toBeTruthy();
    expect(item('Лесная').getByText('Действие: Задание на выслеживание')).toBeTruthy();
    expect(item('Тройная').getByText(/все три местности · морем/)).toBeTruthy();
  });

  it('переход в лес: первым способом — 1 карта с символом леса, затем остальные три', () => {
    render(<MovePicker map={map} location="a" actionTitles={titles} onMove={() => {}} />);
    expect(payments('Лесная')).toEqual([
      '1 карта с символом леса',
      '2 любые карты',
      '1 любая карта и 1 золото',
      '1 карта-джокер',
    ]);
    expect(payments('Горная')[0]).toBe('1 карта с символом гор');
  });

  it('тройной символ: достаточно 1 карты с любым символом местности', () => {
    render(<MovePicker map={map} location="a" onMove={() => {}} />);
    expect(payments('Тройная')[0]).toBe('1 карта с любым символом местности');
  });

  it('«Я переместился сюда» передаёт id соседа; у каждой кнопки своё имя', () => {
    const onMove = vi.fn();
    render(<MovePicker map={map} location="a" onMove={onMove} />);
    fireEvent.click(screen.getByRole('button', { name: 'Я переместился сюда: Горная' }));
    expect(onMove).toHaveBeenCalledWith('m');
  });

  it('соседи считаются от переданной локации', () => {
    render(<MovePicker map={map} location="f" onMove={() => {}} />);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Альфа',
    ]);
  });
});

describe('<ChecklistStep> с widget move-picker', () => {
  const continent = LocationMapSchema.parse(
    parseYaml(readFileSync(resolve('src/content/map/continent.yaml'), 'utf8')),
  );
  const node: ViewNode = {
    id: 'p1-move-how',
    type: 'step',
    title: 'Перемещение в соседнюю локацию',
    phase: 'phase1',
    pages: 12,
    widget: 'move-picker',
    checklist: [{ text: 'или 2 любые карты' }],
    next: 'p1-arrived',
  };
  const state = (location?: string): WizardState => ({
    v: 1,
    graph: 'turn',
    params: { players: 2, school: 'wolf' },
    current: 'p1-move-how',
    history: [],
    flags: {},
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
    moveTo: vi.fn(),
    setFlag: noop,
    openAction: noop,
    resetTurn: noop,
    restartAll: noop,
  };

  it('без карты или локации шаг как раньше: чек-лист и «Далее →», соседей нет', () => {
    const { container } = render(<ChecklistStep node={node} state={state()} act={act} />);
    const before = container.innerHTML;
    expect(screen.getByRole('checkbox', { name: 'или 2 любые карты' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Далее →' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Куда перейти' })).toBeNull();
    cleanup();

    // Карта есть, но ведьмак не отслеживается (школа неизвестна) — та же разметка.
    const again = render(<ChecklistStep node={node} state={state()} act={act} map={continent} />);
    expect(again.container.innerHTML).toBe(before);
    cleanup();

    // Локация есть, карты нет.
    const noMap = render(<ChecklistStep node={node} state={state('kaer-morhen')} act={act} />);
    expect(noMap.container.innerHTML).toBe(before);
  });

  it('с картой и локацией: соседи Каэр Морхена, чек-лист и «Далее →» остаются', () => {
    render(<ChecklistStep node={node} state={state('kaer-morhen')} act={act} map={continent} />);
    const region = within(screen.getByRole('region', { name: 'Куда перейти' }));
    expect(region.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Хенгфорс',
      'Бан Ард',
      'Вызима',
    ]);
    expect(screen.getByRole('checkbox', { name: 'или 2 любые карты' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Далее →' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Я переместился сюда: Бан Ард' }));
    expect(act.moveTo).toHaveBeenCalledWith('ban-ard');
  });

  it('у шага без widget соседей нет даже с картой', () => {
    const plain = { ...node, widget: undefined };
    render(<ChecklistStep node={plain} state={state('kaer-morhen')} act={act} map={continent} />);
    expect(screen.queryByRole('region', { name: 'Куда перейти' })).toBeNull();
  });
});
