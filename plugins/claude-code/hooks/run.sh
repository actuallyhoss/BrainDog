#!/bin/sh
# The plugin's hooks: Claude Code runs this for SessionStart, SessionEnd, PostToolUse, UserPromptSubmit, PreToolUse and
# Stop, as run.sh start, end, beat, prompt, tool or stop: the six `braindog install` registers; and say, watch and
# permit, the conversation's, the watcher and the permission ask; and took, after a BrainDog instructions or act call.
#
# EACH EVENT GOES TO THE COMMAND LINE'S OWN HOOK SCRIPT, the one `braindog install` and `braindog setup` register, so the
# plugin and an install do one thing the same way: what the person told the run on the next prompt, a stop that holds
# the next tool call, a turn that may not end while the run owes a reply, and the beat that keeps a long session Working.
#
# A PROFILE WHOSE SETTINGS ALREADY RUN THAT HOOK IS LEFT TO THEM, hook by hook, so a profile with the plugin and an
# install runs each hook once and not twice, and a profile whose settings run only the first six still gets the
# watcher and the permission ask from here.
#
# WITH NO COMMAND LINE AT ALL, as in a Claude Code session in the cloud, which reaches BrainDog only through the
# claude.ai connector, the stop and took hooks go to cloud.mjs: a turn may not end, once, while the session holds an
# instruction it took and has not answered. A hook must never stop a session, so every path ends in exit 0, or in the
# script's own.

which="${1:-start}"
case "$0" in */*) here=${0%/*} ;; *) here=. ;; esac

# Beside the command, where `braindog setup`, `braindog install` and the start hook write it.
script="$HOME/.braindog/bin/hooks/braindog-hook.sh"
cli=no
if [ -f "$script" ] || command -v braindog >/dev/null 2>&1; then
  cli=yes
fi

# THE CLOUD'S OWN: with the command line here, its stop hook already knows what the session took.
if [ "$which" = took ]; then
  if [ "$cli" = no ] && command -v node >/dev/null 2>&1; then
    exec node "$here/cloud.mjs" took
  fi
  exit 0
fi

cfg="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
if grep -Eqs "braindog-hook\.(sh|ps1)[^[:space:]]*[[:space:]]+$which\"" "$cfg/settings.json" "$cfg/settings.local.json"; then
  exit 0
fi

if [ -f "$script" ]; then
  exec sh "$script" "$which"
fi

# NO SCRIPT YET: the start and the end go through the command itself, which writes the script for the next session.
# The others wait for it rather than start Node on every prompt and tool call. With no command at all, the stop is
# the cloud's.
case "$which" in
  start | end)
    if command -v braindog >/dev/null 2>&1; then
      BRAINDOG_AGENT=claude braindog hook "$which" || true
    fi
    ;;
  stop)
    if [ "$cli" = no ] && command -v node >/dev/null 2>&1; then
      exec node "$here/cloud.mjs" stop
    fi
    ;;
esac
exit 0
