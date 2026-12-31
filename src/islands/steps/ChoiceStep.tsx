// Узел `choice`: 2+ крупные кнопки; варианты с showIf=false скрыты (SPEC 6.2).
import { locationTurn } from '../../lib/location-turn';
import { LocationActions } from '../LocationActions';
import { OptionButtons, type OptionOverride, type StepProps } from './shared';

/** Выбор символа действия локации: с известной локацией ведьмака он не нужен. */
export const LOC_ACTION_CHOICE = 'p1-loc-action';

export function ChoiceStep(props: StepProps) {
  const { node, state, map, act } = props;
  const location = state.witcher?.location;
  const school = state.params.school;
  // Действия локации ведьмака (p1-arrived); без карты или школы шаг выглядит как раньше.
  const known = node.widget === 'location-actions' && map && location && school;
  let override: OptionOverride | undefined;
  if (known) {
    // «Действие локации» ведёт к действию этой локации; до перемещения и после отметки
    // «Выполнено» вариант скрыт (стр. 13).
    const action = locationTurn(map, location, school, state.flags).actions.find(
      (a) => a.status === 'available',
    );
    override = (option) => {
      if (option.next !== LOC_ACTION_CHOICE) return undefined;
      return action ? () => act.openAction(action.id) : null;
    };
  }
  return (
    <>
      {known && (
        <LocationActions
          map={map}
          location={location}
          school={school}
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
