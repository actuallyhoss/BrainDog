#!/bin/sh
# Claude Code runs this for SessionStart, SessionEnd, PostToolUse, UserPromptSubmit, PreToolUse and Stop:
# braindog-hook.sh start, end, beat, prompt, tool or stop; and, in the background, for every event a conversation is
# kept from: braindog-hook.sh say.
# It hands the event on standard input to `braindog hook`, which holds all the logic and its tests.
# A hook must never stop a session, so every path ends in exit 0.

which="${1:-start}"
# Its own folder, without starting `dirname`.
case "$0" in */*) dir=${0%/*} ;; *) dir=. ;; esac

# EVERY CALL THIS SCRIPT MAKES IS CLAUDE CODE'S, so the record is reached with the token setup made for Claude Code
# when there is one (http.ts, target).
BRAINDOG_AGENT=claude
export BRAINDOG_AGENT

# NODE KEEPS WHAT IT COMPILED, so a hook after the first starts in about half the time: the sources' types are not
# stripped again and the command is not parsed again. Measured on an M-series Mac, the inbox reader went from 42 to
# 20 ms and the whole command from 77 to 50. A cache he set himself is left as it is.
NODE_COMPILE_CACHE="${NODE_COMPILE_CACHE:-$HOME/.braindog/cache/node}"
export NODE_COMPILE_CACHE

# THE SESSION'S ID, READ BY THE SHELL ITSELF, with no program started: the text after the first "session_id", the
# colon, and the quoted id, as beat.ts and inbox-file.ts name the files by it. An event with none leaves `id` empty.
session_id() {
  after=${raw#*\"session_id\"}
  [ "$after" = "$raw" ] && return
  gap=${after%%\"*}
  case "$gap" in *[!\ :]* | '') return ;; esac
  rest=${after#*\"}
  id=${rest%%\"*}
  case "$id" in '' | *[!A-Za-z0-9._:-]*) id='' ;; *[.:]*) id=$(printf '%s' "$id" | tr '.:' '__') ;; esac
}

# THE HANDOFF NUDGE (14 Dec): many working runs left no next step and the project's step lagged. The prompt hook counts
# the session's prompts in `<id>.prompts` ("count asked"), a handoff tool call zeroes it (`noteHandoff`, inbox-file.ts),
# and a Stop with 15 more prompts than the last time it asked prints one line asking for a handoff, once per 15 prompts.
# Only where the stop hook has nothing else to say, and never a subagent's or a stop a hook held open.
nudge() {
  n=0
  a=0
  [ -f "$cnt" ] && IFS=' ' read -r n a < "$cnt"
  case "$n" in '' | *[!0-9]*) n=0 ;; esac
  case "$a" in '' | *[!0-9]*) a=0 ;; esac
  [ $((n - a)) -ge 15 ] || return 0
  printf '%s %s\n' "$n" "$n" > "$cnt" 2>/dev/null
  printf '{"hookSpecificOutput":{"hookEventName":"Stop","additionalContext":"BrainDog: %s prompts since this run last handed off. Call handoff {next: the step that comes next} now, so the record keeps it."}}\n' "$n"
}

# THE BEAT RUNS AFTER EVERY TOOL CALL, so it reads one file's age before Node starts (beat.ts). The session's stamp
# under ~/.braindog/beats, named from the event's session_id as beat.ts names it; written inside five minutes, the
# beat is already on the record and this ends here, having started no Node. THE STAMP IS TOUCHED HERE ONLY WHEN NODE
# FAILED TO RUN (none, or a command that errors): `hook beat` keeps the stamp itself, and moves it back when its beat did
# not land, so the next tool call tries again in a minute instead of the beat waiting five (14 Dec).
if [ "$which" = beat ]; then
  raw=$(cat)
  id=''
  session_id
  stamp="${HOME}/.braindog/beats/${id:--}"
  [ -n "$(find "$stamp" -mmin -5 2>/dev/null)" ] && exit 0
  printf '%s' "$raw" | node "$dir/../src/main.ts" hook beat >/dev/null 2>&1 || { mkdir -p "${HOME}/.braindog/beats" 2>/dev/null && touch "$stamp" 2>/dev/null; }
  exit 0
fi

# THE PROMPT, TOOL AND STOP HOOKS RUN ON EVERY PROMPT, TOOL CALL AND TURN, so they read the session's flags file before
# Node starts (inbox-file.ts): the words of the hooks that have something to do now, which the bridge and the hooks
# keep beside the inbox file. A hook whose word is not there ends here, having started no program but `cat`, and the
# call goes on. No file is no word: a session with no bridge, or none yet, is never held up. With its word, Node reads
# the inbox file alone (inbox-file.ts as its own entry, which imports nothing but Node's own) and prints what Claude
# Code reads.
case "$which" in
  prompt | tool | stop)
    raw=$(cat)
    id=''
    session_id
    [ -n "$id" ] || exit 0
    # Where the CLI keeps sessions: XDG, else Windows' APPDATA (Git Bash runs this there), else ~/.config.
    cfg="${XDG_CONFIG_HOME:-}"
    [ -z "$cfg" ] && [ -n "${APPDATA:-}" ] && cfg=$(cygpath -u "$APPDATA" 2>/dev/null || printf %s "$APPDATA")
    cfg="${cfg:-$HOME/.config}"
    # THE SESSION'S TURN (inbox-file.ts, turnPath): `work` from his prompt, `rest` once a turn ends with no hook holding
    # it open, so the next start here can tell a window closed at rest from one that died at work. The shell's own
    # printf into the file, so no program starts. A subagent's stop is not the session's.
    turn="$cfg/braindog/sessions/${id}.turn"
    cnt="$cfg/braindog/sessions/${id}.prompts"
    # HIS PROMPT ALSO ENDS THE WATCHER the last turn's end started (watch below): the session is at work, not idle.
    [ "$which" = prompt ] && { printf 'work\n' > "$turn"; rm -f "$cfg/braindog/sessions/${id}.watch"; } 2>/dev/null
    [ "$which" = prompt ] && { n=0; a=0; [ -f "$cnt" ] && IFS=' ' read -r n a < "$cnt"; case "$n" in '' | *[!0-9]*) n=0 ;; esac; case "$a" in '' | *[!0-9]*) a=0 ;; esac; printf '%s %s\n' $((n + 1)) "$a" > "$cnt"; } 2>/dev/null
    # A SESSION THAT WAITED FOR ITS FIRST PROMPT (--print, --sdk-url; hooks.ts, deferredPath) IS ATTACHED NOW: the start hook
    # left a marker instead of opening an empty run, and this prompt starts it again.
    if [ "$which" = prompt ] && [ -f "$cfg/braindog/sessions/${id}.deferred" ]; then
      printf '%s' "$raw" | node "$dir/../src/main.ts" hook start 2>/dev/null
      exit 0
    fi
    flags="$cfg/braindog/sessions/${id}.inbox.flags"
    words=''
    [ -f "$flags" ] && IFS= read -r words < "$flags"
    case " $words " in
      *" $which "*) ;;
      *)
        case "$which:$raw" in stop:*'"agent_id"'*) ;; stop:*) { printf 'rest\n' > "$turn"; } 2>/dev/null ;; esac
        [ "$which" = stop ] && case "$raw" in *'"agent_id"'* | *'"stop_hook_active":true'* | *'"stop_hook_active": true'*) ;; *) nudge ;; esac
        exit 0
        ;;
    esac
    # AN ANSWER MADE READY BEFORE THE HOOK RAN (inbox-file.ts, writeReady), younger than the two minutes a file is
    # good for: printed with cat, the state and flags after it put in place with mv, and no Node started, so a hook with
    # something to say costs what one with nothing does. A subagent, a turn a Stop hook already continued, and a tool
    # named by its server are Node's to judge; a stopped run's own BrainDog tools and ToolSearch go on.
    ready="$cfg/braindog/sessions/${id}.inbox.${which}.ready"
    if [ -f "$ready" ] && [ -n "$(find "$ready" -mmin -2 2>/dev/null)" ]; then
      case "$which:$raw" in
        stop:*'"agent_id"'* | stop:*'"stop_hook_active":true'* | stop:*'"stop_hook_active": true'* | tool:*'"mcp_server"'* | tool:*'"agent_id"'*) ready='' ;;
      esac
      if [ "$which" = tool ] && [ -n "$ready" ]; then
        after=${raw#*\"tool_name\"}
        rest=${after#*\"}
        tool=${rest%%\"*}
        [ "$after" = "$raw" ] && tool=''
        case "$tool" in mcp__braindog__* | mcp__plugin_*_braindog__* | ToolSearch) exit 0 ;; '') ready='' ;; esac
      fi
      # WHAT IS SAID ONCE HAS ITS STATE BESIDE IT, and is claimed before it is printed: Claude Code runs the tool hooks of
      # a batch side by side, and each printed it. The session's claim is the folder inbox-file.ts takes (claim), made
      # with one mkdir that only one hook wins; the file and its state are moved aside first, so a hook that looks after
      # finds neither, then printed, the state put in place and the claim let go. A hook that does not win, or finds
      # something else, lets Node decide, which waits for the claim and reads the state after it. The other hooks'
      # answers were made from the state before, so they go, and Node makes them again when asked.
      if [ -n "$ready" ]; then
        base="${ready%.inbox.*}"
        if [ -f "$ready.state" ] && mkdir "$base.inbox.lock" 2>/dev/null; then
          mine="$ready.$$"
          if mv "$ready" "$mine" 2>/dev/null && mv "$ready.state" "$mine.state" 2>/dev/null; then
            cat "$mine"
            mv -f "$mine.state" "$base.hooks.json" 2>/dev/null
            mv -f "$ready.flags" "$flags" 2>/dev/null
            rm -f "$base".inbox.*.ready "$base".inbox.*.ready.state "$base".inbox.*.ready.flags 2>/dev/null
            rm -f "$mine" 2>/dev/null
            rmdir "$base.inbox.lock" 2>/dev/null
            exit 0
          fi
          rm -f "$mine" "$mine.state" 2>/dev/null
          rmdir "$base.inbox.lock" 2>/dev/null
        elif [ ! -f "$ready.state" ]; then
          # A STOPPED RUN'S DENIAL HAS NO STATE AND REPEATS, to every call at once; only a denial is printed so.
          said=$(cat "$ready" 2>/dev/null)
          case "$said" in *'"permissionDecision":"deny"'*) printf '%s\n' "$said"; exit 0 ;; esac
        fi
      fi
    fi
    printf '%s' "$raw" | node "$dir/../src/inbox-file.ts" "$which" 2>/dev/null
    exit 0
    ;;
  # THE CONVERSATION'S LINE (convo.ts): Claude Code runs this hook in the background (`async`), so it costs the session
  # nothing. Node reads the event from standard input and writes one small line, cut of keys, addresses and phone
  # numbers, to the session's spool; the bridge sends it, or the command named after the word when no bridge is.
  # Everything comes from the event: the session's transcript file is never opened.
  say)
    node "$dir/../src/inbox-file.ts" say "$dir/../src/main.ts" 2>/dev/null
    exit 0
    ;;
  # THE WATCHER: Claude Code runs it in the background after a turn (asyncRewake), and its exit 2, with what he said on
  # stderr, is what wakes an idle session. The shell waits, a sleep at a time, for the word the bridge writes when
  # there is something to wake it with (inbox-file.ts, wakeFor), and only then starts Node, which says it; never while
  # the turn file says work, since a turn a Stop hook kept going is no idle session and its own hooks say it. It ends
  # with nothing when its .watch file is gone or names a newer watcher (his prompt removes it), or after
  # BRAINDOG_WATCH_S seconds (55 minutes; the hook entry gives it the hour). Its code is passed on.
  watch)
    raw=$(cat)
    id=''
    session_id
    [ -n "$id" ] || exit 0
    case "$raw" in *'"agent_id"'*) exit 0 ;; esac
    cfg="${XDG_CONFIG_HOME:-}"
    [ -z "$cfg" ] && [ -n "${APPDATA:-}" ] && cfg=$(cygpath -u "$APPDATA" 2>/dev/null || printf %s "$APPDATA")
    cfg="${cfg:-$HOME/.config}"
    base="$cfg/braindog/sessions/${id}"
    mkdir -p "$cfg/braindog/sessions" 2>/dev/null
    me="$$"
    { printf '%s\n' "$me" > "$base.watch"; } 2>/dev/null || exit 0
    left="${BRAINDOG_WATCH_S:-3300}"
    while [ "$left" -gt 0 ]; do
      who=''
      [ -f "$base.watch" ] && IFS= read -r who < "$base.watch"
      [ "$who" = "$me" ] || exit 0
      if [ -f "$base.inbox.wake.ready" ]; then
        t=''
        [ -f "$base.turn" ] && IFS= read -r t < "$base.turn"
        if [ "$t" != work ]; then
          printf '%s' "$raw" | node "$dir/../src/inbox-file.ts" watch 10
          exit $?
        fi
      fi
      sleep 1
      left=$((left - 1))
    done
    exit 0
    ;;
esac

if ! node "$dir/../src/main.ts" hook "$which"; then
  [ "$which" = start ] && printf 'BrainDog could not start; this session works without shared context.\n'
fi
exit 0
