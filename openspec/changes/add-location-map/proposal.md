# Proposal

## Why

Подсказки о перемещении и действиях невозможны без данных о карте Континента, а их в репозитории нет.

## What Changes

- Схема и проверки данных карты: локации, местность, пути, действия, школы.
- Заполненные данные базовой игры, сверенные владельцем с полем.

Это первый из трёх changes трекера ведьмака: `add-location-map`, `add-witcher-state`, `add-movement-guide`.

## Capabilities

### New Capabilities
- `location-map`: данные о локациях и путях Континента и проверки их целостности.

### Modified Capabilities

Нет.

## Impact

`src/content/map/`, `src/content.config.ts`, `src/lib/content-schemas.ts`, `scripts/validate-content.ts`.

## Вне объёма

Состояние ведьмака, любые изменения интерфейса, графическая схема карты.
