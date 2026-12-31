// Соседи текущей локации и чем заплатить за переход (openspec add-movement-guide, группа 3, стр. 12).
// Способ оплаты только подсказка: карт и золота сайт не знает, переход отмечается одной кнопкой.
import { useMemo } from 'preact/hooks';
import type { Location } from '../lib/content-schemas';
import type { Skill } from '../lib/location-turn';
import { neighbors, type Payment, type PathType, type Terrain } from '../lib/movement';
import './MovePicker.css';

interface Props {
  map: readonly Location[];
  /** id текущей локации ведьмака. */
  location: string;
  /** Названия действий локаций по id (`location-actions`). */
  actionTitles?: Readonly<Record<string, string>> | undefined;
  onMove: (location: string) => void;
}

const TERRAIN: Record<Terrain, string> = {
  forest: 'лес',
  mountain: 'горы',
  water: 'вода',
  any: 'все три местности',
};

/** Символ местности в родительном падеже: «1 карта с символом леса». */
const TERRAIN_CARD: Record<Terrain, string> = {
  forest: '1 карта с символом леса',
  mountain: '1 карта с символом гор',
  water: '1 карта с символом воды',
  any: '1 карта с любым символом местности',
};

const PATH: Record<PathType, string> = { land: 'по дороге', sea: 'морем' };

/** Навыки ведьмака по-русски (именительный падеж); их же показывает экран действий локации. */
export const SKILL: Record<Skill, string> = {
  combat: 'сражение',
  defense: 'защита',
  alchemy: 'алхимия',
  specialization: 'специализация',
};

function paymentText(p: Payment): string {
  switch (p.kind) {
    case 'terrain-card':
      return TERRAIN_CARD[p.terrain];
    case 'two-cards':
      return '2 любые карты';
    case 'card-and-gold':
      return '1 любая карта и 1 золото';
    case 'joker':
      return '1 карта-джокер';
  }
}

export function MovePicker({ map, location, actionTitles, onMove }: Props) {
  const moves = useMemo(() => neighbors(map, location), [map, location]);
  const here = map.find((l) => l.id === location)?.name ?? location;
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
                onClick={() => onMove(to.id)}
              >
                Я переместился сюда
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
