// Общие части шагов wizard'а: пропсы, чек-лист, кнопки вариантов, «Далее».
import type { Location } from '../../lib/content-schemas';
import { evaluate, visibleOptions, type WizardState } from '../../lib/wizard-engine';
import type { Pages, ViewNode, ViewOption, WizardData } from '../../lib/wizard-view';

export type StepActions = {
  advance(): void;
  /** Индекс — среди видимых вариантов (`visibleOptions`). */
  choose(index: number): void;
  toggle(index: number): void;
  /** «Я переместился сюда»: локация `location` становится текущей, затем как «Далее». */
  moveTo(location: string): void;
  /** Поставить или снять флаг хода без перехода: отметки действий локации и покера. */
  setFlag(key: string, value: boolean): void;
  /** Сразу к шагу действия локации `actionId`, минуя выбор символа. */
  openAction(actionId: string): void;
  resetTurn(): void;
  restartAll(): void;
};

export type StepProps = {
  node: ViewNode;
  state: WizardState;
  act: StepActions;
  /** Карта Континента для блоков шагов; без неё шаг выглядит как раньше. */
  map?: readonly Location[] | undefined;
  /** Названия действий локаций по id. */
  actionTitles?: Readonly<Record<string, string>> | undefined;
  /** Страницы правил действий локаций по id. */
  actionPages?: Readonly<Record<string, Pages>> | undefined;
  /** Школы для названий (покер с ведьмаком, школа локации). */
  schools?: WizardData['schools'];
};

/** Номер итерации `loop`-узла («Ход N»), с 1; для других узлов — 0. */
export function loopTurn(node: ViewNode, state: WizardState): number {
  if (node.type !== 'loop' || !node.counterKey) return 0;
  return (state.counters[node.counterKey] ?? 0) + 1;
}

/** Декоративная иконка варианта или пункта: подпись — текст рядом (SPEC 6.7). */
function ItemIcon({ svg }: { svg: string | undefined }) {
  if (svg === undefined) return null;
  return (
    <span class="icon wizard-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
  );
}

/** Нативные чекбоксы (SPEC 6.7); скрытые по `showIf` пункты не показываются, индексы — исходные. */
export function Checklist({ node, state, act }: StepProps) {
  const marks = state.checked[node.id] ?? [];
  const items = (node.checklist ?? [])
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => evaluate(item.showIf, state));
  return (
    <ul class="wizard-checklist">
      {items.map(({ item, index }) => (
        <li key={index}>
          <label>
            <input
              type="checkbox"
              checked={marks.includes(index)}
              onChange={() => act.toggle(index)}
            />
            <ItemIcon svg={item.iconSvg} />
            <span class="wizard-checklist__text">{item.text}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/**
 * Свой обработчик нажатия варианта: `null` скрывает вариант, `undefined` — обычный выбор.
 * Индексы остальных вариантов для `choose` не меняются.
 */
export type OptionOverride = (option: ViewOption) => (() => void) | null | undefined;

/** Крупные кнопки-карточки вариантов (`choice`, `question`, `loop`). */
export function OptionButtons({
  node,
  state,
  act,
  inline = false,
  override,
}: StepProps & { inline?: boolean; override?: OptionOverride | undefined }) {
  const options = visibleOptions(node, state) as ViewOption[];
  return (
    <div class={inline ? 'wizard-options wizard-options--inline' : 'wizard-options'}>
      {options.map((option, i) => {
        const custom = override?.(option);
        if (custom === null) return null;
        return (
          <button
            key={option.next + i}
            type="button"
            class={option.iconSvg ? 'wizard-option wizard-option--icon' : 'wizard-option'}
            onClick={custom ?? (() => act.choose(i))}
          >
            <ItemIcon svg={option.iconSvg} />
            <span class="wizard-option__label">{option.label}</span>
            {option.hint && <span class="wizard-option__hint">{option.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function NextButton({ act }: { act: StepActions }) {
  return (
    <div class="wizard-actions">
      <button type="button" class="wizard-primary" onClick={act.advance}>
        Далее →
      </button>
    </div>
  );
}
