#!/usr/bin/env bash
set -euo pipefail

source_commit=$(git rev-parse --verify HEAD)
site_paths=(
  .nojekyll index.html manifest.webmanifest sw.js
  assets/css/styles.css
  assets/icons/apple-touch-icon.png assets/icons/icon-192.png
  assets/icons/icon-512.png assets/icons/icon-maskable.png
  assets/js/app.js assets/js/charts.js assets/js/crypto.js assets/js/model.js
  assets/js/nutrition.js assets/js/pwa.js assets/js/storage.js assets/js/timer.js
  assets/js/training.js assets/js/ui.js assets/js/workouts.js
)
site_entries=$(git ls-tree -r "$source_commit" -- "${site_paths[@]}")
mapfile -t entries <<< "$site_entries"
if [[ ${#entries[@]} -ne ${#site_paths[@]} ]] || [[ $(git ls-tree -r "$source_commit" -- "${site_paths[@]}" | awk '$1 != "100644" {print $1}') ]]; then
  printf '%s\n' 'Проверь наличие и тип файлов сайта в коммите.' >&2
  exit 1
fi

# Build the deployment tree from audited Git blobs without modifying the checkout.
asset_entries=()
for folder in css icons js; do
  names=()
  for path in "${site_paths[@]}"; do
    if [[ $path == assets/"$folder"/* ]]; then names+=("${path##*/}"); fi
  done
  folder_entries=$(git ls-tree "$source_commit:assets/$folder" -- "${names[@]}")
  folder_tree=$(git mktree <<< "$folder_entries")
  asset_entries+=("$(printf '040000 tree %s\t%s' "$folder_tree" "$folder")")
done
asset_tree=$(printf '%s\n' "${asset_entries[@]}" | git mktree)
tree=$({
  git ls-tree "$source_commit" -- .nojekyll index.html manifest.webmanifest sw.js
  printf '040000 tree %s\tassets\n' "$asset_tree"
} | git mktree)

parent=()
previous=$(git rev-parse --verify refs/heads/gh-pages 2>/dev/null || true)
if [[ -n "$previous" ]]; then
  if [[ $(git rev-parse "$previous^{tree}") == "$tree" ]]; then
    printf '%s\n' 'Ветка gh-pages уже содержит эту версию сайта.'
    exit 0
  fi
  parent=(-p "$previous")
fi
commit=$(git commit-tree "$tree" "${parent[@]}" -m "Publish site from $source_commit")
git update-ref refs/heads/gh-pages "$commit" "${previous:-0000000000000000000000000000000000000000}"
git ls-tree -r --name-only "$commit"
