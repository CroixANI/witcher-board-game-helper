# Tasks

## 1. Логика перемещения

Зависит от: `add-location-map`, группа 2.
Файлы: `src/lib/movement.ts`, `tests/unit/movement.test.ts`.

- [x] 1.1 Возвращать соседей локации и способы перехода по местности цели; тесты: лес, горы, вода и тройной символ (достаточно 1 любой карты)

## 2. Логика действий локации

Зависит от: нет. Можно параллельно с группой 1.
Файлы: `src/lib/location-turn.ts`, `tests/unit/location-turn.test.ts`.

- [ ] 2.1 Возвращать действия локации с условиями и своей или чужой школой; тесты: своя школа, чужая, локация тренировки без школы
- [ ] 2.2 По флагам хода учитывать стартовую локацию, использованные действия и покер по школам; тесты на уход с возвращением и новый ход

## 3. Интерфейс перемещения

Зависит от: группа 1; `add-witcher-state`, группа 4.
Файлы: `src/islands/MovePicker.tsx`, `src/islands/MovePicker.css`, `src/islands/steps/{ChecklistStep,ChoiceStep}.tsx`, `src/islands/WizardIsland.tsx`, `src/lib/content-schemas.ts`, `src/lib/wizard-view.ts`, `src/lib/wizard-engine.ts`, `src/content/turn/phase1.yaml`, `src/lib/ui-strings/{ru,en,pl}.ts`, `tests/unit/move-picker.test.tsx`, `tests/e2e/turn.spec.ts`.

- [ ] 3.1 Показать на `p1-move-how` соседей и способы оплаты; тест: без данных карты шаг выглядит как раньше
- [ ] 3.2 По «Я переместился сюда» делать локацию текущей и открывать `p1-arrived`; e2e: два перехода и отмена

## 4. Интерфейс действий

Зависит от: группы 2 и 3.
Файлы: `src/islands/LocationActions.tsx`, `src/islands/LocationActions.css`, `src/islands/steps/ChoiceStep.tsx`, `src/islands/WizardIsland.tsx`, `src/lib/content-schemas.ts`, `src/lib/wizard-view.ts`, `src/lib/wizard-engine.ts`, `src/content/turn/phase1.yaml`, `src/lib/ui-strings/{ru,en,pl}.ts`, `tests/unit/location-actions.test.tsx`, `tests/e2e/turn.spec.ts`.

- [ ] 4.1 Показать на `p1-arrived` действия текущей локации с условиями; тест на локацию школы
- [ ] 4.2 Отмечать использованные действия и покер; e2e: уход, возвращение, новый ход
