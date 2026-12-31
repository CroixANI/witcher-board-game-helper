// Дорога до дальней локации на шаге перемещения (openspec add-route-planner, группы 3–4, стр. 12):
// все кратчайшие дороги по шагам, их цена без ввода карт и отметка «Я дошёл». С введёнными картами
// и золотом ниже — куда можно дойти этим ходом; соседи и выбор дальней локации при этом остаются.
// «Я дошёл» — тот же переход, что «Я переместился сюда»: действия по пути не предлагаются,
// для них игрок идёт по шагам кнопками соседей.
import { useMemo, useState } from 'preact/hooks';
import type { Location } from '../lib/content-schemas';
import type { Terrain } from '../lib/movement';
import { reachable, type Hand } from '../lib/reach';
import { routePrice, shortestRoutes, type Route } from '../lib/route';
import { EMPTY_HAND, HandCounters, isFilled } from './HandCounters';
import { PATH, TERRAIN, paymentText } from './move-text';
import './RoutePlanner.css';

interface Props {
  map: readonly Location[];
  /** id текущей локации ведьмака: откуда начинается дорога. */
  location: string;
  /** Отметить, что ведьмак дошёл до конечной локации. */
  onMove: (location: string) => void;
  /** Введённые карты и золото; хранит их `MovePicker`, чтобы смена локации их не сбрасывала. */
  hand?: Hand;
  /** Без него счётчиков нет. */
  onHandChange?: (hand: Hand) => void;
}

/** Местность в родительном падеже: «по 1 карте с символом гор». */
const TERRAIN_OF: Record<Terrain, string> = {
  forest: 'леса',
  mountain: 'гор',
  water: 'воды',
  any: 'любой местности',
};

/** Форма слова для числа `n`: 1 карта, 2 карты, 5 карт. */
export function plural(n: number, one: string, few: string, many: string): string {
  const d = n % 10;
  const dd = n % 100;
  if (d === 1 && dd !== 11) return one;
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return few;
  return many;
}

const anyCards = (n: number) => `${n} ${plural(n, 'любая карта', 'любые карты', 'любых карт')}`;
const gold = (n: number) => `${n} ${plural(n, 'золото', 'золота', 'золота')}`;
const jokers = (n: number) => `${n} ${plural(n, 'карта-джокер', 'карты-джокера', 'карт-джокеров')}`;
const terrainCards = (n: number, t: Terrain) =>
  `${n} ${plural(n, 'карта', 'карты', 'карт')} с символом ${TERRAIN_OF[t]}`;

/** Потраченное словами: «1 карта с символом гор и 1 золото». */
export function spentText(spent: Hand): string {
  const parts = [
    ...(['forest', 'mountain', 'water'] as const).flatMap((t) =>
      spent[t] ? [terrainCards(spent[t], t)] : [],
    ),
    ...(spent.joker ? [jokers(spent.joker)] : []),
    ...(spent.gold ? [gold(spent.gold)] : []),
  ];
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} и ${parts.at(-1)}` : parts.join('');
}

/** Куда можно дойти по введённым картам и золоту и чем платить на каждом шаге. */
function ReachList({ map, location, hand, onMove }: Required<Omit<Props, 'onHandChange'>>) {
  const reaches = useMemo(() => reachable(map, location, hand), [map, location, hand]);
  return (
    <section class="route-planner__reach" aria-label="Куда можно дойти этим ходом">
      {reaches.length === 0 ? (
        <p class="route-planner__lead">
          С этими картами и золотом этим ходом никуда не дойти. Шаг стоит 1 карту с символом
          местности, 2 любые карты, 1 карту и 1 золото или 1 карту-джокер.
        </p>
      ) : (
        <>
          <p class="route-planner__lead">
            Куда можно дойти этим ходом. Каждая карта и монета тратится один раз; показан способ,
            где карт уходит меньше всего, но платить можно и по-другому.
          </p>
          <ul class="route-planner__routes">
            {reaches.map(({ location: to, steps, spent }) => (
              <li key={to.id} class="route-planner__place">
                <p class="route-planner__title">{to.name}</p>
                <ol class="route-planner__steps">
                  {steps.map((step, i) => (
                    <li key={`${i}>${step.move.location.id}`}>
                      <strong>{step.move.location.name}</strong> — {spentText(step.spent)}
                    </li>
                  ))}
                </ol>
                {steps.length > 1 && <p class="route-planner__total">Всего: {spentText(spent)}.</p>}
                <button
                  type="button"
                  class="route-planner__go"
                  aria-label={`Я дошёл: ${to.name}`}
                  onClick={() => onMove(to.id)}
                >
                  Я дошёл
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function RoutePrice({ route }: { route: Route }) {
  const price = routePrice(route);
  return (
    <ul class="route-planner__price">
      <li>
        По 1 карте с символом местности на шаг:{' '}
        {price.terrainCards.map((t) => TERRAIN_OF[t]).join(', ')}.
      </li>
      <li>
        Недостающую карту на шаге заменят: {price.substitutes.map(paymentText).join(', или ')}.
      </li>
      <li>
        Совсем без карт местности: {anyCards(price.anyCards)}, или{' '}
        {anyCards(price.cardsAndGold.cards)} и {gold(price.cardsAndGold.gold)}, или{' '}
        {jokers(price.jokers)}.
      </li>
    </ul>
  );
}

export function RoutePlanner({ map, location, onMove, hand = EMPTY_HAND, onHandChange }: Props) {
  const [target, setTarget] = useState('');
  const options = useMemo(
    () =>
      map.filter((l) => l.id !== location).toSorted((a, b) => a.name.localeCompare(b.name, 'ru')),
    [map, location],
  );
  const goal = options.find((l) => l.id === target);
  const routes = useMemo(
    () => (goal ? shortestRoutes(map, location, goal.id) : []),
    [map, location, goal],
  );

  return (
    <div class="route-planner">
      <label class="route-planner__field">
        <span class="route-planner__label">Куда-то дальше</span>
        <select
          value={target}
          onChange={(e) => setTarget((e.currentTarget as HTMLSelectElement).value)}
        >
          <option value="">Выберите локацию</option>
          {options.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      {goal && routes.length === 0 && (
        <p class="route-planner__lead">До локации «{goal.name}» дороги нет.</p>
      )}
      {goal && routes.length > 0 && (
        <>
          <p class="route-planner__lead">
            Кратчайшая дорога до локации «{goal.name}»: шагов — {routes[0]!.length}. Платите за
            каждый шаг. Чтобы выполнить действие по пути, переходите по шагам кнопками соседей.
          </p>
          <ul class="route-planner__routes">
            {routes.map((route, i) => (
              <li key={route.map((m) => m.location.id).join('>')} class="route-planner__route">
                {routes.length > 1 && (
                  <p class="route-planner__title">
                    Дорога {i + 1} из {routes.length}
                  </p>
                )}
                <ol class="route-planner__steps">
                  {route.map(({ location: to, paths }) => (
                    <li key={to.id}>
                      <strong>{to.name}</strong> — {TERRAIN[to.terrain]},{' '}
                      {paths.map((p) => PATH[p]).join(' или ')}:{' '}
                      {paymentText({ kind: 'terrain-card', terrain: to.terrain })}
                    </li>
                  ))}
                </ol>
                <RoutePrice route={route} />
              </li>
            ))}
          </ul>
          <button
            type="button"
            class="route-planner__go"
            aria-label={`Я дошёл: ${goal.name}`}
            onClick={() => onMove(goal.id)}
          >
            Я дошёл
          </button>
        </>
      )}
      {onHandChange && <HandCounters hand={hand} onChange={onHandChange} />}
      {isFilled(hand) && <ReachList map={map} location={location} hand={hand} onMove={onMove} />}
    </div>
  );
}
