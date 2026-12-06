# Шрифт заголовков

**Cormorant SemiBold** (The Cormorant Project Authors, лицензия SIL OFL 1.1 — `OFL.txt`).
Исходник: <https://github.com/CatharsisFonts/Cormorant> (`fonts/ttf/Cormorant-SemiBold.ttf`).

`cormorant-semibold-subset.woff2` — subset без хинтинга (≈ 15 КБ): кириллица, базовая латиница, типографские знаки, стрелки. Остальные символы (например, ①–⑧ в заголовках шагов) берутся из запасного шрифта.

Пересборка (нужны `fonttools` и `brotli`):

```bash
pyftsubset Cormorant-SemiBold.ttf \
  --unicodes="U+0020-007E,U+0410-044F,U+0401,U+0451,U+00A0,U+00AB,U+00BB,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+201E,U+2026,U+2116,U+2192,U+2190,U+00B7,U+2022,U+00D7,U+00B0,U+00A7,U+2212" \
  --layout-features='kern,liga' --no-hinting --desubroutinize --flavor=woff2 \
  --output-file=cormorant-semibold-subset.woff2
```

Лимит размера (≤ 40 КБ) проверяет `npm run check:budget`.
