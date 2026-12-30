// Какие собранные страницы проверяет axe. На PR — по одной на шаблон, все страницы — в ночном
// прогоне (E2E_FULL=1, .github/workflows/nightly.yml).

/** Разделы, где все страницы собраны из одного шаблона (`[slug]`, `[id]`). */
export const TEMPLATE_DIRS = ['faq/', 'rules/'];

export function routesToCheck(routes: readonly string[], full: boolean): string[] {
  if (full) return [...routes];
  const seen = new Set<string>();
  return routes.filter((route) => {
    const dir = TEMPLATE_DIRS.find((d) => route.startsWith(d) && route !== d);
    if (dir === undefined) return true;
    if (seen.has(dir)) return false;
    seen.add(dir);
    return true;
  });
}
