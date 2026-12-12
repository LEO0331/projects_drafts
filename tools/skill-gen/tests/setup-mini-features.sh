#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
MINI="$ROOT/mini-features"
mkdir -p "$MINI"

features=(
  LoginForm
  TodoList
  MovieApp
  NoteApp
  AgencyWebPage
  SoundEffectBoard
)

for f in "${features[@]}"; do
  target="../$f"
  link="$MINI/$f"
  if [[ ! -d "$ROOT/$f" ]]; then
    echo "Missing feature directory: $ROOT/$f" >&2
    exit 1
  fi
  if [[ -L "$link" ]]; then
    rm "$link"
  elif [[ -e "$link" ]]; then
    echo "Refusing to replace non-symlink: $link" >&2
    exit 1
  fi
  ln -s "$target" "$link"
  echo "linked $link -> $target"
done
