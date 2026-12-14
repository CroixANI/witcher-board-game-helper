# Proposal

## Why

Зная локацию и золото, wizard может подсказать, куда пойти, чем оплатить и что там сделать.

## What Changes

- Фаза I показывает соседние локации с вариантами оплаты и запоминает выбор.
- Показывает действия текущей локации, их стоимость и ограничения хода.

Зависит от changes `add-location-map` и `add-witcher-state`.

## Capabilities

### New Capabilities
- `movement-guide`: подсказки по перемещению в соседние локации.
- `location-action-guide`: действия текущей локации и ограничения хода.

### Modified Capabilities

Нет.

## Impact

`src/lib/`, `src/islands/`, `src/content/turn/phase1.yaml`, `src/lib/ui-strings/`.

## Вне объёма

Маршрут до цели, монстры, задания и следы, закрытые корчмы, схема карты, фильтр по картам: см. `openspec/ideas.md`.
