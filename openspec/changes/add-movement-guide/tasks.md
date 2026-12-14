# Tasks

## 1. Логика перемещения

Зависит от: нет (предыдущие changes слиты).
Файлы: `src/lib/movement.ts`, `tests/unit/movement.test.ts`.

- [ ] 1.1 Возвращать соседей текущей локации и четыре варианта оплаты, «карта и золото» недоступен при 0 золота; тесты на лес и 0 золота

## 2. Логика действий локации

Зависит от: нет. Можно параллельно с группой 1.
Файлы: `src/lib/location-turn.ts`, `tests/unit/location-turn.test.ts`.

- [ ] 2.1 Возвращать действия локации с ценой и своей или чужой школой; тесты на обе школы
- [ ] 2.2 Учитывать стартовую локацию, использованные действия и покер по школам; тесты на уход с возвращением и новый ход

## 3. Интерфейс перемещения

Зависит от: группа 1.
Файлы: `src/islands/MovePicker.tsx`, `src/islands/MovePicker.css`, `src/islands/steps/{ChecklistStep,ChoiceStep}.tsx`, `src/lib/content-schemas.ts`, `src/lib/wizard-view.ts`, `src/content/turn/phase1.yaml`, `src/lib/ui-strings/{ru,en,pl}.ts`, `tests/unit/move-picker.test.tsx`, `tests/e2e/turn.spec.ts`.

- [ ] 3.1 Показать соседей и оплату на `p1-move-how`; без отслеживания шаг выглядит как раньше (тест)
- [ ] 3.2 Запоминать переход после подтверждения оплаты; e2e: два перехода и отмена

## 4. Интерфейс действий

Зависит от: группы 2 и 3.
Файлы: `src/islands/LocationActions.tsx`, `src/islands/LocationActions.css`, `src/islands/steps/ChoiceStep.tsx`, `src/lib/wizard-view.ts`, `src/content/turn/phase1.yaml`, `src/lib/ui-strings/{ru,en,pl}.ts`, `tests/unit/location-actions.test.tsx`, `tests/e2e/turn.spec.ts`.

- [ ] 4.1 Показать на `p1-arrived` действия текущей локации с ценой; тест на локацию школы
- [ ] 4.2 Отмечать использованные действия и покер; e2e: уход, возвращение, новый ход
- [ ] 4.3 Предлагать изменение золота для действий с известной суммой (суммы из `src/content/location-actions/`); тест: без подтверждения золото не меняется

## 5. SPEC и итоговая проверка

Зависит от: группа 4.
Файлы: `docs/SPEC.md`, `openspec/ideas.md`.

- [ ] 5.1 Описать новые блоки фазы I в SPEC и отметить сделанные идеи в `ideas.md`
- [ ] 5.2 Прогнать все проверки проекта; wizard без отслеживания работает как раньше
