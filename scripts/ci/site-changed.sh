#!/usr/bin/env bash
# Меняет ли PR сайт: читает пути из stdin (по одному в строке), печатает true или false.
# false только если каждый путь заведомо не участвует в сборке и e2e; пустой список — true.
set -euo pipefail

site=false
count=0
while IFS= read -r path || [[ -n $path ]]; do
  [[ -z $path ]] && continue
  count=$((count + 1))
  case $path in
    docs/* | openspec/* | .claude/* | .agents/*) ;;
    */*) site=true ;; # src/content/**/*.md — это страницы сайта
    *.md) ;;          # .md только в корне
    *) site=true ;;
  esac
done

((count)) || site=true
echo "$site"
