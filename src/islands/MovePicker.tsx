// Соседи текущей локации и чем заплатить за переход (openspec add-movement-guide, группа 3, стр. 12).
// Способ оплаты только подсказка: карт и золота сайт не знает, переход отмечается одной кнопкой.
// Ниже соседей — дорога до дальней локации и необязательные счётчики карт и золота
// (openspec add-route-planner, группы 3–4).
import { useMemo, useState } from 'preact/hooks';
import type { Location } from '../lib/content-schemas';
import type { Skill } from '../lib/location-turn';
import { neighbors } from '../lib/movement';
import type { Hand } from '../lib/reach';
import { EMPTY_HAND } from './HandCounters';
import { PATH, TERRAIN, paymentText } from './move-text';
import { RoutePlanner } from './RoutePlanner';
import './MovePicker.css';

interface Props {
  map: readonly Location[];
  /** id текущей локации ведьмака. */
  location: string;
  /** Названия действий локаций по id (`location-actions`). */
  actionTitles?: Readonly<Record<string, string>> | undefined;
  onMove: (location: string) => void;
}

/** Навыки ведьмака по-русски (именительный падеж); их же показывает экран действий локации. */
export const SKILL: Record<Skill, string> = {
  combat: 'сражение',
  defense: 'защита',
  alchemy: 'алхимия',
  specialization: 'специализация',
};

export function MovePicker({ map, location, actionTitles, onMove }: Props) {
  const moves = useMemo(() => neighbors(map, location), [map, location]);
  const here = map.find((l) => l.id === location)?.name ?? location;
  // Счётчики только здесь: ручная смена локации их не сбрасывает, а уход с шага (переход, «Далее →»,
  // «Назад», новый ход, перезагрузка) размонтирует шаг. После перехода очищаются и явно: сайт не
  // знает, чем игрок заплатил, поэтому не вычитает.
  const [hand, setHand] = useState<Hand>(EMPTY_HAND);
  const move = (to: string) => {
    setHand(EMPTY_HAND);
    onMove(to);
  };
  return (
    <section class="move-picker" aria-label="Куда перейти">
      <p class="move-picker__lead">
        Соседи локации «{here}». Заплатите одним из способов, передвиньте фигурку и отметьте, куда
        пришли.
      </p>
      <ul class="move-picker__list">
        {moves.map(({ location: to, paths, payments }) => {
          const actions = to.actions.map(({ id, skill }) => {
            const title = actionTitles?.[id] ?? id;
            return skill ? `${title}: ${SKILL[skill]}` : title;
          });
          return (
            <li key={to.id} class="move-picker__item">
              <h3 class="move-picker__name">{to.name}</h3>
              <p class="move-picker__meta">
                Местность: {TERRAIN[to.terrain]} · {paths.map((p) => PATH[p]).join(' или ')}
              </p>
              {actions.length > 0 && (
                <p class="move-picker__meta">Действие: {actions.join(', ')}</p>
              )}
              <p class="move-picker__pay">Чем заплатить:</p>
              <ul class="move-picker__payments">
                {payments.map((p) => (
                  <li key={p.kind}>{paymentText(p)}</li>
                ))}
              </ul>
              {/* Имя кнопки с локацией: кнопок «Я переместился сюда» на шаге несколько. */}
              <button
                type="button"
                class="move-picker__go"
                aria-label={`Я переместился сюда: ${to.name}`}
                onClick={() => move(to.id)}
              >
                Я переместился сюда
              </button>
            </li>
          );
        })}
      </ul>
      {/* key: при смене локации ведьмака выбор дальней локации сбрасывается, счётчики — нет. */}
      <RoutePlanner
        key={location}
        map={map}
        location={location}
        onMove={move}
        hand={hand}
        onHandChange={setHand}
      />
    </section>
  );
}
