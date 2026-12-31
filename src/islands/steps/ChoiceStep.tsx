// Узел `choice`: 2+ крупные кнопки; варианты с showIf=false скрыты (SPEC 6.2).
import { locationTurn, RELOCATED_FLAG } from '../../lib/location-turn';
import { LocationActions } from '../LocationActions';
import { OptionButtons, type OptionOverride, type StepProps } from './shared';

/** Выбор символа действия локации: с известной локацией ведьмака он не нужен. */
export const LOC_ACTION_CHOICE = 'p1-loc-action';
/** Покер с ведьмаком: доступен, пока есть школа, с которой в этом ходу не играли. */
export const POKER_CHOICE = 'p1-poker-check';
/** Выполнение задания. */
export const QUEST_CHOICE = 'p1-quest';

/** Варианты, доступные только после перемещения в этом ходу (стр. 13). */
const AFTER_MOVE: ReadonlySet<string> = new Set([LOC_ACTION_CHOICE, POKER_CHOICE, QUEST_CHOICE]);

export function ChoiceStep(props: StepProps) {
  const { node, state, map, act } = props;
  const location = state.witcher?.location;
  const school = state.params.school;
  // Действия локации ведьмака (p1-arrived); без карты или школы шаг выглядит как раньше.
  const known = node.widget === 'location-actions' && map && location && school;
  let override: OptionOverride | undefined;
  if (known) {
    // В локации, где начат ход, действовать нельзя: до перемещения скрыты действие локации,
    // покер и задание (стр. 13). «Действие локации» ведёт к действию этой локации и скрыт после
    // отметки «Выполнено»; покер скрыт, когда
    // партии со всеми другими игроками уже сыграны (стр. 13, 14).
    const relocated = Boolean(state.flags[RELOCATED_FLAG]);
    const turn = locationTurn(map, location, school, state.flags, state.params.players);
    const action = turn.actions.find((a) => a.status === 'available');
    const rivalLeft = turn.poker.some((p) => p.status === 'available');
    override = (option) => {
      if (!AFTER_MOVE.has(option.next)) return undefined;
      if (!relocated) return null;
      if (option.next === LOC_ACTION_CHOICE) return action ? () => act.openAction(action.id) : null;
      if (option.next === POKER_CHOICE && !rivalLeft) return null;
      return undefined;
    };
  }
  return (
    <>
      {known && (
        <LocationActions
          map={map}
          location={location}
          school={school}
          players={state.params.players}
          flags={state.flags}
          actionTitles={props.actionTitles}
          actionPages={props.actionPages}
          schools={props.schools}
          onMark={act.setFlag}
        />
      )}
      <OptionButtons {...props} override={override} />
    </>
  );
}
