// Действия текущей локации и ограничения хода (openspec add-movement-guide, группа 4; стр. 13, 35, 36).
// Стоимость и выигрыш только подсказка: золото не спрашивается и не меняется. Отметки «Выполнено»
// и «Сыграли» это флаги хода (`used:<локация>`, `poker:<школа>`), их сбрасывают «Назад» и новый ход.
import { useMemo } from 'preact/hooks';
import type { Location } from '../lib/content-schemas';
import {
  locationTurn,
  RELOCATED_FLAG,
  pokerFlag,
  usedFlag,
  type ActionTerm,
  type Availability,
  type Skill,
} from '../lib/location-turn';
import { formatPages } from '../lib/reference';
import type { Flags, Params, School } from '../lib/wizard-engine';
import type { Pages, WizardData } from '../lib/wizard-view';
import { SKILL } from './MovePicker';
import './LocationActions.css';

interface Props {
  map: readonly Location[];
  /** id текущей локации ведьмака. */
  location: string;
  /** Школа игрока. */
  school: School;
  /** Число игроков: соперников на одного меньше. */
  players?: Params['players'];
  flags: Readonly<Flags>;
  /** Названия действий локаций по id (`location-actions`). */
  actionTitles?: Readonly<Record<string, string>> | undefined;
  /** Страницы правил действий локаций по id. */
  actionPages?: Readonly<Record<string, Pages>> | undefined;
  schools?: WizardData['schools'];
  /** Поставить (`true`) или снять отметку флага хода. */
  onMark: (flag: string, value: boolean) => void;
}

const gold = (n: number): string => `${n} ${n === 1 ? 'золото' : 'золота'}`;

function termText(t: ActionTerm): string {
  switch (t.kind) {
    case 'skill-at-most-level':
      return `Навык «${SKILL[t.skill]}» не выше уровня ведьмака`;
    case 'stake':
      return `Ставка ${gold(t.gold)}, выигрыш ${gold(t.win)}`;
    case 'price-skill-plus-one':
      return 'Цена в золоте: значение навыка + 1';
    case 'gain':
      return `Сразу +${gold(t.gold)}`;
    case 'monster-without-trail-or-hunt':
      return 'Монстр, на которого у вас нет ни следа, ни задания на выслеживание';
    case 'card-cost-at-most-removed-plus-one':
      return 'Карта из ряда не дороже убранной + 1, без модификаторов ячеек';
    case 'gain-if-no-gold':
      return `+${gold(t.gold)}, только если у вас 0 золота`;
  }
}

/** Навыки на выбор у тренировки: специализация есть только в списке своей школы. */
function skillsText(skills: readonly Skill[], own: boolean): string {
  const names = skills.map((s) => SKILL[s]);
  const list = `${names.slice(0, -1).join(', ')} или ${names.at(-1)}`;
  return own
    ? `Навык на выбор: ${list}`
    : `Навык на выбор: ${list}; специализация — только в своей школе`;
}

/** Кнопка-переключатель отметки; до перемещения и без свободных соперников отмечать нечего. */
function Mark(props: {
  status: Availability | 'no-rivals';
  text: string;
  name: string;
  onToggle: (value: boolean) => void;
}) {
  if (props.status === 'not-moved' || props.status === 'no-rivals') return null;
  const used = props.status === 'used';
  return (
    <button
      type="button"
      class="location-actions__mark"
      aria-pressed={used}
      aria-label={`${props.text}: ${props.name}`}
      onClick={() => props.onToggle(!used)}
    >
      <span aria-hidden="true">{used ? '✓ ' : ''}</span>
      {props.text}
    </button>
  );
}

export function LocationActions(props: Props) {
  const { map, location, school, players, flags, schools } = props;
  const turn = useMemo(
    () => locationTurn(map, location, school, flags, players),
    [map, location, school, flags, players],
  );
  const schoolName = (id: string): string => schools?.[id as School]?.name ?? id;
  const own = turn.school?.own ?? false;
  const markAction = (value: boolean) => props.onMark(usedFlag(location), value);

  return (
    <section class="location-actions" aria-label="Что можно сделать здесь">
      <p class="location-actions__lead">
        Локация «{turn.location.name}»
        {turn.school && ` — ${own ? 'ваша школа' : 'чужая школа'} (${schoolName(turn.school.id)})`}.
        Стоимость и выигрыш — подсказка: золото считаете вы.
      </p>
      {!flags[RELOCATED_FLAG] && (
        <p class="location-actions__warning">
          Вы ещё не перемещались в этом ходу: в локации, где начат ход, действовать нельзя (стр.
          13).
        </p>
      )}

      <h3 class="location-actions__heading">Действие локации</h3>
      {turn.actions.length === 0 ? (
        <p class="location-actions__meta">У этой локации нет действия.</p>
      ) : (
        <ul class="location-actions__list">
          {turn.actions.map((action) => {
            const title = props.actionTitles?.[action.id] ?? action.id;
            const name = action.skill ? `${title}: ${SKILL[action.skill]}` : title;
            const pages = props.actionPages?.[action.id];
            return (
              <li key={action.id} class="location-actions__item">
                <h4 class="location-actions__name">
                  {name}
                  {pages !== undefined && (
                    <span class="location-actions__pages"> · {formatPages(pages)}</span>
                  )}
                </h4>
                <ul class="location-actions__terms">
                  {action.skills && <li>{skillsText(action.skills, own)}</li>}
                  {action.terms.map((t) => (
                    <li key={t.kind}>{termText(t)}</li>
                  ))}
                </ul>
                {action.status === 'used' && (
                  <p class="location-actions__used">Уже выполнено в этом ходу</p>
                )}
                <Mark status={action.status} text="Выполнено" name={name} onToggle={markAction} />
              </li>
            );
          })}
        </ul>
      )}

      <h3 class="location-actions__heading">Покер с ведьмаком</h3>
      <p class="location-actions__meta">
        С ведьмаком в этой локации, если у обоих есть золото; с каждой школой — одна партия за ход
        (стр. 13, 14).
      </p>
      {turn.poker.some((p) => p.status === 'no-rivals') && (
        <p class="location-actions__meta">
          Партии со всеми другими игроками в этом ходу уже сыграны.
        </p>
      )}
      <ul class="location-actions__list location-actions__list--poker">
        {turn.poker.map(({ school: rival, status }) => (
          <li key={rival} class="location-actions__rival">
            <span class="location-actions__rival-name">{schoolName(rival)}</span>
            {status === 'used' && (
              <span class="location-actions__used">уже играли в этом ходу</span>
            )}
            <Mark
              status={status}
              text="Сыграли"
              name={schoolName(rival)}
              onToggle={(value) => props.onMark(pokerFlag(rival), value)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
