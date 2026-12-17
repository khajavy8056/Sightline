#!/usr/bin/env bash
# Sightline — one-command setup & runner for Termux (Android) and any Linux.
#
# Install and run with ONE line (downloads this file from GitHub, sets up
# everything — prerequisites, dependencies, build — and starts the app):
#
#   curl -fsSL https://raw.githubusercontent.com/khajavy8056/Sightline/main/termux.sh | bash
#
# Or, inside an existing clone:
#
#   bash termux.sh                install whatever is missing, build, start the app
#   bash termux.sh --port 8080    run on another port
#   bash termux.sh --reinstall    force a fresh npm install + build
#   bash termux.sh --help
#
# The first run sets everything up; every run starts the graphical app on
# http://localhost:<port> — English + Persian, charts and the free offline AI
# analysis. On Termux it also installs a home-screen icon (needs the
# Termux:Widget add-on from F-Droid). Every run pulls the latest changes
# from GitHub and rebuilds when needed. Ctrl+C stops the server.
set -euo pipefail

PORT=4319
REINSTALL=0
FIRST_RUN=0
ARGS=("$@")

while [ $# -gt 0 ]; do
  case "$1" in
    --port) PORT="${2:?--port needs a number}"; shift 2 ;;
    --reinstall) REINSTALL=1; shift ;;
    -h|--help) sed -n '2,20p' "$0" 2>/dev/null | sed 's/^# \{0,1\}//' || true; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)" >&2; exit 2 ;;
  esac
done

# ── 0) find the project; if we are not inside it (curl | bash), fetch it ──
IS_TERMUX=0
case "${PREFIX:-}" in *com.termux*) IS_TERMUX=1 ;; esac

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" 2>/dev/null && pwd || true)
if [ ! -f "${SCRIPT_DIR:-/nonexistent}/termux.sh" ] || [ ! -f "${SCRIPT_DIR:-/nonexistent}/package.json" ]; then
  REPO_DIR="${SIGHTLINE_HOME:-$HOME/Sightline}"
  if ! command -v git >/dev/null 2>&1; then
    if [ "$IS_TERMUX" = 1 ]; then
      echo "▸ Termux: installing git …"
      pkg update -y
      pkg install -y git
    else
      echo "✗ git is required to download Sightline. Install git and run the command again." >&2
      exit 1
    fi
  fi
  if [ ! -f "$REPO_DIR/termux.sh" ]; then
    echo "▸ Downloading Sightline from GitHub → $REPO_DIR …"
    git clone --depth 1 https://github.com/khajavy8056/Sightline.git "$REPO_DIR"
  fi
  if [ ! -f "$REPO_DIR/termux.sh" ]; then
    echo "✗ The downloaded copy has no termux.sh. Pull the latest main and run again:" >&2
    echo "   cd $REPO_DIR && git pull && bash termux.sh" >&2
    exit 1
  fi
  cd "$REPO_DIR"
  echo "▸ Setting up in $REPO_DIR …"
  exec bash ./termux.sh ${ARGS[@]+"${ARGS[@]}"}
fi
cd "$SCRIPT_DIR"
URL="http://localhost:$PORT"

# ── 0b) pull the latest changes (the installer doubles as the updater) ──
if [ -d .git ] && [ -z "${SIGHTLINE_PULLED:-}" ]; then
  OLD_SHA=$(git rev-parse HEAD 2>/dev/null || echo none)
  # Only pull when the branch has a real upstream — without one, `git pull`
  # would merge whatever happens to be in FETCH_HEAD (possibly another branch).
  if git rev-parse --abbrev-ref --symbolic-full-name '@{u}' >/dev/null 2>&1; then
    git pull --ff-only --quiet 2>/dev/null || true
  fi
  NEW_SHA=$(git rev-parse HEAD 2>/dev/null || echo none)
  if [ "$OLD_SHA" != "$NEW_SHA" ] && [ -f termux.sh ]; then
    export SIGHTLINE_PULLED=1
    exec bash ./termux.sh ${ARGS[@]+"${ARGS[@]}"}
  fi
fi
BUILT_SHA=$(cat out/.built-sha 2>/dev/null || true)
NOW_SHA=$(git rev-parse HEAD 2>/dev/null || echo none)
STALE=0
if [ "$BUILT_SHA" != "$NOW_SHA" ]; then STALE=1; fi

# ── 1) Termux? install the prerequisites ─────────────────────────────
if [ "$IS_TERMUX" = 1 ]; then
  need=""
  if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then need="$need nodejs"; fi
  command -v git  >/dev/null 2>&1 || need="$need git"
  if [ -n "$need" ]; then
    echo "▸ Termux: installing$need (the only slow part on a fresh phone)…"
    pkg update -y
    # shellcheck disable=SC2086
    pkg install -y $need
    FIRST_RUN=1
  fi
fi

# ── 2) Node 20+ ──────────────────────────────────────────────────────
if ! command -v node >/dev/null 2>&1; then
  echo "✗ Node.js is required." >&2
  if [ "$IS_TERMUX" = 1 ]; then echo "   Run: pkg install nodejs" >&2
  else echo "   Install Node 20+ from https://nodejs.org" >&2; fi
  exit 1
fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "✗ Node $NODE_MAJOR found, but 20+ is required." >&2
  exit 1
fi

# ── 3) dependencies + build (only when missing, or --reinstall) ─────
if [ "$REINSTALL" = 1 ] || [ ! -d node_modules ] || [ "$STALE" = 1 ]; then
  echo "▸ Installing npm dependencies (Electron download is skipped — it is not needed here)…"
  npm install --ignore-scripts
  FIRST_RUN=1
fi

if [ "$REINSTALL" = 1 ] || [ ! -f out/cli/sightline.js ] || [ ! -f out/webui/page.html ] || [ "$STALE" = 1 ]; then
  echo "▸ Building (first time takes about a minute)…"
  if ! npm run build; then
    echo "▸ Full build unavailable (no Electron types) — building the CLI, engine and app server only…"
    node scripts/prepare-install.mjs
    node scripts/copy-assets.mjs
  fi
  if [ -d .git ]; then git rev-parse HEAD > out/.built-sha 2>/dev/null || true; fi
  FIRST_RUN=1
fi

# ── 4) Termux: home-screen icon (Termux:Widget add-on reads this dir) ─
if [ "$IS_TERMUX" = 1 ]; then
  mkdir -p "$HOME/.shortcuts"
  REPO_NOW=$(pwd)
  if [ ! -f "$HOME/.shortcuts/Sightline" ]; then
    cat > "$HOME/.shortcuts/Sightline" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
# Sightline — tap to start the app and open it in the browser.
exec bash "$REPO_NOW/termux.sh"
EOF
    chmod +x "$HOME/.shortcuts/Sightline"
    echo "✓ Home-screen icon installed: “Sightline”."
    echo "  (One-time: install the Termux:Widget add-on from F-Droid, then add its"
    echo "   widget to your home screen — the icon appears as “Sightline”.)"
  fi
fi

# ── 5) already serving? ──────────────────────────────────────────────
# node exits 0 = our app answers, 1 = port free, 2 = something else listens
check_port() {
  PORT_STATE=0
  node -e '
const url = "http://127.0.0.1:" + process.argv[1] + "/";
fetch(url, { signal: AbortSignal.timeout(800) })
  .then((r) => r.text())
  .then((t) => process.exit(t.includes("Sightline") ? 0 : 2))
  .catch(() => process.exit(1));
' "$PORT" || PORT_STATE=$?
}
check_port

if [ "$PORT_STATE" = 0 ]; then
  if [ "$STALE" = 1 ]; then
    # We just rebuilt but an old process is still serving the previous code —
    # restart it so what the user sees matches what is on disk.
    echo "▸ New code was built — restarting the running server…"
    if ! command -v pkill >/dev/null 2>&1; then
      echo "✗ pkill not found. Run: pkg install procps — then re-run this script." >&2
      exit 1
    fi
    pkill -f "sightline.js ui --port $PORT" 2>/dev/null || true
    for _ in 1 2 3 4 5 6 7 8; do
      sleep 1
      check_port
      [ "$PORT_STATE" -ne 0 ] && break
    done
    if [ "$PORT_STATE" = 0 ]; then
      echo "✗ The old server did not stop. Stop it with: pkill -f sightline.js" >&2
      exit 1
    fi
    if [ "$PORT_STATE" = 2 ]; then
      echo "✗ Port $PORT is used by another program. Try: bash termux.sh --port 8080" >&2
      exit 1
    fi
    # PORT_STATE = 1 → port is free; fall through and start the new server.
  else
    echo "✓ Already running → $URL"
    command -v termux-open-url >/dev/null 2>&1 && termux-open-url "$URL" || true
    exit 0
  fi
fi
if [ "$PORT_STATE" = 2 ]; then
  echo "✗ Port $PORT is used by another program. Try: bash termux.sh --port 8080" >&2
  exit 1
fi

# ── 6) start ─────────────────────────────────────────────────────────
if [ "$FIRST_RUN" = 1 ]; then
  echo
  echo "Setup finished. To start it with one word from now on:"
  echo "    echo \"alias sight='bash $PWD/termux.sh'\" >> ~/.bashrc && source ~/.bashrc"
  echo
fi

echo "▸ Starting Sightline → $URL   (stop with Ctrl+C)"
if [ "$IS_TERMUX" = 1 ]; then
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock || true
  trap 'command -v termux-wake-unlock >/dev/null 2>&1 && termux-wake-unlock || true' EXIT
  command -v termux-open-url >/dev/null 2>&1 && { sleep 1; termux-open-url "$URL"; } || true
fi

exec node out/cli/sightline.js ui --port "$PORT" --no-open
