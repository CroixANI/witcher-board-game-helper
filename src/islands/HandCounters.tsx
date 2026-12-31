// Необязательные счётчики карт и золота на шаге перемещения (openspec add-route-planner, группа 4,
// стр. 12). Состояние держит `MovePicker`: ничего не сохраняется, после перемещения и с уходом
// с шага (в том числе в конце хода) счётчики пусты.
import type { Hand } from '../lib/reach';
import './HandCounters.css';

/** Пустой ввод: экран перемещения как без счётчиков. */
export const EMPTY_HAND: Hand = { forest: 0, mountain: 0, water: 0, joker: 0, gold: 0 };

/** Предел каждого счётчика (design.md). */
export const HAND_MAX = 10;

/** Ввод заполнен, когда хотя бы один счётчик больше нуля. */
export const isFilled = (hand: Hand) => Object.values(hand).some((n) => n > 0);

const COUNTERS: readonly { key: keyof Hand; label: string }[] = [
  { key: 'forest', label: 'Карты леса' },
  { key: 'mountain', label: 'Карты гор' },
  { key: 'water', label: 'Карты воды' },
  { key: 'joker', label: 'Карты-джокеры' },
  { key: 'gold', label: 'Золото' },
];

interface Props {
  hand: Hand;
  onChange: (hand: Hand) => void;
}

export function HandCounters({ hand, onChange }: Props) {
  const set = (key: keyof Hand, n: number) => {
    if (n >= 0 && n <= HAND_MAX) onChange({ ...hand, [key]: n });
  };
  return (
    <fieldset class="hand-counters">
      <legend class="hand-counters__legend">Ваши карты и золото (необязательно)</legend>
      <p class="hand-counters__lead">
        Укажите, сколько у вас карт с каждым символом местности и золота, и здесь появятся локации,
        куда можно дойти этим ходом. Введённое нигде не сохраняется.
      </p>
      <div class="hand-counters__list">
        {COUNTERS.map(({ key, label }) => (
          // aria-disabled вместо disabled: кнопка на пределе не теряет фокус.
          <div key={key} class="hand-counters__item" role="group" aria-label={label}>
            <span class="hand-counters__label" aria-hidden="true">
              {label}
            </span>
            <button
              type="button"
              aria-label={`Меньше: ${label}`}
              aria-disabled={hand[key] === 0}
              onClick={() => set(key, hand[key] - 1)}
            >
              −
            </button>
            <output class="hand-counters__value" aria-live="polite">
              {hand[key]}
            </output>
            <button
              type="button"
              aria-label={`Больше: ${label}`}
              aria-disabled={hand[key] === HAND_MAX}
              onClick={() => set(key, hand[key] + 1)}
            >
              +
            </button>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
