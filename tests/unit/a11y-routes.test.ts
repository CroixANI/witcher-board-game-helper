import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { routesToCheck, TEMPLATE_DIRS } from '../e2e/a11y-routes';

const routes = [
  '',
  'faq/',
  'faq/a/',
  'faq/b/',
  'rules/',
  'rules/x/',
  'rules/y/',
  'turn/',
  'turn/not-my-turn/',
];

describe('routesToCheck (axe на PR и ночью)', () => {
  it('на PR — все отдельные страницы и по одной на шаблон', () => {
    expect(routesToCheck(routes, false)).toEqual([
      '',
      'faq/',
      'faq/a/',
      'rules/',
      'rules/x/',
      'turn/',
      'turn/not-my-turn/',
    ]);
  });

  it('полный прогон — все страницы', () => {
    expect(routesToCheck(routes, true)).toEqual(routes);
  });

  it('шаблонные разделы — это динамические страницы src/pages', () => {
    const dynamic = readdirSync(new URL('../../src/pages/', import.meta.url), {
      recursive: true,
      encoding: 'utf8',
    })
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => file.includes('['))
      .map((file) => file.slice(0, file.indexOf('[')));
    expect(dynamic.sort()).toEqual([...TEMPLATE_DIRS].sort());
  });
});
