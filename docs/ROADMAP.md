# ROADMAP

> **Правило:** 1 задача = 1 сессия Claude Code = 1 ветка = 1 PR. Исключение одно — R0.1, bootstrap прямо в `main` до создания репозитория.
> **Запуск:** `/next-task` (`.claude/skills/next-task/SKILL.md`). Сессия сама выберет задачу по таблице ниже, сделает её, прогонит тесты, simplifier и code review, откроет PR и обновит таблицу. PR мержит пользователь вручную после зелёного CI. Комментарии в PR — `/pr-sweep <N>`.
> **Самодостаточность:** каждой задаче достаточно `docs/SPEC.md`, этого файла и `CLAUDE.md`. Ссылки вида «SPEC 8.5» ведут на разделы спецификации.
> **Ветка:** `<type>/<id>-<slug>`, например `feat/r2.1-wizard-engine`. Коммиты — Conventional Commits. PR: label + milestone, тело по `.github/pull_request_template.md`.
> **Общий DoD для любого PR** (не повторяется в задачах):
> - `npm run lint && npm run check && npm test && npm run build` зелёные локально и в CI;
> - **новое поведение покрыто тестами**;
> - пройдены simplifier и code review (`REVIEW.md`), important-находки исправлены;
> - контентные изменения сверены с PDF правил, страницы указаны.

## Статус задач
Источник правды о прогрессе. Обновляется **в PR самой задачи**:
- `todo` → `review` + номер PR при открытии PR;
- `review` → `done` первым коммитом следующей задачи, после того как сессия убедилась, что PR смержен.

Статусы: `todo` · `review` (PR открыт) · `done` (PR смержен) · `skipped`.

| Задача | Статус | Дата | PR |
|---|---|---|---|
| R0.1 | done | 2026-11-03 | — (bootstrap `264eba1` в `main`) |
| R0.1b | done | 2026-11-03 | #1 |
| R0.2 | done | 2026-11-03 | #2 |
| R0.3 | done | 2026-11-04 | #3 |
| R0.4 | done | 2026-11-05 | #6 |
| R1.1 | done | 2026-11-05 | #9 |
| R1.2 | done | 2026-11-05 | #10 |
| R1.3 | done | 2026-11-06 | #11 |
| R1.4 | done | 2026-11-06 | #13 |
| R1.5 | done | 2026-11-15 | #14 |
| R1.6 | done | 2026-11-15 | #15 |
| R2.1 | done | 2026-11-15 | #16 |
| R2.2 | done | 2026-11-15 | #17 |
| R2.3 | done | 2026-11-15 | #18 |
| R2.4 | done | 2026-11-15 | #19 |
| R2.5 | done | 2026-11-15 | #20 |
| R2.6 | done | 2026-11-15 | #21 |
| R2.7 | done | 2026-11-15 | #22 |
| R2.8 | done | 2026-11-15 | #24 |
| R2.9 | done | 2026-11-15 | #25 |
| R3.1 | done | 2026-11-15 | #26 |
| R3.2 | done | 2026-11-17 | #31 |
| R3.3 | done | 2026-11-17 | #32 |
| R3.4 | done | 2026-11-17 | #33 |
| R3.5 | done | 2026-11-18 | #34 |
| R4.1 | done | 2026-11-18 | #35 |
| R4.2 | done | 2026-11-19 | #36 |
| R4.3 | done | 2026-11-19 | #37 |
| R5.1 | done | 2026-11-20 | #38 |
| R5.2 | done | 2026-11-20 | #39 |
| R5.3 | done | 2026-11-24 | #44 |
| R5.4 | done | 2026-11-24 | #45 |
| R5.5 | done | 2026-12-03 | #52 |
| R6.0 | done | 2026-12-03 | #53 |
| R6.1 | done | 2026-12-03 | #54 |
| R6.2 | done | 2026-12-06 | #55 |
| R6.3 | review | 2026-12-06 | #56 |
| R6.4 | todo | | |
| R6.5 | todo | | |

## Этапы
| Этап | Milestone | Задачи |
|---|---|---|
| M0 Репозиторий и каркас | `M0 Репозиторий и каркас` | R0.1–R0.4 |
| M1 Контентная база | `M1 Контентная база` | R1.1–R1.6 |
| M2 Wizard подготовки | `M2 Wizard подготовки` | R2.1–R2.9 |
| M3 Движок и фазы I–III | `M3 Движок и фазы I–III` | R3.1–R3.5 |
| M4 Битва | `M4 Битва` | R4.1–R4.3 |
| M5 FAQ | `M5 FAQ` | R5.1–R5.5 |
| M6 PWA и polish | `M6 PWA и polish` | R6.0–R6.5 |

---

## M0 — Репозиторий и каркас

### - [x] R0.1 Bootstrap: git, документы, репозиторий на GitHub
- **Цель:** локальная папка становится публичным репозиторием `CroixANI/witcher-board-game-helper` с документацией и без PDF правил.
- **Файлы:** `.gitignore`, `.nvmrc`, `README.md`, `LICENSE`, `NOTICE.md`, `CONTRIBUTING.md`, `docs/PLAN.md` (заменить актуальным брифом из проекта), `docs/SPEC.md`, `docs/ROADMAP.md`.
- **Шаги:** SPEC 14.1 шаги 1–4 и шаг 6 без защиты ветки (labels, milestones, Pages `build_type=workflow`).
- **Готово, когда:**
  - репозиторий публичный, topics и описание заданы, wiki выключена, разрешён только squash merge;
  - `git ls-files | grep -i pdf` пусто;
  - созданы 6 labels и 7 milestones; Pages source = GitHub Actions.
- **Проверка:**
  ```bash
  gh repo view CroixANI/witcher-board-game-helper --json visibility,repositoryTopics,homepageUrl
  gh label list -R CroixANI/witcher-board-game-helper
  gh api repos/CroixANI/witcher-board-game-helper/milestones --jq '.[].title'
  gh api repos/CroixANI/witcher-board-game-helper/pages --jq .build_type   # workflow
  ```

### - [x] R0.1b Процесс сессий: CLAUDE.md, /next-task, ревью
- **Ветка:** `chore/r0.1b-session-workflow` · `infra` · M0.
- **Цель:** каждая новая сессия запускается командой `/next-task` и сама знает, где задачи, что сделано, что дальше, как тестировать и ревьюить.
- **Файлы:**
  - `CLAUDE.md`, `REVIEW.md`;
  - `.claude/skills/next-task/SKILL.md`, `.claude/skills/pr-sweep/SKILL.md`;
  - `.claude/agents/{simplifier,code-reviewer}.md`;
  - `scripts/session/*.sh` (REST-обёртки `gh api`);
  - `.github/pull_request_template.md`;
  - таблица статусов в этом файле.
- **Готово, когда:**
  - таблица статусов отражает R0.1 = done;
  - скрипты работают через REST (без GraphQL);
  - PR этой задачи открыт через `scripts/session/pr-open.sh`.
- **Проверка:** `bash -n scripts/session/*.sh`; `scripts/session/open-prs.sh` показывает этот PR; в новой сессии `/next-task` выбирает R0.2.

### - [x] R0.2 Каркас Astro + Preact, layout, тема, страницы-заглушки
- **Ветка:** `chore/r0.2-astro-scaffold` · labels `infra` · M0.
- **Цель:** собираемый сайт с base path, тёмной темой, tab bar и 8 пустыми маршрутами.
- **Файлы:** `package.json`, `package-lock.json`, `astro.config.mjs`, `tsconfig.json`, `eslint.config.js`, `.prettierrc`, `.prettierignore`, `src/layouts/BaseLayout.astro`, `src/styles/tokens.css`, `src/styles/global.css`, `src/lib/url.ts`, `src/pages/{index,about}.astro`, `src/pages/setup/index.astro`, `src/pages/turn/index.astro`, `src/pages/turn/not-my-turn/index.astro`, `src/pages/reference/index.astro`, `src/pages/rules/index.astro`, `src/pages/faq/index.astro`, `public/{favicon.svg,robots.txt}`.
- **Шаги:** SPEC 14.1 шаг 7; конфиг SPEC 12.4 (только preact); тема SPEC 12.6; футер SPEC 12.8; скрипты SPEC 13.5 (`test`: `vitest run --passWithNoTests`, `validate:content` пока не подключать).
- **Готово, когда:**
  - `npm run build` создаёт `dist/` со всеми 8 маршрутами;
  - все внутренние ссылки начинаются с `/witcher-board-game-helper/`;
  - на 360 px нет горизонтальной прокрутки;
  - `astro check` без ошибок, TS strict.
- **Проверка:** `npm run build && npx serve dist` (или `npm run preview`) → открыть в DevTools mobile 360×740, пройти по tab bar. `grep -R 'href="/' dist | grep -v witcher-board-game-helper` пусто.

### - [x] R0.3 CI, деплой, шаблоны GitHub, Dependabot
- **Ветка:** `chore/r0.3-ci-deploy` · `infra` · M0.
- **Цель:** PR проверяется CI, merge в `main` деплоит на Pages.
- **Файлы:** `.github/workflows/ci.yml` (только job `check`), `.github/workflows/deploy.yml`, `.github/ISSUE_TEMPLATE/{config.yml,faq-question.yml,rules-bug.yml}`, `.github/dependabot.yml`. (`pull_request_template.md` уже создан в R0.1b.)
- **Шаги:**
  - SPEC 13.4, 12.7, 14.1 шаг 5;
  - до записи workflow проверить актуальные мажоры: `gh api repos/withastro/action/releases/latest --jq .tag_name` (то же для `actions/checkout`, `actions/setup-node`, `actions/deploy-pages`, `actions/upload-artifact`).
- **Готово, когда:**
  - на этом PR job `check` зелёный;
  - после merge `deploy` зелёный, сайт отвечает 200;
  - Issue Forms видны в «New issue».
- **Проверка:**
  ```bash
  scripts/session/ci-wait.sh                       # job check зелёный
  gh api "repos/CroixANI/witcher-board-game-helper/actions/workflows/deploy.yml/runs?per_page=1" --jq '.workflow_runs[0] | "\(.status) \(.conclusion)"'
  curl -sI https://croixani.github.io/witcher-board-game-helper/ | head -1
  ```

### - [x] R0.4 Защита main и проверка процесса
- **Ветка:** `chore/r0.4-branch-protection` (PR с правкой README: «Сайт: <url>») · `infra` · M0.
- **Цель:** `main` защищена; процесс «ветка → PR → CI → squash» работает.
- **Шаги:** SPEC 14.1 шаг 6, блок «Защита main». Затем открыть этот PR. (Фактически защита сделана ruleset'ом через веб-интерфейс.)
- **Готово, когда:**
  - `gh api repos/CroixANI/witcher-board-game-helper/rules/branches/main --jq '[.[]|select(.type=="required_status_checks")|.parameters.required_status_checks[].context]'` → `["check"]` (защита — ruleset, см. SPEC 14.1);
  - прямой `git push origin main` отклоняется;
  - PR мержится только после зелёного `check`;
  - сайт открывается с телефона (критерий M0).
- **Проверка:** открыть URL Pages на телефоне; `git push origin HEAD:main` из тестовой ветки → ошибка protected branch.

---

## M1 — Контентная база

### - [x] R1.1 Схемы коллекций и валидатор контента
- **Ветка:** `feat/r1.1-content-schemas` · `content`, `infra` · M1.
- **Цель:** все коллекции SPEC 5.2 объявлены, есть пример на каждую, сборка падает на битом контенте.
- **Файлы:**
  - `src/content.config.ts`;
  - `src/lib/graph-checks.ts` (пока только проверки 1, 5, 7 из SPEC 13.2);
  - `scripts/validate-content.ts`, `vitest.config.ts`, `tests/unit/content.test.ts`;
  - по 1 примеру в каждой коллекции (файлы из SPEC 5.3);
  - `src/data/board-zones.ts` (таблица SPEC 11.3), `src/data/start-resources.ts` (SPEC 7.1);
  - `package.json`: `test` = `vitest run && npm run validate:content`, `prebuild` = `npm run validate:content`.
- **Готово, когда:**
  - `npm test` зелёный;
  - негативные тесты-фикстуры (`tests/fixtures/bad/*`) ломают валидацию: узел без `pages`, `next` на несуществующий id, `rules: [nope]`, FAQ `source: rulebook` без `page`, неизвестная зона.
- **Проверка:** `npm test`; временно удалить `page:` в примере правила → `npm run build` падает с понятной ошибкой.

### - [x] R1.2 SVG: иконки компонентов и действий
- **Ветка:** `feat/r1.2-svg-icons` · `content` · M1.
- **Цель:** собственный набор SVG по SPEC 9.2 и 11.2 + компонент `<Icon>`.
- **Файлы:**
  - `src/assets/svg/components/*.svg` (23 шт.);
  - `src/assets/svg/actions/*.svg` (4 перемещения + 7 действий локаций);
  - `src/assets/svg/icons/*.svg` (3 местности, 4 навыка, удар/укус, 5 абстрактных эмблем школ);
  - `src/components/Icon.astro`, `src/islands/Icon.tsx`;
  - `package.json` (`svgo`, `optimize:svg`);
  - страница-превью `src/pages/dev/icons.astro` (исключить из sitemap / `noindex`).
- **Правила:**
  - ни одного растрового фрагмента из PDF;
  - обобщённые символы (SPEC 11.1);
  - референсы — локально `docs/_ref/`, страницы 4–5, 7–8, 12, 25, 35–36.
- **Готово, когда:**
  - все файлы есть, каждый ≤ 3 КБ после svgo, у каждого `viewBox`;
  - иконки корректно выглядят в тёмной и светлой теме (`currentColor`);
  - превью-страница показывает все с подписями.
- **Проверка:** `npm run optimize:svg && find src/assets/svg -name '*.svg' -size +3k` пусто; визуально `/dev/icons/`.

### - [x] R1.3 Схема игрового поля
- **Ветка:** `feat/r1.3-board-schematic` · `content`, `setup-wizard` · M1.
- **Цель:** `board-schematic.svg` и `BoardSchematic` (Preact) с подсветкой зон.
- **Файлы:** `src/assets/svg/board/board-schematic.svg`, `src/islands/BoardSchematic.tsx`, `src/pages/dev/board.astro`, `tests/unit/board-zones.test.ts`.
- **Требования:**
  - `viewBox 0 0 200 140`, зоны и `id` строго по SPEC 11.3;
  - пропсы `zones: string[]`, `labels?: Record<zone, string>`;
  - пульс подсветки, при `prefers-reduced-motion` — без анимации;
  - у ряда подписи «у колоды +1» / «дальняя −1».
- **Готово, когда:**
  - тест: каждый id из `board-zones.ts` есть в SVG и наоборот;
  - на `/dev/board/` переключатель подсвечивает любую зону;
  - схема ≤ 25 КБ, читается на 360 px.
- **Проверка:** `npm test`; открыть `/dev/board/` на мобильном viewport.

### - [x] R1.4 Карточки правил: основы, подготовка, фазы I–III, трофеи, действия локаций
- **Ветка:** `content/r1.4-rules-part1` · `content` · M1.
- **Цель:** группы `basics`, `setup`, `phase1`, `phase2`, `phase3`, `trophies`, `location-actions` из SPEC 9.1 — около 45 файлов.
- **Файлы:** `src/content/rules/*.md`, `src/content/location-actions/*.yaml` (7), `src/content/schools/*.yaml` (5, SPEC 9.3).
- **Правила написания:**
  - пересказ своими словами, ≤ 150 слов;
  - `summary` ≤ 200 символов;
  - `important: true` для красных блоков «Важно» книги;
  - текст **каждой** карточки сверять с PDF (`pdftotext -f N -l N`).
- **Готово, когда:** все id из SPEC 9.1 этих групп существуют; `related` резолвятся; `npm test` зелёный.
- **Проверка:** скрипт `node -e` / тест сверяет список id в SPEC 9.1 с файлами (тест `rules-coverage.test.ts` парсит таблицу SPEC).

### - [x] R1.5 Карточки правил: битва
- **Ветка:** `content/r1.5-rules-battle` · `content` · M1.
- **Цель:** группа `battle` из SPEC 9.1 (~25 файлов), стр. 15, 20–28.
- **Файлы:** `src/content/rules/*.md`.
- **Готово, когда:** `rules-coverage.test.ts` проходит полностью (все id SPEC 9.1); учтены расхождения SPEC 1.2 (завершение битвы, след при поражении, ведьмачий трофей один на школу).
- **Проверка:** `npm test`; ревью по чек-листу «расхождения SPEC 1.2».

### - [x] R1.6 Компоненты и страницы `/reference/`, `/rules/`
- **Ветка:** `feat/r1.6-reference` · `content` · M1.
- **Цель:** справочник компонентов с фильтром и страницы правил.
- **Файлы:**
  - `src/content/components/*.yaml` (23, SPEC 9.2);
  - `src/components/{ComponentCard,RuleCard}.astro`;
  - `src/pages/reference/index.astro` (галерея + фильтр через radio + CSS `:has()`, работает без JS; блоки «Специализации», «Действия локаций»);
  - `src/pages/rules/index.astro`, `src/pages/rules/[id].astro`.
- **Готово, когда:**
  - фильтр «Карты / Жетоны / Прочее» работает без JS;
  - у каждого компонента — иконка, количество, «как отличить», «не путать с»;
  - каждая карточка правила имеет свою страницу со «стр. N».
- **Проверка:** `npm run build && npm run preview` → `/reference/`, `/rules/meditation/`; Lighthouse a11y ≥ 95 на `/reference/`.

---

## M2 — Wizard подготовки

### - [x] R2.1 Движок wizard'а
- **Ветка:** `feat/r2.1-wizard-engine` · `setup-wizard`, `turn-wizard` · M2.
- **Цель:** `src/lib/wizard-engine.ts` по SPEC 6 — чистый TS, 100 % ветвей покрыто тестами.
- **Файлы:**
  - `src/lib/wizard-engine.ts`, `src/lib/safe-storage.ts`;
  - `src/lib/load-graph.ts` (собирает `Graph` из коллекций `setup` / `turn`);
  - `src/lib/graph-checks.ts` (все инварианты SPEC 13.2);
  - `tests/unit/{wizard-engine,safe-storage,graph}.test.ts`.
- **Готово, когда:** все функции SPEC 6.1 реализованы; `vitest --coverage` для `wizard-engine.ts` ≥ 95 % строк; `graph-checks` ловит тупик, сироту и петлю без выхода на фикстурах.
- **Проверка:** `npx vitest run --coverage`.

### - [x] R2.2 Остров `WizardIsland`
- **Ветка:** `feat/r2.2-wizard-ui` · `setup-wizard` · M2.
- **Цель:** UI рендерит любой граф: 6 типов узлов, «Назад», «⟲ Заново», прогресс, сохранение, свёрнутые `RuleCard`, `ComponentChip`, `BoardSchematic` для `zones`.
- **Файлы:**
  - `src/islands/WizardIsland.tsx`;
  - `src/islands/steps/{Checklist,Choice,Question,Info,Loop,End}Step.tsx`;
  - `src/islands/RuleCard.tsx`;
  - `tests/unit/wizard-island.test.tsx` (`@testing-library/preact`).
- **Данные:** страница передаёт острову сериализованный граф (`JSON`) с уже отрендеренным HTML правил: Markdown → HTML на этапе сборки.
- **Готово, когда:**
  - работает на тестовом графе из 4 узлов;
  - «Назад» восстанавливает флаги;
  - перезагрузка сохраняет шаг;
  - без `localStorage` (мок бросает исключение) появляется баннер и всё работает;
  - фокус и `aria-live` по SPEC 6.7.
- **Проверка:** `npm test`; ручная проверка на `/dev/wizard/`.

### - [x] R2.3 Контент подготовки: 13 узлов
- **Ветка:** `content/r2.3-setup-steps` · `setup-wizard`, `content` · M2.
- **Цель:** `src/content/setup/s00…s12.md` по таблице SPEC 7, страница `/setup/`.
- **Файлы:** `src/content/setup/*.md`, `src/pages/setup/index.astro`.
- **Проверить по PDF стр. 6–8:**
  - тексты каждого шага;
  - варианты 2 / 3 / 4 / 5 (`showIf` у пунктов чек-листа и у `s11`).
- **Сверить R2 (ориентация ряда):** формулировки «у колоды / дальняя от колоды». Если у пользователя есть игра — уточнить на поле.
- **Готово, когда:** граф-тесты зелёные для players 2–5; у каждого шага есть `pages`, `zones` (кроме s00/s09/s12), компоненты, `warning` там, где в книге «!» или легко перепутать (s02, s05, s07, s08, s10).
- **Проверка:** `npm test`; пройти `/setup/` для 2 и 5 игроков вручную.

### - [x] R2.4 Итоговый экран, порядок планшетов, случайный первый игрок
- **Ветка:** `feat/r2.4-setup-summary` · `setup-wizard` · M2.
- **Цель:** `s12-summary` показывает таблицу SPEC 7.1 только для выбранного числа игроков и порядок выбора планшетов SPEC 7.2. В `s09` есть кнопка 🎲 (`crypto.getRandomValues`). «Перейти к ходу →» передаёт `players` в `twow:v1:params`.
- **Файлы:** `src/islands/SetupSummary.tsx`, `src/islands/RandomFirstPlayer.tsx`, `src/data/start-resources.ts`, `tests/unit/start-resources.test.ts`.
- **Готово, когда:** таблица совпадает с SPEC 7.1 для 2–5 (тест); после перехода `/turn/` не спрашивает число игроков.
- **Проверка:** `npm test`; ручной проход.

### - [x] R2.5 E2E подготовки + job `e2e` в CI
- **Ветка:** `test/r2.5-setup-e2e` · `infra`, `setup-wizard` · M2.
- **Цель:** Playwright по SPEC 13.3 (`setup.spec.ts`, `links.spec.ts`), job `e2e` в `ci.yml`, контекст `e2e` в защите `main`.
- **Файлы:** `playwright.config.ts` (projects Pixel 7, iPhone 14; `webServer: npm run preview`), `tests/e2e/{setup,links}.spec.ts`, `.github/workflows/ci.yml`.
- **Готово, когда:** e2e зелёный в CI, скриншоты и отчёт — в артефактах; `gh api …/rules/branches/main` → в `required_status_checks` контексты `check` и `e2e` (добавить `e2e` в ruleset `main`, SPEC 14.1).
- **Проверка:** `npm run build && npm run test:e2e`; `scripts/session/ci-wait.sh` (job `e2e` зелёный).


### - [x] R2.6 Research: интерактивная страница поля и ссылки на зоны
- **Ветка:** `docs/r2.6-board-page-research` · `setup-wizard`, `turn-wizard` · M2.
- **Цель:** принять решение по предложению SPEC 15.1 с учётом уже написанного кода и разложить его на задачи до того, как пишется контент хода (M3).
- **Тип:** исследование, код не пишется. Допустим одноразовый прототип в `src/pages/dev/`, если без него не ответить на вопрос; в `main` он не попадает.
- **Шаг 0 — grill me (обязательно, до research):**
  - прогнать пользователя через интервью skill'ом `grill-me`; если его нет в сессии — то же вручную, по одному вопросу через `AskUserQuestion`;
  - цель — выяснить ожидания: кто и в какой момент открывает страницу поля, какие вопросы она должна закрывать, что важнее (подготовка, ход, FAQ), что точно не нужно;
  - ответы пользователя записать в PR и учесть в решении.
- **Вход:** ответить на открытые вопросы SPEC 15.1 по фактическому коду, а не по плану:
  - `src/data/board-zones.ts`, `BoardSchematic` (R1.3);
  - коллекции `rules` и `components`, `/reference/`, `/rules/` (R1.4–R1.6);
  - рендер Markdown → HTML и `WizardIsland` (R2.2);
  - валидатор и граф-проверки (SPEC 13.2).
- **Файлы:** `docs/SPEC.md`, `docs/ROADMAP.md`. Возможен ADR в `docs/adr/`.
- **Готово, когда:**
  - SPEC 15.1 заменён утверждённым разделом (модель данных, маршруты, синтаксис ссылок, UX панели, a11y) или помечен «отклонено» с причиной;
  - в ROADMAP добавлены задачи реализации с местом в порядке выполнения;
  - критерии затронутых задач обновлены: контент хода R3.x пишется со ссылками `zone:`, FAQ R5.1 — с полем `zones`, PWA R6.1 — с кэшем новых страниц;
  - Q2 в SPEC 16 закрыт;
  - интервью (шаг 0) проведено, его итоги — в описании PR;
  - решение подтверждено пользователем в PR.
- **Проверка:** `npm run lint` (prettier для docs); ревью PR пользователем.

### - [x] R2.7 Зоны поля: подзоны, коллекция `zones`, проверки
- **Ветка:** `content/r2.7-board-zones` · `content`, `setup-wizard` · M2.
- **Цель:** у каждой зоны есть текст-контент, подзоны ряда и колод исследования, связи вычисляются при сборке (SPEC 11.5.1).
- **Файлы:**
  - `src/data/board-zones.ts` (+ поле `parent`, 6 подзон), `src/assets/svg/board/board-schematic.svg`;
  - `src/content/zones/*.yaml` (20), `src/lib/content-schemas.ts`, `src/content.config.ts`;
  - `src/lib/zone-index.ts` (зона → узлы `setup`/`turn`; FAQ — с R5.1);
  - `src/lib/graph-checks.ts`, `scripts/validate-content.ts` (инварианты 7б, 7в SPEC 13.2);
  - `tests/unit/{board-zones,zone-index,graph-checks}.test.ts`, фикстуры `tests/fixtures/bad/*`;
  - SPEC 11.3 — таблица с подзонами (координаты уточнить по стр. 7).
- **Сверка с PDF:** стр. 6–8 (раскладка), стр. 18 (модификаторы ячеек ряда), стр. 16–17 (колоды исследования и событий).
- **Готово, когда:**
  - тест: id в `zones/*.yaml` и `BOARD_ZONES` совпадают 1:1, `parent` существует, каждая подзона лежит внутри родителя;
  - каждый из 23 компонентов лежит хотя бы в одной зоне;
  - фикстуры ломают валидацию: лишний файл зоны, неизвестный `parent`, компонент без зоны;
  - `/dev/board/` подсвечивает и подзоны.
- **Проверка:** `npm test`; `/dev/board/` на 360 px.

### - [x] R2.8 Ссылки `zone:` в Markdown
- **Ветка:** `feat/r2.8-zone-links` · `content`, `infra` · M2.
- **Цель:** `[текст](zone:<id>)` в телах Markdown превращается в ссылку на `/board/#<id>`, битая ссылка ломает сборку (SPEC 11.5.2).
- **Файлы:**
  - `src/lib/zone-links.ts` (mdast-плагин Sätteri, а не remark — см. SPEC 11.5.2), `astro.config.mjs` (`markdown.processor`);
  - `scripts/validate-content.ts` (инвариант 7г);
  - `tests/unit/zone-links.test.ts`, фикстура `tests/fixtures/bad/zone-link/`;
  - CONTRIBUTING: синтаксис `zone:`.
- **Ссылки в реальном контенте** появляются в R2.9 вместе со страницей `/board/`, иначе `links.spec` упадёт на 404.
- **Готово, когда:**
  - unit-тест: ссылка получает base path, `class="zone-link"` и `data-zone`;
  - неизвестный id ломает и `npm test` (валидатор), и рендер (плагин) с понятной ошибкой: файл + id.
- **Проверка:** `npm test && npm run build`.

### - [x] R2.9 Страница `/board/` и панель зоны
- **Ветка:** `feat/r2.9-board-page` · `setup-wizard`, `content` · M2.
- **Цель:** страница поля с карточками зон и нижняя панель `ZoneSheet` на страницах чтения (SPEC 11.5.3–11.5.4).
- **Файлы:**
  - `src/pages/board/index.astro`, `src/components/ZoneCard.astro`, `src/islands/BoardPage.tsx`;
  - `src/islands/BottomSheet.tsx` (`<dialog>`, переиспользуется в R3.4), `src/islands/ZonePeek.tsx`;
  - подключение `ZonePeek` на `/rules/[id]/`, `/reference/`, `/turn/not-my-turn/` (FAQ — в R5.1);
  - ссылка «Подробнее о поле →» под `BoardSchematic` в `ChecklistStep`;
  - ссылки «Поле» на главной, в шапке `/reference/`, в футере;
  - первые ссылки `zone:` в карточках правил (например, `card-cost` → ячейки ряда);
  - `tests/unit/{bottom-sheet,zone-peek}.test.tsx`, `tests/e2e/board.spec.ts`.
- **Готово, когда:**
  - без JS `/board/#z-action-row-minus1` прокручивает к карточке и подсвечивает зону на схеме (`:target`);
  - тап по карточке подсвечивает зону и обновляет hash;
  - ссылка `zone:` на `/rules/<id>/` открывает панель, `Esc` закрывает, фокус возвращается на ссылку; без JS ведёт на `/board/#…`;
  - на 360 px нет горизонтальной прокрутки, схема не выше 40 % экрана;
  - `links.spec` проверяет `/board/` и все якоря зон.
- **Проверка:** `npm test && npm run build && npm run test:e2e`; вручную `/board/` и `/rules/card-cost/` на мобильном viewport.

---

## M3 — Движок и фазы I–III

### - [x] R3.1 Параметры, школа, старт хода
- **Ветка:** `feat/r3.1-turn-start` · `turn-wizard` · M3.
- **Цель:**
  - `turn/start.yaml` (`t-params`, `t-school`, `t-start`) по SPEC 8.2;
  - страница `/turn/` с `WizardIsland graph="turn"`;
  - `SchoolBadge` (специализация выбранной школы, раскрывается, «только текущий уровень»);
  - в меню «Сменить школу / число игроков».
- **Файлы:** `src/content/turn/start.yaml`, `src/pages/turn/index.astro`, `src/islands/SchoolBadge.tsx`, временная заглушка `turn/phase3.yaml` с `turn-end`, чтобы граф был валиден.
- **Готово, когда:** при пустых params спрашиваются оба вопроса, при заданных — сразу `t-start`; бейдж виден на каждом шаге.
- **Проверка:** `npm test`; ручной проход.

### - [x] R3.2 Фаза I и действия локаций
- **Ветка:** `content/r3.2-phase1` · `turn-wizard`, `content` · M3.
- **Цель:** `turn/phase1.yaml` и `turn/location-actions.yaml` по SPEC 8.2 и 8.4; иконки 4 способов перемещения и 7 действий.
- **Сверка с PDF:** стр. 12–14, 16–17, 35–36.
- **Готово, когда:**
  - цикл `p1-arrived ↔ p1-move-how` работает;
  - флаги `moved`, `pokerPlayed` ставятся;
  - все `la-*` возвращают в `p1-arrived`;
  - `p2-choose` пока заглушка `info` → `turn-end`;
  - узлы, где важно, куда класть или откуда брать (перемещение фигурки, жетон следа, задание), имеют `zones` (SPEC 11.5.1).
- **Проверка:** `npm test`; пройти шаги 1–8 примера SPEC 17.1.

### - [x] R3.3 Фаза II (медитация, исследование), фаза III, конец хода
- **Ветка:** `content/r3.3-phase2-3` · `turn-wizard`, `content` · M3.
- **Цель:**
  - `turn/phase2.yaml` без битвы: `b-target` пока `info` «Битва — в разработке» → `p3-discard`;
  - `turn/phase3.yaml` полностью: `p3-*`, `turn-end`, `game-won`;
  - экран «Ход завершён» → `resetTurn()`.
- **Сверка:** стр. 15–19, 29.
- **Готово, когда:**
  - `lostBattle` и `afterBattle` влияют на тексты `p3-draw` и `p3-discard` (проверено тестом с флагами);
  - после «Мой следующий ход» школа и число игроков сохранены, флаги сброшены;
  - `p3-buy` и `p3-refill` имеют `zones` с подзонами ряда (`z-action-row-plus1`, `z-action-row-minus1`), узлы исследования — подзоны колод (SPEC 11.5.1).
- **Проверка:** `npm test`; ручной проход медитации (обе ветки) и исследования (обе ветки).

### - [x] R3.4 Панель «Не забудь» и «Сейчас не мой ход»
- **Ветка:** `feat/r3.4-reminders-not-my-turn` · `turn-wizard`, `content` · M3.
- **Цель:**
  - `reminders/*.yaml` (12 пунктов SPEC 8.9) + `ReminderSheet` на общем `BottomSheet` из R2.9 (`Esc`, фокус-ловушка);
  - `not-my-turn/*.md` (9 ситуаций SPEC 8.8) + страница `/turn/not-my-turn/` (`<details>`; `showIf players` учитывается на клиенте по `twow:v1:params`, без JS видно всё);
  - ссылка «Не мой ход» на главной и в wizard'е.
- **Готово, когда:**
  - панель открывается с любого шага и с клавиатуры; при 2 игроках «Сделать ставку» скрыта;
  - тексты `not-my-turn/*.md` используют ссылки `zone:` (SPEC 11.5.2) там, где речь о месте на столе; на `/turn/not-my-turn/` они открывают `ZoneSheet`.
- **Проверка:** `npm test`; ручная проверка на 2 и 4 игроках.

### - [x] R3.5 Тест сценария хода (без битвы) + e2e
- **Ветка:** `test/r3.5-turn-tests` · `turn-wizard` · M3.
- **Цель:**
  - `tests/unit/example-turn.test.ts`: шаги 1–9 SPEC 17.1, утверждение «дошли до `b-target`»;
  - `tests/e2e/turn.spec.ts`: то же кликами + «Ход завершён» через ветку исследования;
  - все граф-инварианты для `turn` при players 2–5.
- **Готово, когда:** CI зелёный.
- **Проверка:** `npm test && npm run test:e2e`.

---

## M4 — Битва

### - [x] R4.1 Битва с монстром
- **Ветка:** `content/r4.1-battle-monster` · `turn-wizard`, `content` · M4.
- **Цель:**
  - `turn/battle-monster.yaml` по SPEC 8.5 (`b-target`, `bm-*`, `b-end-monster`);
  - заглушка `b-target` заменена;
  - `LoopStep`: счётчик хода битвы, подпись «Ходит: …», подсказка «тип атаки выбирает …» по номеру хода монстра и числу игроков (при 2 — всегда соперник).
- **Сверка:** стр. 20–27, 29, 31–32; учтены все пункты SPEC 1.2.
- **Готово, когда:**
  - все 3 исхода ведут к `b-end-monster` → `p3-discard`;
  - `bm-win-top: да` → `game-won`;
  - пункт про доп. стопку виден только при 4–5;
  - узлы с колодами и жетонами монстров имеют `zones` (`z-monster-battle-deck`, `z-monster-supply`, `z-monster-slots`).
- **Проверка:** `npm test`; ручной проход трёх исходов.

### - [x] R4.2 Битва с ведьмаком и ставки
- **Ветка:** `content/r4.2-battle-witcher` · `turn-wizard`, `content` · M4.
- **Цель:** `turn/battle-witcher.yaml` по SPEC 8.6.
- **Сверка:** стр. 15, 20–21, 27–28.
- **Готово, когда:**
  - при 2 игроках `bw-bets` и пункт ставок в `bw-end` скрыты;
  - `pokerPlayed` показывает предупреждение в `bw-check`;
  - `bw-check: нет` → `p2-choose`;
  - узел с жетоном закрытой корчмы имеет `zones: [z-map]`.
- **Проверка:** `npm test`; ручной проход для 2 и 3 игроков, оба исхода.

### - [x] R4.3 Полный пример хода стр. 30–32
- **Ветка:** `test/r4.3-example-turn-full` · `turn-wizard` · M4.
- **Цель:** `example-turn.test.ts` и `turn.spec.ts` проходят все 21 шаг SPEC 17.1 до `turn-end`. Обновить SPEC 17, если граф изменился.
- **Готово, когда:** unit и e2e зелёные; граф-инварианты зелёные для players 2–5 (из каждого узла достижим `end`).
- **Проверка:** `npm test && npm run test:e2e`.

---

## M5 — FAQ

### - [x] R5.1 Коллекция FAQ, страницы, шаблон
- **Ветка:** `feat/r5.1-faq-pages` · `faq` · M5.
- **Цель:**
  - `/faq/` (список, сгруппированный по фазе, якоря `#slug`);
  - `/faq/[slug]/`;
  - `src/content/faq/_template.md` (SPEC 10.3);
  - CONTRIBUTING: раздел «Как добавить вопрос».
- **Готово, когда:**
  - вопрос из примера SPEC 5.3 отображается; `_template.md` не попадает в коллекцию; у каждого вопроса видны источник, «стр. N» и ссылки на карточки правил;
  - в схеме FAQ есть необязательное поле `zones` (проверка по `ZONE_IDS`); у вопроса с `zones` — «Показать на поле» (`ZoneSheet`); на `/board/` в карточке зоны — «Частые вопросы здесь» (через `zone-index`);
  - `ZonePeek` подключён на `/faq/` и `/faq/[slug]/`.
- **Проверка:** `npm run build`; `ls dist/faq/`.

### - [x] R5.2 Pagefind, фильтры, кнопка «?» из wizard'а
- **Ветка:** `feat/r5.2-faq-search` · `faq` · M5.
- **Цель:** `astro-pagefind`, остров `FaqSearch` (JS API, фильтры phase/tag, URL-параметры), кнопка «?» в `WizardIsland` → `/faq/?phase=…` (SPEC 10.2).
- **Готово, когда:**
  - поиск «медитация» находит вопрос;
  - `?phase=battle` фильтрует;
  - без JS виден полный список;
  - base path корректен в индексе;
  - `/board/` в индексе, поиск «ряд карт» ведёт на `/board/#z-action-row` (sub-results по `<h2 id>`).
- **Проверка:** `tests/e2e/faq.spec.ts`; `npm run test:e2e`.

### - [x] R5.3 Стартовое наполнение FAQ (22 вопроса)
- **Ветка:** `content/r5.3-faq-seed` · `faq`, `content` · M5.
- **Цель:** 22 файла по таблице SPEC 10.4, своими словами.
- **Источники:**
  - для `official-faq` — пересказ пункта, `sourceRef`; PDF FAQ пользователь при необходимости кладёт в `docs/_ref/` (не коммитится);
  - `hand-limit-house` — по решению D6.
- **Готово, когда:** 22 файла валидны; у всех `rulebook` есть `page`; у всех есть ≥ 1 `rules`.
- **Проверка:** `npm test`; поиск по 3 случайным вопросам.
- **Статус по факту:** 18 из 22. Вопросы №12, 13, 15, 20 (`return-card-multiple`, `other-effects-order`, `action-deck-empty`, `purga-extra-card`) отвечает только официальный FAQ; его в репозитории и у пользователя нет. Добавить, когда текст FAQ будет в `docs/_ref/`.

### - [x] R5.4 Процесс пополнения: Issue Form → PR
- **Ветка:** `chore/r5.4-faq-flow` · `faq`, `infra` · M5.
- **Цель:**
  - проверить и дополнить `faq-question.yml` (поле «Теги»);
  - в README — короткая инструкция;
  - опционально workflow `faq-issue-to-pr.yml` (по label `faq-approved` создаёт ветку и черновой файл из Issue Form и открывает PR). Делать только если пользователь подтвердит, иначе пропустить.
- **Готово, когда:** тестовое Issue создано через форму, по нему вручную сделан PR `Closes #N`, после merge вопрос на сайте.
- **Проверка:** ссылка на сайт с новым вопросом.

### - [x] R5.5 «Где это лежит?» в справочнике
- **Ветка:** `feat/r5.5-where-is-it` · `content`, `faq` · M5.
- **Цель:** у карточки компонента в `/reference/` — «Где лежит: <зоны>». Связь вычисляется из `zones/*.yaml` (обратный индекс в `zone-index`), не пишется в компонентах. Тап открывает `ZoneSheet` (SPEC 11.5, отложено решением R2.6).
- **Файлы:** `src/lib/zone-index.ts`, `src/components/ComponentCard.astro`, `tests/unit/zone-index.test.ts`, `tests/e2e/board.spec.ts`.
- **Готово, когда:** у всех 23 компонентов есть «Где лежит»; тап по зоне открывает панель с подсветкой; без JS — переход на `/board/#…`.
- **Проверка:** `npm test && npm run test:e2e`.

---

## M6 — PWA и polish

### - [x] R6.0 Нестабильный e2e: отметка теряется после перезагрузки
- **Ветка:** `fix/r6.0-flaky-setup-reload` · `infra` · M6.
- **Симптом:** `tests/e2e/setup.spec.ts`, «перезагрузка на шаге ⑤ возвращает тот же шаг и отметки», проект iPhone 14 (WebKit). В CI PR #49 (коммит `f02633a`) упал дважды подряд, включая retry: после `page.reload()` шаг восстановился, а первый чекбокс остался неотмеченным. Перезапуск того же job прошёл.
- **Гипотеза (не проверена):** `WizardIsland` пишет state в `useEffect`, а Preact выполняет его отложенно (`requestAnimationFrame` / таймаут 35 мс). Если перезагрузить страницу сразу после клика, отметка не успевает попасть в `localStorage`. Тогда это не только нестабильность теста: пользователь тоже может потерять последнее действие, хотя окно очень короткое.
- **Цель:** подтвердить или опровергнуть гипотезу, устранить причину. Не маскировать сбой паузами, дополнительными retry или `skip` в тесте.
- **Файлы:** `src/islands/WizardIsland.tsx`, `tests/unit/wizard-island.test.tsx`, `tests/e2e/setup.spec.ts`.
- **Готово, когда:**
  - причина установлена и описана в PR;
  - unit-тест детерминированно воспроизводит сбой: красный до исправления, зелёный после;
  - действие, сделанное прямо перед перезагрузкой (отметка, переход), восстанавливается;
  - e2e-сценарий проходит 50 повторов подряд на iPhone 14 без retry.
- **Проверка:** `npm test && npm run build && scripts/session/e2e.sh setup.spec.ts --repeat-each=50 --retries=0`.

### - [x] R6.1 PWA / offline
- **Ветка:** `feat/r6.1-pwa` · `infra` · M6.
- **Цель:** `@vite-pwa/astro` по SPEC 12.5, свои иконки 192/512/maskable, индикатор offline в футере.
- **Готово, когда:**
  - Chrome DevTools → Application: manifest валиден, SW активен;
  - после первого визита в режиме Offline открываются все маршруты (включая `/board/`), поиск FAQ и wizard'ы; `ZoneSheet` работает офлайн;
  - на iOS «На экран Домой» работает.
- **Проверка:** e2e `offline.spec.ts` (`context.setOffline(true)` после прогрева); Lighthouse PWA installable.

### - [x] R6.2 Доступность
- **Ветка:** `fix/r6.2-a11y` · `infra` · M6.
- **Цель:** `@axe-core/playwright` на всех маршрутах и ключевых узлах wizard'ов; клавиатурная навигация; контраст AA; `prefers-reduced-motion`.
- **Готово, когда:** `a11y.spec.ts` — 0 serious/critical, включая `/board/` и открытый `ZoneSheet`; Lighthouse A11y ≥ 95 на `/`, `/setup/`, `/turn/`, `/faq/`, `/board/`.
- **Проверка:** `npm run test:e2e -- a11y`.

### - [x] R6.3 Производительность и шрифты
- **Ветка:** `perf/r6.3-budget` · `infra` · M6.
- **Цель:**
  - self-hosted subset шрифта заголовков ≤ 40 КБ;
  - JS на `/turn/` ≤ 40 КБ gzip;
  - Lighthouse mobile Perf ≥ 90;
  - бюджет проверяется скриптом `scripts/check-budget.ts` в CI.
- **Проверка:** `npm run build && npx tsx scripts/check-budget.ts`.

### - [ ] R6.4 Тестовая партия
- **Ветка:** — (без кода). Результат — issues с label `rules` / `faq`.
- **Цель:** сыграть партию (2–3 игрока), где каждый пользуется сайтом со своего телефона.
- **Чек-лист:**
  - подготовка по wizard'у от начала до конца;
  - ≥ 1 битва с монстром и, если получится, с ведьмаком;
  - проверить ориентацию ряда (риск R2);
  - записывать вопросы игроков.
- **Готово, когда:** заведены issues по всем найденным проблемам и вопросам.

### - [ ] R6.5 Правки по тестовой партии
- **Ветка:** `fix/r6.5-playtest` (или несколько PR по issue) · по меткам · M6.
- **Цель:** закрыть issues R6.4, новые вопросы → FAQ.
- **Готово, когда:** все issues M6 закрыты; README обновлён; создан релиз `v1.0.0` (`gh release create v1.0.0 --generate-notes`).
