// @vitest-environment happy-dom
// Дорога до дальней локации (openspec add-route-planner, группа 3): дороги по шагам, цена, «Я дошёл».
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { MovePicker } from '../../src/islands/MovePicker';
import { RoutePlanner, plural } from '../../src/islands/RoutePlanner';
import { ChecklistStep } from '../../src/islands/steps/ChecklistStep';
import type { StepActions } from '../../src/islands/steps/shared';
import { LocationMapSchema, type Location } from '../../src/lib/content-schemas';
import type { WizardState } from '../../src/lib/wizard-engine';
import type { ViewNode } from '../../src/lib/wizard-view';

afterEach(cleanup);

/**
 * Синтетическая карта (не данные поля), как в route.test.ts:
 *
 *   camp ─ peak ─ crossroads
 *    ║      │      │
 *   bay ── wood ───┘ ─ end
 *
 * До «Перекрёстка» одна дорога в два шага, до «Чащи» — две равные.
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

const picker = () => screen.getByRole('combobox', { name: 'Куда-то дальше' }) as HTMLSelectElement;
const choose = (id: string) => fireEvent.change(picker(), { target: { value: id } });
const options = () => [...picker().options].map((o) => o.textContent);
const routeEls = () => [...document.querySelectorAll<HTMLElement>('.route-planner__route')];
const routes = () => routeEls().map((r) => within(r));
const texts = (el: HTMLElement, selector: string) =>
  [...el.querySelectorAll(selector)].map((li) => li.textContent);

describe('<RoutePlanner>', () => {
  it('выбор — все локации, кроме текущей, по алфавиту; без выбора дорог и «Я дошёл» нет', () => {
    render(<RoutePlanner map={map} location="camp" onMove={() => {}} />);
    expect(options()).toEqual(['Выберите локацию', 'Бухта', 'Край', 'Перекрёсток', 'Пик', 'Чаща']);
    expect(routes()).toEqual([]);
    expect(screen.queryByRole('button', { name: /^Я дошёл/ })).toBeNull();
  });

  it('два шага: промежуточная локация, цель, оплата каждого шага и цена дороги', () => {
    render(<RoutePlanner map={map} location="camp" onMove={() => {}} />);
    choose('crossroads');
    expect(screen.getByText(/до локации «Перекрёсток»: шагов — 2/)).toBeTruthy();
    const [route, ...rest] = routeEls();
    expect(rest).toEqual([]);
    expect(within(route!).queryByText(/^Дорога 1/)).toBeNull();
    expect(texts(route!, '.route-planner__steps > li')).toEqual([
      'Пик — горы, по дороге: 1 карта с символом гор',
      'Перекрёсток — все три местности, по дороге: 1 карта с любым символом местности',
    ]);
    const price = texts(route!, '.route-planner__price > li');
    expect(price).toEqual([
      'По 1 карте с символом местности на шаг: гор, любой местности.',
      'Недостающую карту на шаге заменят: 2 любые карты, или 1 любая карта и 1 золото, или 1 карта-джокер.',
      'Совсем без карт местности: 4 любые карты, или 2 любые карты и 2 золота, или 2 карты-джокера.',
    ]);
  });

  it('две равные дороги: обе, каждая со своими шагами и ценой; путь морем подписан', () => {
    render(<RoutePlanner map={map} location="camp" onMove={() => {}} />);
    choose('wood');
    const [viaPeak, viaBay] = routes();
    expect(viaPeak!.getByText('Дорога 1 из 2')).toBeTruthy();
    expect(viaBay!.getByText('Дорога 2 из 2')).toBeTruthy();
    expect(viaPeak!.getByText(/на шаг: гор, леса\./)).toBeTruthy();
    expect(viaBay!.getByText(/на шаг: воды, леса\./)).toBeTruthy();
    expect(viaBay!.getByText(/Бухта/).closest('li')?.textContent).toContain(
      'вода, по дороге или морем',
    );
  });

  it('сосед — дорога в один шаг', () => {
    render(<RoutePlanner map={map} location="camp" onMove={() => {}} />);
    choose('peak');
    expect(routes()).toHaveLength(1);
    expect(screen.getByText(/шагов — 1/)).toBeTruthy();
    expect(
      screen.getByText(
        /Совсем без карт местности: 2 любые карты, или 1 любая карта и 1 золото, или 1 карта-джокер\./,
      ),
    ).toBeTruthy();
  });

  it('«Я дошёл» передаёт конечную локацию, а не промежуточную', () => {
    const onMove = vi.fn();
    render(<RoutePlanner map={map} location="camp" onMove={onMove} />);
    choose('end');
    fireEvent.click(screen.getByRole('button', { name: 'Я дошёл: Край' }));
    expect(onMove).toHaveBeenCalledOnce();
    expect(onMove).toHaveBeenCalledWith('end');
  });

  it('вернуть «Выберите локацию» — дорога и «Я дошёл» скрыты', () => {
    render(<RoutePlanner map={map} location="camp" onMove={() => {}} />);
    choose('end');
    choose('');
    expect(routes()).toEqual([]);
    expect(screen.queryByRole('button', { name: /^Я дошёл/ })).toBeNull();
  });

  it('недостижимая локация — сказано, что дороги нет, без «Я дошёл»', () => {
    const islands = LocationMapSchema.parse([
      { id: 'a', name: 'А', terrain: 'water', neighbors: [], actions: [] },
      { id: 'b', name: 'Б', terrain: 'water', neighbors: [], actions: [] },
    ]);
    render(<RoutePlanner map={islands} location="a" onMove={() => {}} />);
    choose('b');
    expect(screen.getByText('До локации «Б» дороги нет.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Я дошёл/ })).toBeNull();
  });
});

describe('plural', () => {
  it('1 карта, 2–4 карты, 5+ карт, 11–14 — карт', () => {
    const card = (n: number) => plural(n, 'карта', 'карты', 'карт');
    expect([1, 2, 4, 5, 10, 11, 12, 14, 21, 22, 25].map(card)).toEqual([
      'карта',
      'карты',
      'карты',
      'карт',
      'карт',
      'карт',
      'карт',
      'карт',
      'карта',
      'карты',
      'карт',
    ]);
  });

  it('длинная дорога: числа в цене согласованы', () => {
    // Цепочка из 6 локаций: из первой до последней 5 шагов.
    const chain = LocationMapSchema.parse(
      ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'].map((id, i, all) => ({
        id,
        name: `Звено ${i}`,
        terrain: 'water',
        neighbors: [all[i - 1], all[i + 1]].filter(Boolean).map((n) => ({ id: n, path: 'land' })),
        actions: [],
      })),
    );
    render(<RoutePlanner map={chain} location="c0" onMove={() => {}} />);
    choose('c5');
    expect(
      screen.getByText(
        'Совсем без карт местности: 10 любых карт, или 5 любых карт и 5 золота, или 5 карт-джокеров.',
      ),
    ).toBeTruthy();
  });
});

describe('<MovePicker> с дорогой', () => {
  it('дорога внутри «Куда перейти»; соседи и их кнопки остаются', () => {
    render(<MovePicker map={map} location="camp" onMove={() => {}} />);
    const region = within(screen.getByRole('region', { name: 'Куда перейти' }));
    expect(region.getByRole('combobox', { name: 'Куда-то дальше' })).toBeTruthy();
    choose('crossroads');
    expect(region.getByRole('button', { name: 'Я переместился сюда: Пик' })).toBeTruthy();
    expect(region.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Пик',
      'Бухта',
    ]);
  });

  it('смена локации ведьмака сбрасывает выбор и строит список от новой локации', () => {
    const { rerender } = render(<MovePicker map={map} location="camp" onMove={() => {}} />);
    choose('crossroads');
    expect(routes()).toHaveLength(1);

    // Тот же выбор после смены локации («Назад», панель, переход) не переносится.
    rerender(<MovePicker map={map} location="peak" onMove={() => {}} />);
    expect(picker().value).toBe('');
    expect(routes()).toEqual([]);
    expect(options()).toContain('Лагерь');
    expect(options()).not.toContain('Пик');
  });

  it('выбранная цель стала текущей локацией — выбор сброшен, цели нет в списке', () => {
    const { rerender } = render(<MovePicker map={map} location="camp" onMove={() => {}} />);
    choose('end');
    rerender(<MovePicker map={map} location="end" onMove={() => {}} />);
    expect(picker().value).toBe('');
    expect(options()).not.toContain('Край');
    expect(screen.queryByRole('button', { name: /^Я дошёл/ })).toBeNull();
  });
});

describe('<ChecklistStep> с widget move-picker: дорога', () => {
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
  const act = (): StepActions => ({
    advance: vi.fn(),
    choose: noop,
    toggle: noop,
    moveTo: vi.fn(),
    setFlag: noop,
    openAction: noop,
    resetTurn: noop,
    restartAll: noop,
  });

  it('без карты или локации выбора дальней локации нет', () => {
    render(<ChecklistStep node={node} state={state()} act={act()} map={continent} />);
    expect(screen.queryByRole('combobox', { name: 'Куда-то дальше' })).toBeNull();
    cleanup();
    render(<ChecklistStep node={node} state={state('kaer-morhen')} act={act()} />);
    expect(screen.queryByRole('combobox', { name: 'Куда-то дальше' })).toBeNull();
  });

  it('Каэр Морхен → Венгерберг: две дороги в два шага; «Я дошёл» — тот же moveTo', () => {
    const a = act();
    render(<ChecklistStep node={node} state={state('kaer-morhen')} act={a} map={continent} />);
    choose('vengerberg');
    expect(routes().map((r) => r.getByText(/^Дорога/).textContent)).toEqual([
      'Дорога 1 из 2',
      'Дорога 2 из 2',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Я дошёл: Венгерберг' }));
    expect(a.moveTo).toHaveBeenCalledWith('vengerberg');
  });

  it('«Далее →» после выбора без «Я дошёл» — обычный переход, не moveTo', () => {
    const a = act();
    render(<ChecklistStep node={node} state={state('kaer-morhen')} act={a} map={continent} />);
    choose('vengerberg');
    fireEvent.click(screen.getByRole('button', { name: 'Далее →' }));
    expect(a.advance).toHaveBeenCalledOnce();
    expect(a.moveTo).not.toHaveBeenCalled();
  });
});
