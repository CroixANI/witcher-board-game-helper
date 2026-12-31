// @vitest-environment happy-dom
// Счётчики карт и золота (openspec add-route-planner, группа 4): без ввода экран как раньше,
// с вводом — куда можно дойти и чем платить; после перемещения и при новом входе счётчики пусты.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { EMPTY_HAND, HAND_MAX, HandCounters, isFilled } from '../../src/islands/HandCounters';
import { MovePicker } from '../../src/islands/MovePicker';
import { RoutePlanner, spentText } from '../../src/islands/RoutePlanner';
import { LocationMapSchema, type Location } from '../../src/lib/content-schemas';
import type { Hand } from '../../src/lib/reach';

afterEach(cleanup);

/**
 * Синтетическая карта (не данные поля), как в route-planner.test.tsx:
 *
 *   camp ─ peak ─ crossroads
 *    ║      │      │
 *   bay ── wood ───┘ ─ end
 *
 * «Лагерь» и «Чаща» — лес, «Пик» — горы, «Бухта» и «Край» — вода, «Перекрёсток» — тройной символ.
 */
const loc = (
  id: string,
  name: string,
  terrain: Location['terrain'],
  neighbors: Location['neighbors'],
): Location => ({ id, name, terrain, neighbors, actions: [{ id: 'hunt' }] });

const map: Location[] = LocationMapSchema.parse([
  loc('camp', 'Лагерь', 'forest', [
    { id: 'peak', path: 'land' },
    { id: 'bay', path: 'land' },
    { id: 'bay', path: 'sea' },
  ]),
  loc('peak', 'Пик', 'mountain', [
    { id: 'camp', path: 'land' },
    { id: 'wood', path: 'land' },
    { id: 'crossroads', path: 'land' },
  ]),
  loc('bay', 'Бухта', 'water', [
    { id: 'camp', path: 'land' },
    { id: 'camp', path: 'sea' },
    { id: 'wood', path: 'land' },
  ]),
  loc('wood', 'Чаща', 'forest', [
    { id: 'peak', path: 'land' },
    { id: 'bay', path: 'land' },
    { id: 'crossroads', path: 'land' },
  ]),
  loc('crossroads', 'Перекрёсток', 'any', [
    { id: 'peak', path: 'land' },
    { id: 'wood', path: 'land' },
    { id: 'end', path: 'land' },
  ]),
  loc('end', 'Край', 'water', [{ id: 'crossroads', path: 'land' }]),
]);

const hand = (h: Partial<Hand>): Hand => ({ ...EMPTY_HAND, ...h });
const more = (label: string) => screen.getByRole('button', { name: `Больше: ${label}` });
const less = (label: string) => screen.getByRole('button', { name: `Меньше: ${label}` });
const value = (label: string) =>
  within(screen.getByRole('group', { name: label })).getByRole('status').textContent;
const add = (label: string, n = 1) => {
  for (let i = 0; i < n; i++) fireEvent.click(more(label));
};
const values = () =>
  ['Карты леса', 'Карты гор', 'Карты воды', 'Карты-джокеры', 'Золото'].map((l) => value(l));
const reachRegion = () => screen.queryByRole('region', { name: 'Куда можно дойти этим ходом' });
const places = () =>
  [...document.querySelectorAll<HTMLElement>('.route-planner__place')].map(
    (el) => el.querySelector('.route-planner__title')?.textContent,
  );
const steps = (name: string) => {
  const place = [...document.querySelectorAll<HTMLElement>('.route-planner__place')].find(
    (el) => el.querySelector('.route-planner__title')?.textContent === name,
  );
  return [...(place?.querySelectorAll('.route-planner__steps > li') ?? [])].map(
    (li) => li.textContent,
  );
};

describe('<HandCounters>', () => {
  it('пять счётчиков от 0; «Меньше» на нуле и «Больше» на пределе ничего не меняют', () => {
    const onChange = vi.fn();
    const { rerender } = render(<HandCounters hand={EMPTY_HAND} onChange={onChange} />);
    expect(values()).toEqual(['0', '0', '0', '0', '0']);
    expect(less('Золото').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(less('Золото'));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(more('Карты гор'));
    expect(onChange).toHaveBeenLastCalledWith(hand({ mountain: 1 }));

    rerender(<HandCounters hand={hand({ gold: HAND_MAX })} onChange={onChange} />);
    expect(more('Золото').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(more('Золото'));
    expect(onChange).toHaveBeenCalledOnce();
    fireEvent.click(less('Золото'));
    expect(onChange).toHaveBeenLastCalledWith(hand({ gold: HAND_MAX - 1 }));
  });

  it('ввод заполнен, когда хотя бы один счётчик больше нуля', () => {
    expect(isFilled(EMPTY_HAND)).toBe(false);
    expect(isFilled(hand({ gold: 1 }))).toBe(true);
    expect(isFilled(hand({ joker: 1 }))).toBe(true);
  });
});

describe('<MovePicker> со счётчиками', () => {
  it('без ввода экран как раньше: соседи, выбор дальней локации, нет списка и «нельзя»', () => {
    render(<MovePicker map={map} location="camp" onMove={() => {}} />);
    expect(values()).toEqual(['0', '0', '0', '0', '0']);
    expect(reachRegion()).toBeNull();
    expect(screen.queryByText(/никуда не дойти|нельзя/)).toBeNull();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Пик',
      'Бухта',
    ]);
    expect(screen.getByRole('combobox', { name: 'Куда-то дальше' })).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: /^Я дошёл/ })).toEqual([]);
  });

  it('карта леса и карта гор — достижимые локации по шагам с оплатой', () => {
    render(<MovePicker map={map} location="camp" onMove={() => {}} />);
    add('Карты леса');
    add('Карты гор');
    expect(reachRegion()).toBeTruthy();
    expect(places()).toEqual(['Пик', 'Бухта', 'Чаща', 'Перекрёсток']);
    expect(steps('Пик')).toEqual(['Пик — 1 карта с символом гор']);
    expect(steps('Бухта')).toEqual(['Бухта — 1 карта с символом леса и 1 карта с символом гор']);
    expect(steps('Чаща')).toEqual([
      'Пик — 1 карта с символом гор',
      'Чаща — 1 карта с символом леса',
    ]);
    expect(document.body.textContent).toContain(
      'Всего: 1 карта с символом леса и 1 карта с символом гор.',
    );
    // Список только дополняет экран: соседи и выбор дальней локации остаются.
    expect(screen.getByRole('button', { name: 'Я переместился сюда: Бухта' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Куда-то дальше' })).toBeTruthy();
  });

  it.each([
    ['только золото', 'Золото', 3],
    ['одна карта не той местности', 'Карты леса', 1],
  ])('%s — ни одна локация не достижима, сказано, чем платят шаг', (_, label, n) => {
    render(<MovePicker map={map} location="camp" onMove={() => {}} />);
    add(label, n);
    expect(places()).toEqual([]);
    expect(reachRegion()?.textContent).toMatch(
      /никуда не дойти\. Шаг стоит 1 карту с символом местности, 2 любые карты/,
    );
    expect(screen.queryAllByRole('button', { name: /^Я дошёл/ })).toEqual([]);
  });

  it('вернуть счётчики к нулю — список скрыт', () => {
    render(<MovePicker map={map} location="camp" onMove={() => {}} />);
    add('Карты воды');
    expect(places()).toEqual(['Бухта']);
    fireEvent.click(less('Карты воды'));
    expect(reachRegion()).toBeNull();
  });

  it('«Я дошёл» из списка передаёт локацию и очищает счётчики', () => {
    const onMove = vi.fn();
    render(<MovePicker map={map} location="camp" onMove={onMove} />);
    add('Карты гор');
    add('Карты леса');
    fireEvent.click(within(reachRegion()!).getByRole('button', { name: 'Я дошёл: Чаща' }));
    expect(onMove).toHaveBeenCalledExactlyOnceWith('wood');
    expect(values()).toEqual(['0', '0', '0', '0', '0']);
    expect(reachRegion()).toBeNull();
  });

  it('«Я переместился сюда» и «Я дошёл» по выбранной дороге тоже очищают счётчики', () => {
    const onMove = vi.fn();
    render(<MovePicker map={map} location="camp" onMove={onMove} />);
    add('Карты-джокеры', 2);
    fireEvent.click(screen.getByRole('button', { name: 'Я переместился сюда: Пик' }));
    expect(values()).toEqual(['0', '0', '0', '0', '0']);

    add('Золото');
    fireEvent.change(screen.getByRole('combobox', { name: 'Куда-то дальше' }), {
      target: { value: 'end' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Я дошёл: Край' }));
    expect(onMove.mock.calls).toEqual([['peak'], ['end']]);
    expect(values()).toEqual(['0', '0', '0', '0', '0']);
  });

  it('ручная смена локации: счётчики остаются, список построен от новой локации', () => {
    const { rerender } = render(<MovePicker map={map} location="camp" onMove={() => {}} />);
    add('Карты воды');
    expect(places()).toEqual(['Бухта']);
    rerender(<MovePicker map={map} location="crossroads" onMove={() => {}} />);
    expect(value('Карты воды')).toBe('1');
    expect(places()).toEqual(['Край']);
  });

  it('новый вход на шаг (другой экземпляр) — счётчики пусты', () => {
    const { rerender } = render(<MovePicker key="1" map={map} location="camp" onMove={() => {}} />);
    add('Карты леса', 2);
    rerender(<MovePicker key="2" map={map} location="camp" onMove={() => {}} />);
    expect(values()).toEqual(['0', '0', '0', '0', '0']);
    expect(reachRegion()).toBeNull();
  });
});

describe('<RoutePlanner> без счётчиков', () => {
  it('без onHandChange счётчиков нет, как в группе 3', () => {
    render(<RoutePlanner map={map} location="camp" onMove={() => {}} />);
    expect(screen.queryByRole('group', { name: 'Золото' })).toBeNull();
    expect(reachRegion()).toBeNull();
  });
});

describe('spentText', () => {
  it('карты по местностям, джокеры и золото с согласованными числами', () => {
    expect(spentText(hand({ water: 1 }))).toBe('1 карта с символом воды');
    expect(spentText(hand({ forest: 1, gold: 1 }))).toBe('1 карта с символом леса и 1 золото');
    expect(spentText(hand({ joker: 2 }))).toBe('2 карты-джокера');
    expect(spentText(hand({ forest: 2, mountain: 5, joker: 1, gold: 3 }))).toBe(
      '2 карты с символом леса, 5 карт с символом гор, 1 карта-джокер и 3 золота',
    );
  });
});
