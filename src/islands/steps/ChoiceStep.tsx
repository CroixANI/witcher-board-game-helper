// Узел `choice`: 2+ крупные кнопки; варианты с showIf=false скрыты (SPEC 6.2).
import { LocationActions } from '../LocationActions';
import { OptionButtons, type StepProps } from './shared';

export function ChoiceStep(props: StepProps) {
  const { node, state, map } = props;
  const location = state.witcher?.location;
  const school = state.params.school;
  return (
    <>
      {/* Действия локации ведьмака (p1-arrived); без карты или школы шаг выглядит как раньше. */}
      {node.widget === 'location-actions' && map && location && school && (
        <LocationActions
          map={map}
          location={location}
          school={school}
          flags={state.flags}
          actionTitles={props.actionTitles}
          actionPages={props.actionPages}
          schools={props.schools}
          onMark={props.act.setFlag}
        />
      )}
      <OptionButtons {...props} />
    </>
  );
}
