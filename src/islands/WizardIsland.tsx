// Остров wizard'а (SPEC 4.4, 6; ROADMAP R2.2): рендерит любой граф из `WizardData`.
// Логика переходов — в wizard-engine.ts; здесь только отрисовка, история, сохранение и фокус.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { formatPages } from '../lib/reference';
import { url } from '../lib/url';
import type { Location } from '../lib/content-schemas';
import { createSafeStorage, type SafeStorage } from '../lib/safe-storage';
import { RELOCATED_FLAG } from '../lib/location-turn';
import { initWitcher, setLocation } from '../lib/witcher-state';
import {
  advance,
  back,
  buildGraph,
  choose,
  forgetParam,
  initState,
  loadState,
  openLocationAction,
  resetTurn,
  restartAll,
  saveState,
  setFlag,
  toggleChecked,
  type Graph,
  type Params,
  type WizardState,
} from '../lib/wizard-engine';
import {
  nodeRuleIds,
  visibleAlerts,
  type Phase,
  type ViewNode,
  type WizardData,
} from '../lib/wizard-view';
import { ComponentChip } from './ComponentChip';
import { ReminderSheet } from './ReminderSheet';
import { RuleCard } from './RuleCard';
import { SchoolBadge } from './SchoolBadge';
import { TrackerPanel } from './TrackerPanel';
import { ChecklistStep } from './steps/ChecklistStep';
import { ChoiceStep } from './steps/ChoiceStep';
import { EndStep } from './steps/EndStep';
import { InfoStep } from './steps/InfoStep';
import { LoopStep } from './steps/LoopStep';
import { QuestionStep } from './steps/QuestionStep';
import { loopTurn, type StepActions, type StepProps } from './steps/shared';
import './WizardIsland.css';

const STEPS: Record<ViewNode['type'], ComponentType<StepProps>> = {
  step: ChecklistStep,
  info: InfoStep,
  choice: ChoiceStep,
  question: QuestionStep,
  loop: LoopStep,
  end: EndStep,
};

const PHASE_LABELS: Record<Phase, string> = {
  setup: 'Подготовка',
  phase1: 'Фаза I',
  phase2: 'Фаза II',
  battle: 'Битва',
  phase3: 'Фаза III',
  general: 'Ход',
};

interface Props {
  data: WizardData;
  /** Для тестов; по умолчанию — `localStorage` через safeStorage. */
  storage?: SafeStorage;
}

export function WizardIsland({ data, storage: injected }: Props) {
  const graph = useMemo(
    () => buildGraph(data.nodes, data.entry) as Graph<ViewNode>,
    [data.nodes, data.entry],
  );
  // На сервере и при гидрации — начало графа; сохранённый state читается после монтирования,
  // иначе разметка SSR и клиента разойдётся.
  const [state, setState] = useState<WizardState>(() => initState(graph, data.graph));
  const [ready, setReady] = useState(false);
  const [persistent, setPersistent] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const storage = useRef<SafeStorage | undefined>(injected);
  const [announcement, setAnnouncement] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const restartButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const confirmButton = useRef<HTMLButtonElement>(null);
  /** Последний показанный шаг (`узел#глубина истории`): его смена — переход, а не загрузка. */
  const shownStep = useRef<string | undefined>(undefined);
  /** «Да, заново» на том же шаге: шаг не меняется, но фокус должен вернуться к заголовку. */
  const focusAfterRestart = useRef(false);

  useEffect(() => {
    const s = (storage.current ??= createSafeStorage());
    setState(trackWitcher(data.map, undefined, loadState(graph, data.graph, s, data.map)));
    setPersistent(s.persistent);
    setReady(true);
  }, [graph, data.graph, data.map]);

  // До загрузки не пишем: иначе начальный state затёр бы сохранённый.
  // Именно layout-эффект: он выполняется в самом коммите, а `useEffect` Preact откладывает
  // до следующего кадра — перезагрузка сразу после клика теряла бы действие (R6.0).
  useLayoutEffect(() => {
    const s = storage.current;
    if (!ready || !s) return;
    saveState(s, state);
    setPersistent(s.persistent);
  }, [state, ready]);

  // Переход (в том числе новая итерация loop и «Назад»): фокус на заголовок и объявление
  // через aria-live (SPEC 6.7). Восстановление после загрузки и галочки — без фокуса.
  useEffect(() => {
    if (!ready) return;
    const step = `${state.current}#${state.history.length}`;
    if (
      shownStep.current !== undefined &&
      (shownStep.current !== step || focusAfterRestart.current)
    ) {
      heading.current?.focus();
      setAnnouncement(stepAnnouncement(graph.nodes.get(state.current)!, state));
    }
    shownStep.current = step;
    focusAfterRestart.current = false;
  }, [state, ready, graph]);

  // Тоже layout-эффект: отложенный выполнился бы после раннего `Esc`, перед перерисовкой, и увёл бы
  // фокус на удаляемую кнопку.
  useLayoutEffect(() => {
    if (confirming) confirmButton.current?.focus();
  }, [confirming]);

  const node = graph.nodes.get(state.current)!;
  const update = (fn: (g: Graph, s: WizardState) => WizardState) => {
    setConfirming(false);
    setMenuOpen(false);
    setState((s) => trackWitcher(data.map, s, fn(graph, s)));
  };
  const act: StepActions = {
    advance: () => update(advance),
    choose: (i) => update((g, s) => choose(g, s, i)),
    toggle: (i) => {
      setConfirming(false);
      setState((s) => toggleChecked(s, s.current, i));
    },
    // Снимок ведьмака и флагов в history берётся до смены локации, поэтому «Назад» вернёт
    // прежние. Флаг relocated отличает настоящий уход от «Далее →» на шаге перемещения.
    moveTo: (location) =>
      update((g, s) => {
        const next = advance(g, s);
        return data.map && s.witcher
          ? {
              ...setFlag(next, RELOCATED_FLAG, true),
              witcher: setLocation(data.map, s.witcher, location),
            }
          : next;
      }),
    // Отметка на месте, без перехода: как галочка, но флаг хода уходит в history при переходе.
    setFlag: (key, value) => {
      setConfirming(false);
      setState((s) => setFlag(s, key, value));
    },
    openAction: (actionId) => update((g, s) => openLocationAction(g, s, actionId)),
    resetTurn: () => update(resetTurn),
    restartAll: () => update(restartAll),
  };
  const changeLocation = (location: string) => {
    const map = data.map;
    if (!map) return;
    setConfirming(false);
    setState((s) =>
      s.witcher
        ? { ...s, witcher: setLocation(map, s.witcher, location), updatedAt: Date.now() }
        : s,
    );
  };
  const changeParam = (key: keyof Params) => update((g, s) => forgetParam(g, s, key));
  const restart = () => {
    focusAfterRestart.current = true;
    update(data.graph === 'setup' ? restartAll : resetTurn);
  };
  const cancelRestart = () => {
    setConfirming(false);
    restartButton.current?.focus();
  };
  // Esc закрывает подтверждение или меню, откуда бы ни шёл фокус (Shift+Tab уводит его из блока),
  // и возвращает фокус на кнопку, которая блок открыла. Нативный <dialog> закрывает себя сам.
  // Layout-эффект: `useEffect` ждал бы следующего кадра, и `Esc` по уже видимому блоку терялся бы.
  useLayoutEffect(() => {
    if (!confirming && !menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (confirming) return cancelRestart();
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirming, menuOpen]);

  const position = data.progress ? data.progress.indexOf(node.id) + 1 : 0;
  const total = data.progress?.length ?? 0;
  const barTitle = data.graph === 'setup' ? data.title : PHASE_LABELS[node.phase];
  const rules = nodeRuleIds(node).flatMap((id) => data.rules[id] ?? []);
  const components = (node.components ?? []).flatMap((id) => data.components[id] ?? []);
  const Step = STEPS[node.type];
  const school = state.params.school && data.schools?.[state.params.school];

  return (
    <section class="wizard" aria-label={data.title}>
      <div class="wizard-bar">
        <button
          type="button"
          class="wizard-bar__button"
          onClick={() => update(back)}
          disabled={state.history.length === 0}
        >
          ← <span class="wizard-bar__label">Назад</span>
        </button>
        <span class="wizard-bar__title">
          {barTitle}
          {position > 0 && ` ${position}/${total}`}
        </span>
        {data.reminders && <ReminderSheet reminders={data.reminders} phase={node.phase} />}
        <a
          class="wizard-bar__button wizard-bar__faq"
          href={url(`faq/?phase=${node.faqPhase ?? node.phase}`)}
        >
          ?<span class="visually-hidden"> Частые вопросы об этой фазе</span>
        </a>
        <button
          type="button"
          ref={restartButton}
          class="wizard-bar__button"
          onClick={() => {
            setMenuOpen(false);
            setConfirming(true);
          }}
          aria-expanded={confirming}
        >
          ⟲ <span class="visually-hidden">Начать </span>
          <span class="wizard-bar__label">Заново</span>
        </button>
        {data.graph === 'turn' && (
          <div class="wizard-menu">
            <button
              type="button"
              ref={menuButton}
              class="wizard-bar__button"
              onClick={() => {
                setConfirming(false);
                setMenuOpen((open) => !open);
              }}
              aria-expanded={menuOpen}
              aria-controls="wizard-menu-panel"
            >
              ☰<span class="visually-hidden"> Параметры партии</span>
            </button>
            {menuOpen && (
              <div id="wizard-menu-panel" class="wizard-menu__panel">
                <p class="wizard-menu__hint">Текущий ход начнётся заново.</p>
                <button
                  type="button"
                  onClick={() => changeParam('school')}
                  disabled={!state.params.school}
                >
                  Сменить школу
                </button>
                <button
                  type="button"
                  onClick={() => changeParam('players')}
                  disabled={!state.params.players}
                >
                  Сменить число игроков
                  {state.params.players && ` (сейчас ${state.params.players})`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {confirming && (
        <div class="wizard-confirm" role="alertdialog" aria-label="Начать заново?">
          <p>
            {data.graph === 'setup'
              ? 'Начать подготовку заново? Отметки и выбор числа игроков сбросятся.'
              : 'Начать ход заново? Школа и число игроков сохранятся.'}
          </p>
          <div class="wizard-confirm__actions">
            <button ref={confirmButton} type="button" class="wizard-primary" onClick={restart}>
              Да, заново
            </button>
            <button type="button" onClick={cancelRestart}>
              Отмена
            </button>
          </div>
        </div>
      )}

      {!persistent && (
        <p class="wizard-banner" role="status">
          Прогресс не сохранится: хранилище браузера недоступно.
        </p>
      )}

      {total > 0 && (
        <progress class="wizard-progress" max={total} value={position} aria-label="Прогресс" />
      )}

      {school && <SchoolBadge school={school} />}

      {data.map && state.witcher && (
        <TrackerPanel
          map={data.map}
          location={state.witcher.location}
          persistent={persistent}
          onChange={changeLocation}
        />
      )}

      <p class="visually-hidden" aria-live="polite">
        {announcement}
      </p>

      <article class="wizard-node" key={node.id}>
        <header class="wizard-node__header">
          <h2 ref={heading} tabIndex={-1}>
            {node.title}
          </h2>
          <span class="wizard-node__pages">{formatPages(node.pages)}</span>
        </header>
        {node.note && <p class="wizard-node__note">{node.note}</p>}
        {visibleAlerts(node, state).map((text) => (
          <p key={text} class="wizard-warning">
            <strong>⚠</strong> {text}
          </p>
        ))}

        <Step
          node={node}
          state={state}
          act={act}
          map={data.map}
          actionTitles={data.actionTitles}
          actionPages={data.actionPages}
          schools={data.schools}
        />

        {components.length > 0 && (
          <section class="wizard-components" aria-label="Компоненты">
            <ul>
              {components.map((c) => (
                <ComponentChip key={c.id} component={c} />
              ))}
            </ul>
          </section>
        )}
        {node.warning && (
          <p class="wizard-warning">
            <strong>⚠ Не перепутать:</strong> {node.warning}
          </p>
        )}
        {node.detailsHtml && (
          <details class="wizard-details">
            <summary>Подробнее</summary>
            <div dangerouslySetInnerHTML={{ __html: node.detailsHtml }} />
          </details>
        )}
        {rules.length > 0 && (
          <div class="wizard-rules">
            {rules.map((r) => (
              <RuleCard key={r.id} rule={r} />
            ))}
          </div>
        )}
      </article>

      {data.graph === 'turn' && (
        <p class="wizard-aside">
          <a href={url('turn/not-my-turn')}>Сейчас не мой ход →</a>
        </p>
      )}
    </section>
  );
}

/**
 * Локация ведьмака без отдельного включения: как только известна школа, а сохранённой локации
 * нет, ведьмак стоит в локации школы (стр. 8). Если выбор школы переиграли («Назад» и другая
 * школа), а ведьмак всё ещё в локации прежней школы, он переходит в локацию новой.
 *
 * Записи history, положенные до появления ведьмака, не имеют снимка, и «Назад» на них оставил бы
 * ручную правку локации. Поэтому все они получают снимок с локацией школы. При смене школы так
 * же заменяются снимки с локацией прежней школы.
 */
function trackWitcher(
  map: readonly Location[] | undefined,
  prev: WizardState | undefined,
  next: WizardState,
): WizardState {
  const school = next.params.school;
  if (!map || !school) return next;
  const was = prev?.params.school;
  const stillAtOldHome =
    was !== undefined &&
    was !== school &&
    next.witcher?.location === map.find((l) => l.school === was)?.id;
  if (next.witcher && !stillAtOldHome) return next;
  const witcher = initWitcher(map, school);
  const history = next.history.map((entry) =>
    !entry.witcher || (stillAtOldHome && entry.witcher.location === next.witcher?.location)
      ? { ...entry, witcher: { ...witcher } }
      : entry,
  );
  return { ...next, witcher, history };
}

function stepAnnouncement(node: ViewNode, state: WizardState): string {
  const turn = loopTurn(node, state);
  return turn > 0 ? `Шаг: ${node.title}, ход ${turn}` : `Шаг: ${node.title}`;
}
