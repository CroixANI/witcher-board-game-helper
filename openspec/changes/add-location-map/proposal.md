# Proposal

## Why

Подсказки о перемещении и действиях невозможны без данных о карте Континента, а их в репозитории нет.

## What Changes

- Схема и проверки данных карты: локации, местность, пути, действия, школы.
- Местность «любая» для локации с тройным символом.
- Заполненные данные базовой игры, сверенные владельцем с полем.

Это первый из четырёх changes трекера ведьмака: `add-location-map`, `add-witcher-state`, `add-movement-guide`, `add-route-planner`.

## Capabilities

### New Capabilities
- `location-map`: данные о локациях и путях Континента и проверки их целостности.

### Modified Capabilities

Нет.

## Impact

`src/content/map/`, `src/content.config.ts`, `src/lib/content-schemas.ts`, `scripts/validate-content.ts`.

## Вне объёма

Локации дополнения (острова 19–21), состояние ведьмака, любые изменения интерфейса, графическая схема карты.
