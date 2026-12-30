// Конфигурация .github/ (SPEC 12.7, 13.4, 14.1 шаг 5): CI, деплой, Issue Forms, Dependabot.
// Опечатка в workflow ломает защиту main (контекст `check`) или деплой молча — ловим её до push.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { Phase } from '../../src/lib/content-schemas';

type Step = {
  env?: Record<string, string>;
  uses?: string;
  run?: string;
  if?: string;
  id?: string;
  with?: Record<string, unknown>;
};
type Job = {
  needs?: string | string[];
  if?: string;
  strategy?: { 'fail-fast': boolean; matrix: { shard: number[] } };
  steps: Step[];
  environment?: { name: string };
};
type Workflow = {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  concurrency: { group: string; 'cancel-in-progress': boolean };
  jobs: Record<string, Job>;
};
type FormField = {
  type: string;
  id?: string;
  attributes: { label: string; options?: string[] };
  validations?: { required?: boolean };
};
type IssueForm = { name: string; description: string; labels: string[]; body: FormField[] };

const read = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const load = <T>(path: string): T => parse(read(path)) as T;

const ci = load<Workflow>('.github/workflows/ci.yml');
const deploy = load<Workflow>('.github/workflows/deploy.yml');
const nightly = load<Workflow>('.github/workflows/nightly.yml');
const nodeMajor = read('.nvmrc').trim();
const usesOf = (wf: Workflow): string[] =>
  Object.values(wf.jobs).flatMap((job) => job.steps.flatMap((s) => (s.uses ? [s.uses] : [])));
const runsOf = (job: Job): string[] => job.steps.flatMap((s) => (s.run ? [s.run.trim()] : []));

describe('ci.yml', () => {
  it('запускается на PR и на push в main', () => {
    expect(ci.on).toHaveProperty('pull_request');
    expect(ci.on.push).toEqual({ branches: ['main'] });
  });

  it('jobs `check` и `e2e` — контексты защиты main, остальные служебные', () => {
    expect(Object.keys(ci.jobs)).toEqual(['check', 'changes', 'e2e-shard', 'e2e']);
  });

  it('гоняет весь DoD по порядку: npm ci → lint → check → test → build → бюджет (R6.3)', () => {
    expect(runsOf(ci.jobs.check!)).toEqual([
      'npm ci',
      'npm run lint',
      'npm run check',
      'npm test',
      'npm run build',
      'npm run check:budget',
    ]);
  });

  it('e2e идёт после check тремя частями: браузеры Chromium + WebKit, сборка, Playwright', () => {
    const shard = ci.jobs['e2e-shard']!;
    expect(shard.needs).toEqual(['check', 'changes']);
    expect(shard.if).toBe("needs.changes.outputs.site == 'true'");
    expect(shard.strategy).toEqual({ 'fail-fast': false, matrix: { shard: [1, 2, 3] } });
    expect(runsOf(shard)).toEqual([
      'npm ci',
      'npx playwright install --with-deps chromium webkit',
      'npm run build',
      'npm run test:e2e -- --shard=${{ matrix.shard }}/3',
    ]);
  });

  it('отчёт Playwright каждой части выгружается артефактом даже при падении', () => {
    const upload = ci.jobs['e2e-shard']!.steps.find((s) =>
      s.uses?.startsWith('actions/upload-artifact@'),
    );
    expect(upload).toMatchObject({
      if: 'always()',
      with: { name: 'playwright-report-${{ matrix.shard }}', path: 'playwright-report' },
    });
  });

  it.each(['check', 'e2e-shard'])('%s берёт Node из .nvmrc с кешем npm', (name) => {
    const steps = ci.jobs[name]!.steps;
    const setup = steps.find((s) => s.uses?.startsWith('actions/setup-node@'));
    expect(setup?.with).toEqual({ 'node-version-file': '.nvmrc', cache: 'npm' });
  });

  it('changes сравнивает merge-коммит PR с базой, переименования видны с обеих сторон', () => {
    const { steps } = ci.jobs.changes!;
    expect(steps[0]?.with).toEqual({ 'fetch-depth': 2 });
    const filter = steps.find((s) => s.id === 'filter')?.run;
    expect(filter).toContain(
      'diff --name-only --no-renames HEAD^1 HEAD | scripts/ci/site-changed.sh',
    );
  });

  describe('итоговый job e2e', () => {
    const run = (check: string, changes: string, shards: string, site: string) =>
      spawnSync('bash', ['-e', '-c', ci.jobs.e2e!.steps[0]!.run!], {
        env: { ...process.env, CHECK: check, CHANGES: changes, SHARDS: shards, SITE: site },
      }).status;

    it('запускается всегда, чтобы не остаться пропущенным', () => {
      expect(ci.jobs.e2e!.needs).toEqual(['check', 'changes', 'e2e-shard']);
      expect(ci.jobs.e2e!.if).toBe('always()');
    });

    it.each([
      ['success', 'success', 'success', 'true'],
      ['success', 'success', 'skipped', 'false'],
    ])('зелёный: check=%s changes=%s shards=%s site=%s', (...args) => {
      expect(run(...args)).toBe(0);
    });

    it.each([
      ['failure', 'success', 'skipped', 'false'],
      ['success', 'failure', 'skipped', ''],
      ['success', 'success', 'skipped', 'true'],
      ['success', 'success', 'skipped', ''],
      ['success', 'success', 'failure', 'true'],
      ['success', 'success', 'cancelled', 'true'],
    ])('красный: check=%s changes=%s shards=%s site=%s', (...args) => {
      expect(run(...args)).not.toBe(0);
    });
  });

  it('только чтение репозитория; старые прогоны ветки отменяются', () => {
    expect(ci.permissions).toEqual({ contents: 'read' });
    expect(ci.concurrency).toEqual({ group: 'ci-${{ github.ref }}', 'cancel-in-progress': true });
  });
});

describe('scripts/ci/site-changed.sh', () => {
  const script = fileURLToPath(new URL('../../scripts/ci/site-changed.sh', import.meta.url));
  // Запуск самого файла, а не `bash <файл>`: заодно проверяется бит исполнения для CI.
  const changed = (...paths: string[]) =>
    execFileSync(script, { input: paths.map((p) => `${p}\n`).join(''), encoding: 'utf8' }).trim();

  it.each([
    'docs/SPEC.md',
    'openspec/config.yaml',
    '.claude/skills/next-task/SKILL.md',
    '.agents/skills/openspec/SKILL.md',
    'README.md',
  ])('%s не меняет сайт', (path) => {
    expect(changed(path)).toBe('false');
  });

  it.each([
    'src/content/rules/movement.md',
    'src/lib/url.ts',
    'tests/e2e/turn.spec.ts',
    'public/favicon.svg',
    '.github/workflows/ci.yml',
    'package.json',
    '"docs/\\320.md"',
  ])('%s меняет сайт', (path) => {
    expect(changed('docs/SPEC.md', path)).toBe('true');
  });

  it('пустой список — на всякий случай true', () => {
    expect(changed()).toBe('true');
  });
});

describe('nightly.yml', () => {
  const job = nightly.jobs['e2e-full']!;

  it('запускается по расписанию и вручную, только читает репозиторий', () => {
    expect(nightly.on).toHaveProperty('schedule');
    expect(nightly.on).toHaveProperty('workflow_dispatch');
    expect(nightly.permissions).toEqual({ contents: 'read' });
  });

  it('гоняет полный e2e в обоих движках и выгружает отчёт', () => {
    expect(runsOf(job)).toEqual([
      'npm ci',
      'npx playwright install --with-deps chromium webkit',
      'npm run build',
      'npm run test:e2e',
    ]);
    expect(job.steps.find((s) => s.run === 'npm run test:e2e')?.env).toEqual({ E2E_FULL: '1' });
    expect(job.steps.at(-1)).toMatchObject({ if: 'always()', with: { path: 'playwright-report' } });
  });

  it('полный прогон только ночью: на PR E2E_FULL не задан', () => {
    expect(read('.github/workflows/ci.yml')).not.toContain('E2E_FULL');
  });
});

describe('deploy.yml', () => {
  it('деплоит только из main (и вручную)', () => {
    expect(deploy.on.push).toEqual({ branches: ['main'] });
    expect(deploy.on).toHaveProperty('workflow_dispatch');
  });

  it('права Pages + OIDC, деплои не прерывают друг друга', () => {
    expect(deploy.permissions).toEqual({ contents: 'read', pages: 'write', 'id-token': 'write' });
    expect(deploy.concurrency).toEqual({ group: 'pages', 'cancel-in-progress': false });
  });

  it('build через withastro/action на той же версии Node, что и .nvmrc', () => {
    const astro = deploy.jobs.build!.steps.find((s) => s.uses?.startsWith('withastro/action@'));
    expect(String(astro?.with?.['node-version'])).toBe(nodeMajor);
  });

  it('deploy идёт после build в окружение github-pages', () => {
    const job = deploy.jobs.deploy!;
    expect(job.needs).toBe('build');
    expect(job.environment?.name).toBe('github-pages');
    expect(job.steps.some((s) => s.uses?.startsWith('actions/deploy-pages@'))).toBe(true);
  });
});

describe('actions', () => {
  it('каждый `uses` закреплён на мажорной версии', () => {
    for (const uses of [...usesOf(ci), ...usesOf(deploy), ...usesOf(nightly)]) {
      expect(uses).toMatch(/^[\w.-]+\/[\w.-]+@v\d+$/);
    }
  });
});

describe('Issue Forms', () => {
  const dir = '.github/ISSUE_TEMPLATE';
  const forms = readdirSync(new URL(`../../${dir}`, import.meta.url))
    .filter((f) => f !== 'config.yml')
    .sort();

  it('пустые issues выключены, есть оба шаблона', () => {
    expect(load(`${dir}/config.yml`)).toEqual({ blank_issues_enabled: false });
    expect(forms).toEqual(['faq-question.yml', 'rules-bug.yml']);
  });

  it.each(forms)('%s: обязательные ключи формы и уникальные id полей', (file) => {
    const form = load<IssueForm>(`${dir}/${file}`);
    expect(form.name).toBeTruthy();
    expect(form.description).toBeTruthy();
    expect(form.body.length).toBeGreaterThan(0);
    const ids = form.body.map((f) => f.id);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    for (const field of form.body) expect(field.attributes.label).toBeTruthy();
  });

  it('FAQ: label faq, вопрос и фаза обязательны, есть поле «Теги» и все 6 фаз', () => {
    const form = load<IssueForm>(`${dir}/faq-question.yml`);
    expect(form.labels).toEqual(['faq']);
    const required = form.body.filter((f) => f.validations?.required).map((f) => f.id);
    expect(required).toEqual(['question', 'phase']);

    const phase = form.body.find((f) => f.id === 'phase');
    expect(phase?.type).toBe('dropdown');
    expect(phase?.attributes.options).toHaveLength(Phase.options.length);

    const tags = form.body.find((f) => f.id === 'tags');
    expect(tags).toMatchObject({ type: 'input', attributes: { label: 'Теги' } });
    expect(tags?.validations?.required).toBeFalsy();

    expect(form.body.map((f) => f.id)).toEqual(['question', 'phase', 'tags', 'answer', 'page']);
  });

  it('Ошибка в правилах: label rules, страница обязательна, игроков 2–5 (D3)', () => {
    const form = load<IssueForm>(`${dir}/rules-bug.yml`);
    expect(form.labels).toEqual(['rules']);
    const page = form.body.find((f) => f.id === 'page');
    expect(page?.validations?.required).toBe(true);
    const players = form.body.find((f) => f.id === 'players');
    expect(players?.type).toBe('dropdown');
    expect(players?.attributes.options).toEqual(['2', '3', '4', '5']);
  });
});

describe('dependabot.yml', () => {
  type Update = {
    'package-ecosystem': string;
    schedule: { interval: string };
    labels: string[];
    groups?: Record<string, unknown>;
    ignore?: { 'dependency-name': string; 'update-types'?: string[] }[];
  };
  const cfg = load<{ version: number; updates: Update[] }>('.github/dependabot.yml');

  it('npm и github-actions, label infra', () => {
    expect(cfg.version).toBe(2);
    expect(cfg.updates.map((u) => u['package-ecosystem'])).toEqual(['npm', 'github-actions']);
    for (const u of cfg.updates) expect(u.labels).toEqual(['infra']);
  });

  it('раз в месяц, минорные и патч-обновления одной группой', () => {
    for (const u of cfg.updates) {
      expect(u.schedule).toEqual({ interval: 'monthly' });
      expect(u.groups).toEqual({
        'minor-and-patch': { patterns: ['*'], 'update-types': ['minor', 'patch'] },
      });
    }
  });

  it('satteri не обновляется отдельно от @astrojs/markdown-satteri', () => {
    expect(cfg.updates[0]!.ignore).toContainEqual({ 'dependency-name': 'satteri' });
  });
});
