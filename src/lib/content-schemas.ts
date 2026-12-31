/**
 * Zod-схемы коллекций контента (SPEC 5.2).
 *
 * Схемы не зависят от `astro:content`, чтобы ими пользовались и Astro (`src/content.config.ts`),
 * и `scripts/validate-content.ts` (tsx / Vitest). Ссылки на другие коллекции передаются
 * объектом `ref` ({ rules, components }): Astro подставляет `reference()`, валидатор — проверку по реальным id.
 */
import { z } from 'astro/zod';
import { ZONE_IDS } from '../data/board-zones';

// ── общие типы ────────────────────────────────────────────
export const Page = z.number().int().min(1).max(36); // стр. книги правил
export const Pages = z.union([Page, z.array(Page).nonempty()]);
export const Expansion = z.enum(['base']).default('base'); // задел под дополнения
export const Phase = z.enum(['setup', 'phase1', 'phase2', 'battle', 'phase3', 'general']);
export const PlayerCount = z.number().int().min(2).max(5);
export const Id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/); // kebab-case
/** id зоны поля из `src/data/board-zones.ts`. */
export const ZoneId = z.string().refine((id) => ZONE_IDS.has(id), {
  error: (iss) => `неизвестная зона ${String(iss.input)}`,
});

/** Условие показа узла / варианта / перехода. Все поля через AND, массив = OR значений. */
export const Condition = z
  .object({
    players: z.array(PlayerCount).nonempty().optional(),
    flags: z.record(z.string(), z.boolean()).optional(), // { lostBattle: true }
    anyFlag: z.array(z.string()).nonempty().optional(), // хотя бы один флаг истинен
    missingParam: z.enum(['players', 'school']).optional(), // параметр ещё не задан
  })
  .strict();

/** Коллекции, на которые можно ссылаться из других коллекций. */
export type RefCollection = 'rules' | 'components';

/** Где лежат файлы коллекции (папка внутри `src/content/`, расширение, исключения). */
export type CollectionLayout = { dir: string; ext: string; exclude?: readonly string[] };

export const COLLECTIONS = {
  rules: { dir: 'rules', ext: '.md' },
  components: { dir: 'components', ext: '.yaml' },
  schools: { dir: 'schools', ext: '.yaml' },
  locationActions: { dir: 'location-actions', ext: '.yaml' },
  setup: { dir: 'setup', ext: '.md' },
  turn: { dir: 'turn', ext: '.yaml' },
  reminders: { dir: 'reminders', ext: '.yaml' },
  notMyTurn: { dir: 'not-my-turn', ext: '.md' },
  faq: { dir: 'faq', ext: '.md', exclude: ['_template.md'] },
  zones: { dir: 'zones', ext: '.yaml' },
} as const satisfies Record<string, CollectionLayout>;

export type CollectionName = keyof typeof COLLECTIONS;

// ── карта Континента: один файл со списком локаций, а не «файл = запись» (add-location-map) ──
/** Путь к файлу карты внутри `src/content/`. */
export const LOCATION_MAP_FILE = 'map/continent.yaml';

/** Четыре навыка ведьмака (rules/skills.md). */
export const Skill = z.enum(['combat', 'defense', 'alchemy', 'specialization']);

export const LocationSchema = z
  .object({
    id: Id,
    name: z.string().min(1),
    // any — тройной символ: на поле у локации все три местности сразу
    terrain: z.enum(['forest', 'mountain', 'water', 'any']),
    neighbors: z.array(z.object({ id: Id, path: z.enum(['land', 'sea']) }).strict()),
    // id из location-actions; skill — только у повышения навыка (проверяет location-map.ts)
    actions: z.array(z.object({ id: Id, skill: Skill.optional() }).strict()),
    school: Id.optional(), // id из schools, если это локация школы
  })
  .strict();

/** Корень файла карты — непустой список локаций. */
export const LocationMapSchema = z.array(LocationSchema).nonempty();

export type Location = z.output<typeof LocationSchema>;

const SvgFile = z.string().regex(/^[a-z0-9-]+\.svg$/);
/** Иконка варианта или пункта чек-листа: путь от `src/assets/svg/` без `.svg` (`actions/move-joker`). */
const IconName = z.string().regex(/^(components|actions|icons)\/[a-z0-9-]+$/);

/** Схемы ссылок по коллекциям: отдельный тип на каждую, чтобы `data.rules` и `data.confusedWith`
 * не сливались в объединение `rules | components`. */
type RefSchemas<RR extends z.ZodType, RC extends z.ZodType> = { rules: RR; components: RC };

export function createSchemas<RR extends z.ZodType, RC extends z.ZodType>(ref: RefSchemas<RR, RC>) {
  // ── карточки правил ──────────────────────────────────────
  const rules = z
    .object({
      title: z.string().min(3),
      page: Pages,
      group: z.enum([
        'basics',
        'phase1',
        'phase2',
        'battle',
        'phase3',
        'trophies',
        'location-actions',
        'schools',
        'setup',
      ]),
      summary: z.string().max(200), // 1 строка для свёрнутого состояния
      important: z.boolean().default(false), // красный блок «Важно» в книге
      related: z.array(ref.rules).default([]),
      expansion: Expansion,
    })
    .strict();

  // ── компоненты ───────────────────────────────────────────
  const components = z
    .object({
      name: z.string(),
      kind: z.enum(['card', 'token', 'board', 'misc']),
      count: z.number().int().positive(),
      countNote: z.string().optional(), // «2 набора по 5», «это те же 18 жетонов локаций»
      perPlayer: z.boolean().default(false), // «в каждом наборе игрока»
      icon: SvgFile, // файл в src/assets/svg/components/
      howToTell: z.string(), // «как отличить»
      confusedWith: z.array(ref.components).default([]),
      usedIn: z.array(Id).default([]), // id узлов setup/turn — проверяет validate-content
      rules: z.array(ref.rules).default([]),
      rulesPage: Pages,
      expansion: Expansion,
    })
    .strict();

  // ── школы ────────────────────────────────────────────────
  const schools = z
    .object({
      name: z.string(), // «Школа Волка»
      specialization: z.string(), // «Владение мечом»
      effect: z.string(), // текст с плейсхолдерами (1–2)
      timing: z.string(), // «Один раз за битву: …»
      page: Pages,
      color: z.string().regex(/^#[0-9a-f]{6}$/i), // цвет подставки/акцента
      expansion: Expansion,
    })
    .strict();

  // ── действия локаций ─────────────────────────────────────
  const locationActions = z
    .object({
      title: z.string(),
      iconHint: z.string(), // как выглядит символ на поле (словами)
      icon: SvgFile, // файл в src/assets/svg/actions/
      steps: z.array(z.string()).nonempty(),
      rule: ref.rules,
      page: Pages,
    })
    .strict();

  // ── узлы wizard'ов (общая часть) ─────────────────────────
  const Next = z.union([
    Id, // безусловный переход
    z.array(z.object({ when: Condition.optional(), to: Id }).strict()).nonempty(), // первый подходящий
  ]);
  const Option = z
    .object({
      label: z.string(),
      hint: z.string().optional(),
      icon: IconName.optional(),
      next: Id,
      showIf: Condition.optional(),
      set: z.record(z.string(), z.boolean()).optional(), // установить флаги хода
      setParam: z
        .object({
          key: z.enum(['players', 'school']),
          value: z.union([z.number(), z.string()]),
        })
        .strict()
        .optional(),
    })
    .strict();
  const Answer = Option.omit({ label: true });
  const ChecklistItem = z
    .object({
      text: z.string(),
      icon: IconName.optional(),
      showIf: Condition.optional(),
      rule: ref.rules.optional(),
    })
    .strict();
  const NodeBase = {
    id: Id,
    title: z.string(),
    phase: Phase,
    pages: Pages, // ОБЯЗАТЕЛЬНО: стр. правил
    rules: z.array(ref.rules).default([]),
    components: z.array(ref.components).default([]),
    note: z.string().optional(), // короткий подзаголовок
    warning: z.string().optional(), // «⚠ Не перепутать»
    // предупреждения над вариантами, видимые по условию (например, флаг pokerPlayed в bw-check)
    alerts: z
      .array(z.object({ text: z.string(), showIf: Condition.optional() }).strict())
      .nonempty()
      .optional(),
    showIf: Condition.optional(), // узел пропускается, если false
    faqPhase: Phase.optional(), // фильтр кнопки «?»; по умолчанию = phase
  };
  const WizardNode = z.discriminatedUnion('type', [
    z
      .object({
        ...NodeBase,
        type: z.literal('step'),
        checklist: z.array(ChecklistItem).nonempty(),
        zones: z.array(z.string()).default([]),
        // интерактивный блок под чек-листом; move-picker — соседи локации ведьмака (add-movement-guide)
        widget: z.enum(['random-first-player', 'move-picker']).optional(),
        // id записи location-actions: её шаги идут в начало чек-листа (SPEC 8.4)
        locationAction: Id.optional(),
        next: Next,
      })
      .strict(),
    z
      .object({ ...NodeBase, type: z.literal('info'), body: z.string().optional(), next: Next })
      .strict(),
    z
      .object({
        ...NodeBase,
        type: z.literal('choice'),
        options: z.array(Option).min(2),
        // блок над вариантами; location-actions — действия локации ведьмака (add-movement-guide)
        widget: z.enum(['location-actions']).optional(),
      })
      .strict(),
    z
      .object({
        ...NodeBase,
        type: z.literal('question'),
        question: z.string(),
        yes: Answer.extend({ label: z.string().default('Да') }),
        no: Answer.extend({ label: z.string().default('Нет') }),
      })
      .strict(),
    z
      .object({
        ...NodeBase,
        type: z.literal('loop'),
        counterKey: z.string(), // 'battleTurn'
        // «Ходит: …»; список — подписи по очереди по номеру хода (битва ведьмаков, SPEC 8.6)
        actorLabel: z.union([z.string(), z.array(z.string()).min(2)]).optional(),
        // подсказка «тип атаки выбирает …» по номеру хода монстра и числу игроков (SPEC 8.5)
        monsterAttack: z.boolean().optional(),
        checklist: z.array(ChecklistItem).nonempty(),
        options: z.array(Option.extend({ increment: z.boolean().default(false) })).min(2),
      })
      .strict(),
    z
      .object({
        ...NodeBase,
        type: z.literal('end'),
        resetTo: Id.optional(),
        outcome: z.enum(['turn-complete', 'game-won', 'setup-complete']),
      })
      .strict(),
  ]);

  // ── подготовка: 1 файл = 1 узел, тело Markdown = подробный текст ──
  const setup = z
    .object({
      order: z.number(), // порядок; переходы по умолчанию — к следующему order
      node: WizardNode,
    })
    .strict();

  // ── ход: 1 файл = подграф ────────────────────────────────
  const turn = z
    .object({
      subgraph: z.enum([
        'start',
        'phase1',
        'location-actions',
        'phase2',
        'battle-monster',
        'battle-witcher',
        'phase3',
      ]),
      entry: Id,
      nodes: z.array(WizardNode).nonempty(),
    })
    .strict();

  // ── «Не забудь» ──────────────────────────────────────────
  const reminders = z
    .object({
      text: z.string(),
      order: z.number(),
      rule: ref.rules,
      page: Pages,
      phases: z.array(Phase).default(['general']),
    })
    .strict();

  // ── «Сейчас не мой ход» ─────────────────────────────────
  const notMyTurn = z
    .object({
      title: z.string(),
      order: z.number(),
      trigger: z.string(),
      showIf: Condition.optional(),
      rules: z.array(ref.rules).nonempty(),
      pages: Pages,
    })
    .strict();

  // ── FAQ ──────────────────────────────────────────────────
  const faq = z
    .object({
      question: z.string().min(10).endsWith('?'),
      tags: z.array(z.string()).nonempty(),
      phase: Phase,
      source: z.enum(['rulebook', 'official-faq', 'house']),
      page: Page.optional(),
      sourceRef: z.string().optional(), // «Офиц. FAQ, Базовая игра, п. 8»
      sourceUrl: z.url().optional(),
      rules: z.array(ref.rules).default([]),
      zones: z.array(ZoneId).default([]), // «Показать на поле» и «Частые вопросы здесь» на /board/
      updated: z.coerce.date(),
      expansion: Expansion,
    })
    .strict()
    .refine((f) => f.source !== 'rulebook' || f.page, { message: 'rulebook → нужен page' });

  // ── зоны поля: тексты; геометрия и id — в src/data/board-zones.ts (SPEC 11.5.1) ──
  const zones = z
    .object({
      title: z.string(), // короткое имя: «Ряд карт действий»
      summary: z.string().max(200), // что здесь и зачем, своими словами
      components: z.array(ref.components).default([]), // что здесь лежит
      rules: z.array(ref.rules).default([]),
      pages: Pages,
    })
    .strict();

  return {
    rules,
    components,
    schools,
    locationActions,
    setup,
    turn,
    reminders,
    notMyTurn,
    faq,
    zones,
  };
}
