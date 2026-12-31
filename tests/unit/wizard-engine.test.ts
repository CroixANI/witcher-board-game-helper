import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { LocationMapSchema } from '../../src/lib/content-schemas';
import { WITCHER_KEY, saveWitcher } from '../../src/lib/witcher-state';
import { describe, expect, it } from 'vitest';
import {
  advance,
  back,
  buildGraph,
  choose,
  evaluate,
  forgetParam,
  hydrate,
  initState,
  loadState,
  openLocationAction,
  PARAMS_KEY,
  resetTurn,
  resolveNext,
  restartAll,
  saveState,
  skipHidden,
  skipTarget,
  storageKey,
  toggleChecked,
  visibleOptions,
  HISTORY_LIMIT,
  type Graph,
  type WizardNode,
  type WizardState,
} from '../../src/lib/wizard-engine';
import { createSafeStorage } from '../../src/lib/safe-storage';

// ── тестовый граф хода ───────────────────────────────────────
// params (choice, пропускается при заданных players) → school (choice, пропускается при school)
// → start (info) → q (question) → move (choice: флаги / только 4–5 игроков)
// → bets (step, только 3–5) → battle (loop) → done (end, resetTo start)
const nodes: WizardNode[] = [
  {
    id: 'params',
    type: 'choice',
    showIf: { missingParam: 'players' },
    options: [
      { label: '2', next: 'school', setParam: { key: 'players', value: 2 } },
      { label: '5', next: 'school', setParam: { key: 'players', value: 5 } },
    ],
  },
  {
    id: 'school',
    type: 'choice',
    showIf: { missingParam: 'school' },
    options: [
      { label: 'Волк', next: 'start', setParam: { key: 'school', value: 'wolf' } },
      { label: 'Кот', next: 'start', setParam: { key: 'school', value: 'cat' } },
    ],
  },
  { id: 'start', type: 'info', next: 'q' },
  {
    id: 'q',
    type: 'question',
    yes: { next: 'move', set: { moved: true } },
    no: { label: 'Пропустить', next: 'bets' },
  },
  {
    id: 'move',
    type: 'choice',
    options: [
      { label: 'Покер', next: 'bets', set: { pokerPlayed: true } },
      { label: 'Только 4–5', next: 'bets', showIf: { players: [4, 5] } },
      { label: 'Обычно', next: 'bets' },
    ],
  },
  {
    id: 'bets',
    type: 'step',
    showIf: { players: [3, 4, 5] },
    next: [{ when: { flags: { pokerPlayed: true } }, to: 'battle' }, { to: 'battle' }],
  },
  {
    id: 'battle',
    type: 'loop',
    counterKey: 'battleTurn',
    options: [
      { label: 'Следующий ход', next: 'battle', increment: true, set: { hit: true } },
      { label: 'Битва окончена', next: 'done' },
    ],
  },
  { id: 'done', type: 'end', resetTo: 'start' },
];

const g: Graph = buildGraph(nodes, 'params');

const state = (patch: Partial<WizardState> = {}): WizardState => ({
  ...initState(g, 'turn'),
  ...patch,
});

describe('buildGraph', () => {
  it('собирает Map по id', () => {
    expect(g.entry).toBe('params');
    expect(g.nodes.size).toBe(nodes.length);
    expect(g.nodes.get('q')?.type).toBe('question');
  });

  it('дублирующийся id — ошибка', () => {
    expect(() => buildGraph([nodes[2]!, nodes[2]!], 'start')).toThrow(/дублирующийся id start/);
  });

  it('несуществующий entry — ошибка', () => {
    expect(() => buildGraph(nodes, 'nope')).toThrow(/entry nope/);
  });
});

describe('evaluate', () => {
  const s = state({ params: { players: 3 }, flags: { moved: true } });

  it('нет условия — true', () => {
    expect(evaluate(undefined, s)).toBe(true);
    expect(evaluate({}, s)).toBe(true);
  });

  it('players: входит в список', () => {
    expect(evaluate({ players: [3, 4] }, s)).toBe(true);
    expect(evaluate({ players: [2] }, s)).toBe(false);
  });

  it('players при незаданном числе игроков — false', () => {
    expect(evaluate({ players: [2, 3, 4, 5] }, state())).toBe(false);
  });

  it('flags: отсутствующий флаг считается false', () => {
    expect(evaluate({ flags: { moved: true } }, s)).toBe(true);
    expect(evaluate({ flags: { moved: false } }, s)).toBe(false);
    expect(evaluate({ flags: { pokerPlayed: false } }, s)).toBe(true);
    expect(evaluate({ flags: { pokerPlayed: true } }, s)).toBe(false);
  });

  it('missingParam', () => {
    expect(evaluate({ missingParam: 'school' }, s)).toBe(true);
    expect(evaluate({ missingParam: 'players' }, s)).toBe(false);
  });

  it('anyFlag: хотя бы один флаг истинен', () => {
    expect(evaluate({ anyFlag: ['pokerPlayed', 'moved'] }, s)).toBe(true);
    expect(evaluate({ anyFlag: ['pokerPlayed', 'poker:cat'] }, s)).toBe(false);
    expect(evaluate({ anyFlag: ['moved'], players: [2] }, s)).toBe(false);
  });

  it('несколько полей — AND', () => {
    expect(evaluate({ players: [3], flags: { moved: true } }, s)).toBe(true);
    expect(evaluate({ players: [3], flags: { moved: false } }, s)).toBe(false);
  });
});

describe('resolveNext', () => {
  const s = state({ params: { players: 2 }, flags: { lostBattle: true } });

  it('строка — как есть', () => {
    expect(resolveNext('x', s)).toBe('x');
  });

  it('первый подходящий when по порядку', () => {
    const next = [
      { when: { players: [4, 5] }, to: 'a' },
      { when: { flags: { lostBattle: true } }, to: 'b' },
      { to: 'c' },
    ];
    expect(resolveNext(next, s)).toBe('b');
    expect(resolveNext(next, state({ params: { players: 2 } }))).toBe('c');
  });

  it('ни один when не подошёл — ошибка', () => {
    expect(() => resolveNext([{ when: { players: [5] }, to: 'a' }], s)).toThrow(/нет перехода/);
  });
});

describe('skipTarget', () => {
  const s = state({ params: { players: 2 } });

  it('по next', () => {
    expect(skipTarget(g.nodes.get('bets')!, s)).toBe('battle');
  });

  it('у choice без next — общий next всех вариантов', () => {
    expect(skipTarget(g.nodes.get('params')!, s)).toBe('school');
  });

  it('варианты ведут в разные узлы — undefined', () => {
    expect(skipTarget(g.nodes.get('battle')!, s)).toBeUndefined();
    expect(skipTarget(g.nodes.get('q')!, s)).toBeUndefined();
    expect(skipTarget(g.nodes.get('done')!, s)).toBeUndefined();
  });

  it('у question с одинаковыми ответами — их next', () => {
    const q: WizardNode = { id: 'x', type: 'question', yes: { next: 'z' }, no: { next: 'z' } };
    expect(skipTarget(q, s)).toBe('z');
  });
});

describe('initState и пропуск showIf=false', () => {
  it('без параметров начинается с entry', () => {
    const s = initState(g, 'turn');
    expect(s).toMatchObject({
      v: 1,
      graph: 'turn',
      current: 'params',
      params: {},
      history: [],
      flags: {},
      counters: {},
      checked: {},
    });
    expect(typeof s.updatedAt).toBe('number');
  });

  it('заданные параметры пропускают params и school, не попадая в history', () => {
    const s = initState(g, 'turn', { players: 2, school: 'wolf' });
    expect(s.current).toBe('start');
    expect(s.history).toEqual([]);
  });

  it('skipHidden не трогает видимый узел', () => {
    const s = state();
    expect(skipHidden(g, s)).toBe(s);
  });

  it('скрытый узел без однозначного пути пропуска — ошибка', () => {
    const bad = buildGraph(
      [
        {
          id: 'a',
          type: 'choice',
          showIf: { players: [5] },
          options: [
            { label: '1', next: 'b' },
            { label: '2', next: 'c' },
          ],
        },
        { id: 'b', type: 'end' },
        { id: 'c', type: 'end' },
      ],
      'a',
    );
    expect(() => initState(bad, 'setup', { players: 2 })).toThrow(/нельзя пропустить узел a/);
  });

  it('цикл из скрытых узлов — ошибка, а не зависание', () => {
    const loop = buildGraph(
      [
        { id: 'a', type: 'info', showIf: { players: [5] }, next: 'b' },
        { id: 'b', type: 'info', showIf: { players: [5] }, next: 'a' },
      ],
      'a',
    );
    expect(() => initState(loop, 'setup', { players: 2 })).toThrow(/цикл/);
  });
});

describe('visibleOptions', () => {
  it('choice: скрывает варианты с showIf=false', () => {
    const labels = (players: 2 | 4) =>
      visibleOptions(g.nodes.get('move')!, state({ params: { players } })).map((o) => o.label);
    expect(labels(2)).toEqual(['Покер', 'Обычно']);
    expect(labels(4)).toEqual(['Покер', 'Только 4–5', 'Обычно']);
  });

  it('question: «Да» / «Нет» с подписями по умолчанию', () => {
    expect(visibleOptions(g.nodes.get('q')!, state()).map((o) => o.label)).toEqual([
      'Да',
      'Пропустить',
    ]);
  });

  it('step / info / end — без вариантов', () => {
    for (const id of ['start', 'bets', 'done']) {
      expect(visibleOptions(g.nodes.get(id)!, state())).toEqual([]);
    }
  });
});

describe('choose', () => {
  it('setParam players и school', () => {
    let s = initState(g, 'turn');
    s = choose(g, s, 1);
    expect(s.params).toEqual({ players: 5 });
    expect(s.current).toBe('school');
    s = choose(g, s, 1);
    expect(s.params).toEqual({ players: 5, school: 'cat' });
    expect(s.current).toBe('start');
    expect(s.history.map((h) => h.id)).toEqual(['params', 'school']);
  });

  it('question «Да» ставит флаг', () => {
    const s = choose(g, state({ current: 'q' }), 0);
    expect(s.current).toBe('move');
    expect(s.flags).toEqual({ moved: true });
  });

  it('индекс считается по видимым вариантам', () => {
    const s = choose(g, state({ current: 'move', params: { players: 2 } }), 1);
    expect(s.flags).toEqual({});
    expect(s.current).toBe('battle'); // bets пропущен при 2 игроках
    expect(s.history.map((h) => h.id)).toEqual(['move']);
  });

  it('при 4 игроках bets не пропускается, флаг варианта ставится', () => {
    const s = choose(g, state({ current: 'move', params: { players: 4 } }), 0);
    expect(s.flags).toEqual({ pokerPlayed: true });
    expect(s.current).toBe('bets');
  });

  it('loop: increment увеличивает счётчик, флаги ставятся', () => {
    let s = state({ current: 'battle' });
    s = choose(g, s, 0);
    s = choose(g, s, 0);
    expect(s.counters).toEqual({ battleTurn: 2 });
    expect(s.flags).toEqual({ hit: true });
    expect(s.current).toBe('battle');
    s = choose(g, s, 1);
    expect(s.counters).toEqual({ battleTurn: 2 });
    expect(s.current).toBe('done');
  });

  it('loop: новая итерация снимает галочки этого узла, другие узлы и выход из цикла не трогает', () => {
    let s = state({ current: 'battle', checked: { battle: [0, 1], bets: [2] } });
    s = choose(g, s, 0);
    expect(s.checked).toEqual({ bets: [2] });
    s = choose(g, { ...s, checked: { ...s.checked, battle: [1] } }, 1);
    expect(s.checked).toEqual({ bets: [2], battle: [1] });
  });

  it('не меняет исходный state', () => {
    const s = state({ current: 'q' });
    const copy = structuredClone(s);
    choose(g, s, 0);
    expect(s).toEqual(copy);
  });

  it('неверный индекс — RangeError', () => {
    expect(() => choose(g, state({ current: 'q' }), 2)).toThrow(RangeError);
    expect(() => choose(g, state({ current: 'q' }), -1)).toThrow(RangeError);
  });

  it('на step / info — ошибка', () => {
    expect(() => choose(g, state({ current: 'start' }), 0)).toThrow(/advance/);
  });

  it('недопустимое значение setParam — ошибка', () => {
    const bad = buildGraph(
      [
        {
          id: 'a',
          type: 'choice',
          options: [
            { label: '7', next: 'b', setParam: { key: 'players', value: 7 } },
            { label: 'x', next: 'b', setParam: { key: 'school', value: 'dragon' } },
          ],
        },
        { id: 'b', type: 'end' },
      ],
      'a',
    );
    const s = initState(bad, 'setup');
    expect(() => choose(bad, s, 0)).toThrow(/players/);
    expect(() => choose(bad, s, 1)).toThrow(/school/);
  });
});

describe('advance', () => {
  it('info → next', () => {
    const s = advance(g, state({ current: 'start' }));
    expect(s.current).toBe('q');
    expect(s.history.map((h) => h.id)).toEqual(['start']);
  });

  it('step с условным next', () => {
    const s = advance(g, state({ current: 'bets', params: { players: 3 } }));
    expect(s.current).toBe('battle');
  });

  it('на choice / end — ошибка', () => {
    expect(() => advance(g, state({ current: 'q' }))).toThrow(/choose/);
    expect(() => advance(g, state({ current: 'done' }))).toThrow(/choose/);
  });
});

describe('openLocationAction', () => {
  const la = buildGraph<WizardNode>(
    [
      { id: 'arrived', type: 'choice', options: [{ next: 'pick' }, { next: 'end' }] },
      { id: 'pick', type: 'choice', options: [{ next: 'la-skill' }, { next: 'la-hunt' }] },
      { id: 'la-skill', type: 'step', locationAction: 'skill-raise', next: 'arrived' },
      { id: 'la-hunt', type: 'step', locationAction: 'hunt', next: 'arrived' },
      { id: 'end', type: 'end' },
    ],
    'arrived',
  );

  it('сразу к шагу действия, минуя выбор символа; «Назад» — на прежний узел', () => {
    const s = openLocationAction(la, { ...initState(la, 'turn'), flags: { moved: true } }, 'hunt');
    expect(s.current).toBe('la-hunt');
    expect(s.history.map((h) => h.id)).toEqual(['arrived']);
    expect(back(la, s)).toMatchObject({ current: 'arrived', flags: { moved: true } });
  });

  it('нет шага для действия — ошибка', () => {
    expect(() => openLocationAction(la, initState(la, 'turn'), 'elixir')).toThrow(/elixir/);
  });
});

describe('back', () => {
  it('восстанавливает узел и снапшот флагов и счётчиков', () => {
    let s = state({ current: 'q', params: { players: 3 } });
    s = choose(g, s, 0); // moved
    s = choose(g, s, 0); // pokerPlayed → bets
    s = advance(g, s); // → battle
    s = choose(g, s, 0); // battleTurn 1, hit
    expect(s.counters).toEqual({ battleTurn: 1 });

    s = back(g, s);
    expect(s.current).toBe('battle');
    expect(s.counters).toEqual({});
    expect(s.flags).toEqual({ moved: true, pokerPlayed: true });

    s = back(g, s);
    s = back(g, s);
    expect(s.current).toBe('move');
    expect(s.flags).toEqual({ moved: true });

    s = back(g, s);
    expect(s.current).toBe('q');
    expect(s.flags).toEqual({});
    expect(s.history).toEqual([]);
  });

  it('пропущенные узлы не попадают в history', () => {
    let s = state({ current: 'move', params: { players: 2 } });
    s = choose(g, s, 1); // bets пропущен → battle
    s = back(g, s);
    expect(s.current).toBe('move');
  });

  it('пустая history — state без изменений', () => {
    const s = state();
    expect(back(g, s)).toBe(s);
  });

  it(`глубина history ≤ ${HISTORY_LIMIT}`, () => {
    let s = state({ current: 'battle' });
    for (let i = 0; i < HISTORY_LIMIT + 50; i++) s = choose(g, s, 0);
    expect(s.history).toHaveLength(HISTORY_LIMIT);
    expect(s.counters.battleTurn).toBe(HISTORY_LIMIT + 50);
    expect(s.history.at(-1)?.counters.battleTurn).toBe(HISTORY_LIMIT + 49);
  });
});

describe('resetTurn / restartAll', () => {
  const played = (): WizardState => {
    let s = initState(g, 'turn');
    s = choose(g, s, 0); // players 2
    s = choose(g, s, 0); // wolf → start
    s = advance(g, s);
    s = choose(g, s, 0); // moved → move
    return { ...s, checked: { start: [0] }, counters: { battleTurn: 3 } };
  };

  it('resetTurn: сбрасывает ход, параметры сохраняются', () => {
    const s = resetTurn(g, played());
    expect(s).toMatchObject({
      current: 'start',
      params: { players: 2, school: 'wolf' },
      flags: {},
      counters: {},
      history: [],
      checked: {},
    });
  });

  it('resetTurn на end идёт в resetTo', () => {
    const custom = buildGraph(
      [
        { id: 'a', type: 'info', next: 'b' },
        { id: 'b', type: 'info', next: 'c' },
        { id: 'c', type: 'end', resetTo: 'b' },
      ],
      'a',
    );
    let s = initState(custom, 'turn');
    s = advance(custom, advance(custom, s));
    expect(resetTurn(custom, s).current).toBe('b');
    expect(resetTurn(custom, { ...s, current: 'b' }).current).toBe('a');
  });

  it('restartAll: сбрасывает и параметры', () => {
    const s = restartAll(g, played());
    expect(s).toMatchObject({ current: 'params', params: {}, flags: {}, history: [] });
  });
});

describe('forgetParam («Сменить школу / число игроков»)', () => {
  const played = (): WizardState => {
    let s = initState(g, 'turn');
    s = choose(g, s, 1); // players 5
    s = choose(g, s, 1); // cat → start
    s = advance(g, s);
    return choose(g, s, 0); // moved → move
  };

  it('school: снова спрашивает школу, число игроков сохраняется, ход начинается заново', () => {
    const s = forgetParam(g, played(), 'school');
    expect(s).toMatchObject({ current: 'school', params: { players: 5 }, flags: {}, history: [] });
    expect(s.params).not.toHaveProperty('school');
    expect(choose(g, s, 0)).toMatchObject({
      current: 'start',
      params: { players: 5, school: 'wolf' },
    });
  });

  it('players: снова спрашивает число игроков, школа сохраняется и вопрос о ней пропускается', () => {
    const s = forgetParam(g, played(), 'players');
    expect(s).toMatchObject({ current: 'params', params: { school: 'cat' }, history: [] });
    expect(choose(g, s, 0)).toMatchObject({
      current: 'start',
      params: { players: 2, school: 'cat' },
    });
  });

  it('не меняет исходный state', () => {
    const before = played();
    const copy = structuredClone(before);
    forgetParam(g, before, 'school');
    expect(before).toEqual(copy);
  });
});

describe('hydrate (восстановление после битого state)', () => {
  const good = (): WizardState => choose(g, initState(g, 'turn', { players: 3 }), 0);

  it('корректный state — как есть', () => {
    const s = good();
    expect(hydrate(g, 'turn', JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it.each([
    ['null', null],
    ['строка', 'oops'],
    ['массив', []],
    ['чужая версия', { ...good(), v: 2 }],
    ['чужой граф', { ...good(), graph: 'setup' }],
    ['неизвестный current', { ...good(), current: 'nope' }],
    ['нет params', { ...good(), params: undefined }],
    ['params не объект', { ...good(), params: 3 }],
    ['битая history', { ...good(), history: [{ id: 'nope', flags: {}, counters: {} }] }],
    ['history не массив', { ...good(), history: 'x' }],
    ['flags не объект', { ...good(), flags: [true] }],
    ['флаг не boolean', { ...good(), flags: { moved: 1 } }],
    ['счётчик не число', { ...good(), counters: { battleTurn: 'x' } }],
    ['checked не массив чисел', { ...good(), checked: { start: ['a'] } }],
  ])('%s → сброс к entry', (_, raw) => {
    const s = hydrate(g, 'turn', raw);
    expect(s.history).toEqual([]);
    expect(s.flags).toEqual({});
  });

  it('при сбросе параметры по возможности сохраняются', () => {
    const s = hydrate(g, 'turn', { v: 2, params: { players: 4, school: 'viper' } });
    expect(s.params).toEqual({ players: 4, school: 'viper' });
    expect(s.current).toBe('start');
  });

  it('невалидные параметры отбрасываются', () => {
    const s = hydrate(g, 'turn', { v: 2, params: { players: 9, school: 'dragon' } });
    expect(s.params).toEqual({});
    expect(s.current).toBe('params');
  });

  it('параметры из общего ключа главнее параметров внутри state', () => {
    expect(hydrate(g, 'turn', undefined, { players: 5 }).params).toEqual({ players: 5 });
    const s = hydrate(g, 'turn', JSON.parse(JSON.stringify(good())), { players: 5 });
    expect(s.params).toEqual({ players: 5 });
    expect(s.history).toEqual([]); // другая партия — ход начинается заново
    expect(s.current).toBe('school');
    expect(hydrate(g, 'turn', JSON.parse(JSON.stringify(good())), {}).params).toEqual({});
    const same = hydrate(g, 'turn', JSON.parse(JSON.stringify(good())), {
      players: 3,
      school: 'wolf',
    });
    expect(same.current).toBe(good().current); // те же параметры — без сброса
    expect(same.history).toHaveLength(1);
  });
});

describe('loadState / saveState', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return createSafeStorage(() => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    }));
  };

  it('ключи', () => {
    expect(storageKey('setup')).toBe('twow:v1:setup');
    expect(storageKey('turn')).toBe('twow:v1:turn');
    expect(PARAMS_KEY).toBe('twow:v1:params');
  });

  it('сохраняет state и общие параметры, читает обратно', () => {
    const storage = memory();
    const s = advance(g, initState(g, 'turn', { players: 2, school: 'wolf' }));
    saveState(storage, s);
    expect(JSON.parse(storage.get(PARAMS_KEY)!)).toEqual({ players: 2, school: 'wolf' });
    expect(loadState(g, 'turn', storage)).toEqual(s);
  });

  it('пустое хранилище — начальный state с параметрами из подготовки', () => {
    const storage = memory();
    storage.set(PARAMS_KEY, JSON.stringify({ players: 4 }));
    const s = loadState(g, 'turn', storage);
    expect(s.params).toEqual({ players: 4 });
    expect(s.current).toBe('school');
  });

  it('новая партия в подготовке → ход берёт новое число игроков', () => {
    const storage = memory();
    saveState(storage, initState(g, 'turn', { players: 3, school: 'wolf' })); // прошлая партия
    saveState(storage, { ...initState(g, 'setup'), params: { players: 5 } }); // новая подготовка
    expect(loadState(g, 'turn', storage).params).toEqual({ players: 5 });
  });

  it('выбор школы в ходе не сбрасывает подготовку', () => {
    const storage = memory();
    const setup = advance(g, initState(g, 'setup', { players: 3, school: 'wolf' }));
    saveState(storage, { ...setup, params: { players: 3 } }); // подготовка без школы
    saveState(storage, initState(g, 'turn', { players: 3, school: 'cat' })); // школа выбрана в ходе
    const s = loadState(g, 'setup', storage);
    expect(s.current).toBe(setup.current);
    expect(s.history).toHaveLength(1);
    expect(s.params).toEqual({ players: 3, school: 'cat' });
  });

  it('после restartAll в подготовке ход снова спрашивает параметры', () => {
    const storage = memory();
    saveState(storage, initState(g, 'turn', { players: 3, school: 'wolf' }));
    saveState(storage, restartAll(g, initState(g, 'setup', { players: 3 })));
    const s = loadState(g, 'turn', storage);
    expect(s.params).toEqual({});
    expect(s.current).toBe('params');
  });

  it('битый JSON — начальный state', () => {
    const storage = memory();
    storage.set(storageKey('turn'), '{oops');
    storage.set(PARAMS_KEY, 'nope');
    expect(loadState(g, 'turn', storage).current).toBe('params');
  });
});

describe('toggleChecked', () => {
  const g = buildGraph(nodes, 'params');
  const s0 = initState(g, 'turn');

  it('отмечает и снимает пункт, индексы по возрастанию, другие узлы не трогает', () => {
    const s1 = toggleChecked(toggleChecked(s0, 'bets', 2), 'bets', 0);
    expect(s1.checked).toEqual({ bets: [0, 2] });
    const s2 = toggleChecked(toggleChecked(s1, 'battle', 1), 'bets', 2);
    expect(s2.checked).toEqual({ bets: [0], battle: [1] });
  });

  it('не меняет исходный state', () => {
    toggleChecked(s0, 'bets', 0);
    expect(s0.checked).toEqual({});
  });
});

describe('история состояния ведьмака', () => {
  const map = LocationMapSchema.parse(
    parseYaml(
      readFileSync(new URL('../fixtures/location-map/continent.yaml', import.meta.url), 'utf8'),
    ),
  );
  const witcher = { v: 1 as const, location: 'beta' };
  const memory = () => createSafeStorage(() => undefined);

  it('снимок при выходе со шага восстанавливает локацию и флаги после загрузки', () => {
    const storage = memory();
    let s = state({ current: 'q', witcher, flags: { earlier: true } });
    s = choose(g, s, 0);
    s = { ...s, witcher: { ...witcher, location: 'gamma' } };
    saveState(storage, s);
    const saved = JSON.parse(storage.get(storageKey('turn'))!);
    expect(saved).not.toHaveProperty('witcher');
    expect(saved.history[0].witcher).toEqual(witcher);
    expect(storage.get(WITCHER_KEY)).not.toContain('gold');
    s = back(g, loadState(g, 'turn', storage, map));
    expect(s.witcher).toEqual(witcher);
    expect(s.flags).toEqual({ earlier: true });
  });

  it('старый снимок с золотом загружается без золота', () => {
    const storage = memory();
    const s = choose(g, state({ current: 'q', witcher }), 0);
    saveState(storage, s);
    const raw = JSON.parse(storage.get(storageKey('turn'))!);
    raw.history[0].witcher = { ...witcher, gold: 3 };
    storage.set(storageKey('turn'), JSON.stringify(raw));
    storage.set(WITCHER_KEY, JSON.stringify({ v: 1, location: 'gamma', gold: 5 }));
    const loaded = loadState(g, 'turn', storage, map);
    expect(loaded.witcher).toEqual({ v: 1, location: 'gamma' });
    expect(loaded.history[0]?.witcher).toEqual(witcher);
    expect(back(g, loaded).witcher).toEqual(witcher);
    saveState(storage, loaded);
    expect(storage.get(storageKey('turn'))).not.toContain('gold');
    expect(storage.get(WITCHER_KEY)).not.toContain('gold');
  });

  it.each(['done', 'q'])('сброс хода из %s и смена параметров сохраняют ведьмака', (current) => {
    const storage = memory();
    const s = state({ current, witcher, params: { players: 2, school: 'wolf' } });
    saveState(storage, resetTurn(g, s));
    expect(loadState(g, 'turn', storage, map).witcher).toEqual(witcher);
    expect(forgetParam(g, s, 'school').witcher).toEqual(witcher);
    expect(forgetParam(g, s, 'players').witcher).toEqual(witcher);
  });

  it.each(['setup', 'turn'] as const)('новая партия в %s удаляет состояние один раз', (graph) => {
    const storage = memory();
    saveWitcher(storage, witcher);
    const restarted = restartAll(g, { ...initState(g, graph), witcher });
    expect(restarted.witcher).toBeUndefined();
    saveState(storage, restarted);
    expect(storage.get(WITCHER_KEY)).toBeNull();
    saveState(storage, toggleChecked(restarted, 'params', 0));
    expect(storage.get(WITCHER_KEY)).toBeNull();
    saveWitcher(storage, witcher);
    saveState(storage, toggleChecked(restarted, 'params', 0));
    expect(JSON.parse(storage.get(WITCHER_KEY)!)).toEqual(witcher);
    saveState(storage, loadState(g, graph, storage));
    expect(JSON.parse(storage.get(WITCHER_KEY)!)).toEqual(witcher);
    expect(storage.get(storageKey(graph))).not.toContain('newGame');
  });

  it('отметка новой партии не сохраняется при загрузке подготовки', () => {
    const storage = memory();
    saveState(storage, restartAll(g, initState(g, 'setup')));
    saveWitcher(storage, witcher);
    saveState(storage, loadState(g, 'setup', storage, map));
    expect(JSON.parse(storage.get(WITCHER_KEY)!)).toEqual(witcher);
  });

  it('новая подготовка с тем же числом игроков очищает старые снимки без сброса хода', () => {
    const storage = memory();
    const s = choose(g, state({ current: 'q', params: { players: 2 }, witcher }), 0);
    saveState(storage, s);
    saveState(storage, restartAll(g, initState(g, 'setup', { players: 2 })));
    saveState(storage, { ...initState(g, 'setup'), params: { players: 2 } });
    const loaded = loadState(g, 'turn', storage, map);
    expect(loaded.current).toBe(s.current);
    expect(loaded.flags).toEqual(s.flags);
    expect(loaded.history).toHaveLength(1);
    expect(loaded.history[0]).not.toHaveProperty('witcher');
    const currentWitcher = { ...witcher, location: 'gamma' };
    expect(back(g, { ...loaded, witcher: currentWitcher }).witcher).toEqual(currentWitcher);
  });

  it.each([null, 'invalid', { v: 2, location: 'beta' }, { v: 1, location: 'missing' }])(
    'отбрасывает повреждённый снимок %s',
    (snapshot) => {
      const storage = memory();
      const s = choose(g, state({ current: 'q', witcher }), 0);
      saveState(storage, s);
      const raw = JSON.parse(storage.get(storageKey('turn'))!);
      raw.history[0].witcher = snapshot;
      storage.set(storageKey('turn'), JSON.stringify(raw));
      const loaded = loadState(g, 'turn', storage, map);
      expect(loaded.current).toBe(s.current);
      expect(loaded.history[0]).not.toHaveProperty('witcher');
      expect(back(g, loaded).witcher).toEqual(witcher);
    },
  );

  it('старые и повреждённые снимки не ломают ход; без карты ключ не меняется', () => {
    const storage = memory();
    const s = choose(g, state({ current: 'q', witcher }), 0);
    saveState(storage, s);
    const raw = JSON.parse(storage.get(storageKey('turn'))!);
    raw.history[0].witcher = { v: 1, location: 7 };
    storage.set(storageKey('turn'), JSON.stringify(raw));
    const loaded = loadState(g, 'turn', storage, map);
    expect(loaded.current).toBe(s.current);
    expect(back(g, loaded).witcher).toEqual(witcher);
    delete raw.history[0].witcher;
    storage.set(storageKey('turn'), JSON.stringify(raw));
    const untracked = loadState(g, 'turn', storage);
    expect(back(g, untracked).witcher).toBeUndefined();
    expect(back(g, { ...untracked, witcher }).witcher).toEqual(witcher);
    saveState(storage, untracked);
    expect(JSON.parse(storage.get(WITCHER_KEY)!)).toEqual(witcher);
  });
});
