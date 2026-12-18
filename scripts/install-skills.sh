#!/usr/bin/env bash
# install-skills.sh — OpenCode 用スキルを .opencode/skills/ に導入する（リポジトリにはコミットしない）
#
# 使い方: bash scripts/install-skills.sh
# 依存: git, python3
#
# スキルは .gitignore 済みの .opencode/skills/ に置き、ライセンス控えは .opencode/skills/.licenses/ に保存する。
# 固定コミットから取得するため、上流の更新とは独立して再現できる。

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$ROOT/.opencode/skills"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/ebisu-skills.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

# --- pinned commits (2026-12-18 時点) ---
MAJID_REPO="https://github.com/majidmanzarpour/threejs-game-skills.git"
MAJID_SHA="def2d5b2525bde4cfc1a4f4be33049f7a09c60c9"

GAMEDEV_REPO="https://github.com/gamedev-skills/awesome-gamedev-agent-skills.git"
GAMEDEV_SHA="70affc740b0922045f13f673e582c9605b3e7069"

SCOTT_REPO="https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills.git"
SCOTT_SHA="9384ecd3073733427b21748eb07d10b288142392"

BLENDER_REPO="https://github.com/czlonkowski/blender-web-3d-skill.git"
BLENDER_SHA="858762f1add7f1d9f5dcb1fb1d0b55f71906bf0d"

mkdir -p "$DEST/.licenses"

clone_pinned() {
  local name="$1" url="$2" sha="$3"
  local dir="$TMP/$name"
  git clone -q --filter=blob:none --no-checkout "$url" "$dir"
  git -C "$dir" fetch -q --depth 1 origin "$sha"
  git -C "$dir" checkout -q --detach "$sha"
}

clone_pinned_sparse() {
  local name="$1" url="$2" sha="$3"
  shift 3
  local dir="$TMP/$name"
  git clone -q --filter=blob:none --no-checkout "$url" "$dir"
  git -C "$dir" sparse-checkout init --cone
  git -C "$dir" sparse-checkout set "$@"
  git -C "$dir" fetch -q --depth 1 origin "$sha"
  git -C "$dir" checkout -q --detach "$sha"
}

copy_skill() {
  local src="$1" name="$2"
  if [ ! -f "$src/SKILL.md" ]; then
    echo "ERROR: SKILL.md が見つかりません: $src" >&2
    exit 1
  fi
  rm -rf "${DEST:?}/$name"
  cp -R "$src" "$DEST/$name"
  echo "installed: $name"
}

# --- 1. majidmanzarpour/threejs-game-skills (MIT) ---
clone_pinned majid "$MAJID_REPO" "$MAJID_SHA"
for d in "$TMP"/majid/skills/*; do
  copy_skill "$d" "$(basename "$d")"
done
cp "$TMP/majid/LICENSE" "$DEST/.licenses/threejs-game-skills.MIT.LICENSE"

# --- 2. gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0) ---
clone_pinned gamedev "$GAMEDEV_REPO" "$GAMEDEV_SHA"
for rel in \
  skills/disciplines/audio-design \
  skills/disciplines/camera-systems \
  skills/disciplines/input-systems \
  skills/disciplines/level-design \
  skills/disciplines/performance-optimization \
  skills/web-engines/web-game-playtest; do
  copy_skill "$TMP/gamedev/$rel" "$(basename "$rel")"
done
cp "$TMP/gamedev/LICENSE" "$DEST/.licenses/awesome-gamedev-agent-skills.Apache-2.0.LICENSE"
[ -f "$TMP/gamedev/NOTICE" ] && cp "$TMP/gamedev/NOTICE" "$DEST/.licenses/awesome-gamedev-agent-skills.NOTICE"

# --- 3. scottstts/Threejs-Awesome-Graphics-Agent-Skills (MIT) — 厳選した 4 つのみ ---
clone_pinned_sparse scott "$SCOTT_REPO" "$SCOTT_SHA" \
  skills/threejs-procedural-architecture \
  skills/threejs-lighting-and-gi \
  skills/threejs-shadow-systems \
  skills/threejs-exposure-color-grading
for s in \
  threejs-procedural-architecture \
  threejs-lighting-and-gi \
  threejs-shadow-systems \
  threejs-exposure-color-grading; do
  copy_skill "$TMP/scott/skills/$s" "$s"
done
cp "$TMP/scott/LICENSE" "$DEST/.licenses/threejs-awesome-graphics-agent-skills.MIT.LICENSE"

# --- 4. czlonkowski/blender-web-3d-skill (MIT) ---
clone_pinned blender "$BLENDER_REPO" "$BLENDER_SHA"
copy_skill "$TMP/blender/plugins/blender-web-3d/skills/blender-web-3d" "blender-web-3d"
cp "$TMP/blender/LICENSE" "$DEST/.licenses/blender-web-3d-skill.MIT.LICENSE"

# --- 5. API 依存の 3 スキルを OpenCode の一覧から隠す（登録はする） ---
python3 - "$DEST" <<'PY'
from pathlib import Path
import sys

dest = Path(sys.argv[1])
hidden = ["threejs-3d-generator", "threejs-image-generator", "threejs-audio-generator"]
for name in hidden:
    path = dest / name / "SKILL.md"
    s = path.read_text(encoding="utf-8")
    if not s.startswith("---\n"):
        raise SystemExit(f"frontmatter not found: {path}")
    end = s.find("\n---\n", 4)
    if end < 0:
        raise SystemExit(f"frontmatter end not found: {path}")
    front = s[4:end]
    if "opencode/autoinvoke" not in front:
        s = s[:end] + "\nmetadata:\n  opencode/autoinvoke: false" + s[end:]
        path.write_text(s, encoding="utf-8")
        print(f"hidden: {name}")
PY

echo "done: $DEST"
