// Узел `step`: чек-лист (галочки не блокируют «Далее»), зоны на схеме поля (SPEC 6.2).
import { url } from '../../lib/url';
import { BoardSchematic } from '../BoardSchematic';
import { MovePicker } from '../MovePicker';
import { RandomFirstPlayer } from '../RandomFirstPlayer';
import { Checklist, NextButton, type StepProps } from './shared';

export function ChecklistStep(props: StepProps) {
  const zones = props.node.zones ?? [];
  const location = props.state.witcher?.location;
  return (
    <>
      {zones.length > 0 && (
        <>
          <BoardSchematic zones={zones} class="wizard-board" />
          <a class="wizard-board-more" href={url(`board/#${zones[0]}`)}>
            Подробнее о поле →
          </a>
        </>
      )}
      <Checklist {...props} />
      {props.node.widget === 'random-first-player' && (
        <RandomFirstPlayer players={props.state.params.players} />
      )}
      {props.node.widget === 'move-picker' && props.map && location && (
        <MovePicker
          map={props.map}
          location={location}
          actionTitles={props.actionTitles}
          onMove={props.act.moveTo}
        />
      )}
      <NextButton act={props.act} />
    </>
  );
}
