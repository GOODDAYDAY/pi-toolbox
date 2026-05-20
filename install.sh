#!/usr/bin/env bash
set -euo pipefail

# pi-toolbox install script
# Installs model-stats, better-copy, better-exit-quit, and read-claude-md extensions into pi.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
AGENT_DIR="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
EXT_DIR="$AGENT_DIR/extensions"

echo "=== pi-toolbox installer ==="
echo "Agent dir: $AGENT_DIR"
echo ""

# Ensure extensions directory exists
mkdir -p "$EXT_DIR"

install_pkg() {
  local name="$1"
  local src="$SCRIPT_DIR/packages/$name"
  local dest="$EXT_DIR/$name"

  if [ ! -d "$src" ]; then
    echo "  SKIP $name: source not found at $src"
    return
  fi

  # Remove existing symlink or directory
  if [ -L "$dest" ] || [ -d "$dest" ]; then
    rm -rf "$dest"
  fi

  # On Windows (Git Bash / WSL), symlinks may not work — fall back to copy
  if ln -s "$src" "$dest" 2>/dev/null; then
    echo "  LINK $name → $dest"
  else
    cp -r "$src" "$dest"
    echo "  COPY $name → $dest"
  fi
}

install_pkg "model-stats"
install_pkg "better-copy"
install_pkg "better-exit-quit"
install_pkg "read-claude-md"

echo ""
echo "Done. Restart pi or run /reload to pick up the new extensions."
echo ""
echo "Quick start:"
echo "  1. Start pi"
echo "  2. model-stats: footer shows live token usage; /stats to query"
echo "  3. better-copy: /cc to interactively copy; Ctrl+Shift+Y for quick copy"
echo "  4. better-exit-quit: type 'exit' or 'quit' to leave"
echo "  5. read-claude-md: /claude-md to see discovered CLAUDE.md files"
