# Tasks

## 1. Модель состояния

Зависит от: нет.
Файлы: `src/lib/witcher-state.ts`, `tests/unit/witcher-state.test.ts`.

- [x] 1.1 Реализовать локацию и золото с начальными значениями по школе, числу игроков и месту; тест: 3 игрока, второй по очереди, золото 4
- [x] 1.2 Реализовать сохранение, правку, сброс и запрет отрицательного золота; тесты покрывают недоступный `localStorage`

## 2. История движка и отмена

Зависит от: группа 1.
Файлы: `src/lib/wizard-engine.ts`, `tests/unit/wizard-engine.test.ts`.

- [x] 2.1 Включить снимок состояния в запись истории; тест: «Назад» возвращает локацию, золото и флаги
- [x] 2.2 Сохранять состояние при «Ход завершён» и удалять при новой партии; тесты на оба случая

## 3. Убрать золото из модели

Зависит от: группа 2.
Файлы: `src/lib/witcher-state.ts`, `src/lib/wizard-engine.ts`, `tests/unit/witcher-state.test.ts`, `tests/unit/wizard-engine.test.ts`.

- [x] 3.1 Оставить в состоянии только локацию: убрать `gold`, `changeGold` и параметры числа игроков и места у `initWitcher`; тесты: в сохранённой записи и снимках золота нет
- [x] 3.2 Старая запись с полем `gold` загружается, поле отбрасывается; тест

## 4. Панель текущей локации

Зависит от: группа 3; `add-location-map`, группа 3.
Файлы: `src/islands/TrackerPanel.tsx`, `src/islands/TrackerPanel.css`, `src/islands/WizardIsland.tsx`, `src/lib/load-wizard-data.ts`, `src/lib/wizard-view.ts`, `src/lib/ui-strings/{ru,en,pl}.ts`, `tests/unit/tracker-panel.test.tsx`, `tests/unit/wizard-island.test.tsx`, `tests/e2e/turn.spec.ts`.

- [x] 4.1 Показать локацию на шагах хода, без сохранённой брать локацию школы; тест на все пять школ
- [x] 4.2 Добавить ручной выбор локации и предупреждение о недоступном хранилище; e2e: выбор сохраняется после перезагрузки, «Назад» его отменяет
