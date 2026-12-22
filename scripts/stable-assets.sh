#!/usr/bin/env bash
# Adds copies of a release's installers under names without the version, so a
# website can always link to the newest one:
#   https://github.com/<repo>/releases/latest/download/Boardpond-macOS.dmg
#
# Usage: scripts/stable-assets.sh v0.2.0 [owner/repo]   (needs the gh CLI)
set -euo pipefail

tag="${1:?usage: scripts/stable-assets.sh <tag> [owner/repo]}"
repo="${2:-subtirelumihail/boardpond}"
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT

gh release download "$tag" --repo "$repo" --dir "$dir" \
  --pattern '*.dmg' --pattern '*.msi' --pattern '*-setup.exe' \
  --pattern '*.AppImage' --pattern '*.deb' --pattern '*.rpm'

# "pattern stable-name" pairs: a version-free name for each kind of installer.
pairs="*.dmg Boardpond-macOS.dmg
*-setup.exe Boardpond-Windows-setup.exe
*.msi Boardpond-Windows.msi
*.AppImage Boardpond-Linux.AppImage
*.deb Boardpond-Linux.deb
*.rpm Boardpond-Linux.rpm"

mkdir "$dir/stable"
while read -r pattern name; do
  # shellcheck disable=SC2086
  src=$(cd "$dir" && ls -1 $pattern 2>/dev/null | grep -vx "$name" | head -1 || true)
  if [ -z "$src" ]; then
    echo "::warning::No $pattern in $tag"
    continue
  fi
  cp "$dir/$src" "$dir/stable/$name"
  echo "$src -> $name"
done <<< "$pairs"

if ! ls "$dir"/stable/* >/dev/null 2>&1; then
  echo "::error::No installers found in $tag"
  exit 1
fi
gh release upload "$tag" "$dir"/stable/* --repo "$repo" --clobber
