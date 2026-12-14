#!/usr/bin/env bash
# Copies ONLY the files the live theme needs into <outdir> (default: dist/).
# Hostinger deploys the `deploy` branch built from this folder, so no composer.json,
# package.json, docs or tests ever reach the server (Hostinger would try to run composer/npm).
set -euo pipefail

out="${1:-dist}"
rm -rf "$out"
mkdir -p "$out"

# Whitelist of runtime files and folders.
for path in style.css functions.php index.php front-page.php page.php 404.php screenshot.png .htaccess \
            inc templates parts assets content data; do
  if [ -e "$path" ]; then
    cp -R "$path" "$out/"
  fi
done

# Never ship dev-only files, even if one slipped into a runtime folder.
find "$out" \( -name '*.md' ! -path "$out/content/*" \) -delete
find "$out" \( -name 'composer.*' -o -name 'package*.json' -o -name '.gitkeep' -o -name '*.test.js' \) -delete

for forbidden in composer.json composer.lock package.json package-lock.json docs tests .github node_modules vendor; do
  if [ -e "$out/$forbidden" ]; then
    echo "build-deploy: $forbidden must not be in the deploy bundle" >&2
    exit 1
  fi
done
for required in style.css functions.php index.php .htaccess inc/content-sync.php; do
  if [ ! -e "$out/$required" ]; then
    echo "build-deploy: missing $required" >&2
    exit 1
  fi
done

echo "build-deploy: $(find "$out" -type f | wc -l) files in $out"
