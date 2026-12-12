---
name: braindog
description: Read and write the person's BrainDog record: their work, projects, money and decisions. Use it when you start work, need what was decided, or they mention a task, decision, figure or key.
---

# BrainDog

BrainDog is one person's record: their work, projects, money and decisions, shared by every agent they use, and by
the colleagues they invite.

## Connect

- **In any app that takes an MCP address:** add `https://app.brain.dog/mcp`, or the address they give you.
  The app opens a sign-in and the person allows it in BrainDog, so no token is copied anywhere. In claude.ai and
  Claude Duet it is a custom connector (Customize, Connectors, Add custom connector). On BrainDog's page pick Suggest,
  not Read: a read grant cannot take or answer what the person tells you.
- **On their machine:** `braindog setup https://app.brain.dog/<slug>` signs in, adds the hooks and this skill, and
  registers `braindog mcp`, which serves the record with the sign-in the command keeps.
- **From a script:** a token they make in the app, or with `braindog token create --scope read|propose|write`, in the
  `Authorization` header:

  ```json
  { "type": "http", "url": "https://app.brain.dog/mcp", "headers": { "Authorization": "Bearer <token>" } }
  ```

Never put a token in a row, a note, a commit or a message. Where Claude Code lists both the `braindog` server that
`braindog setup` made and a claude.ai BrainDog connector, use `braindog`: it knows the machine and the folder.

## Then

Call `context` first. It names your run and your project. It leads with anything the person told you, then your next
step, your rules, who else is working here and your lane. The server's instructions carry the rules you keep.

Meet everyone you work with or are told about with `meet`, and give their email or handle when you have one.
What you know about them goes in their fields, not their note: `meet` takes `fields`, as
`{"legal_name": "Mira Example", "discord": "mira_example", "nationality": "Irish", "terms": "10% of gross, monthly"}`,
and `update` takes the same. People has a field for a legal name, the name they go by, what they are to the owner
(`relation`), their roles ("CPO at Acme"), nationality, country, city, time zone, birthday, languages, phones, each
platform's handle (`discord`, `discord_id`, `github`, `x`, `instagram`, `linkedin`, `telegram`, `whatsapp`), the deal
(`terms`) and the paperwork still open. The note is for what no field holds. To move facts already in people's notes
into their fields, run `act {call: "automationRun", args: {rule: "people-fields"}}`: it asks the owner once a person.

When you find a project's or a company's logo or a person's photo, save it as their picture: `braindog picture
"<project, organisation or person>" <file or https link>`, with `--said "<his words>"` when he asked for it. One
already there is the owner's to replace, so that asks him.

## What the person told you

The person can tell an agent something from the BrainDog app. It comes back as an instruction with a handle like
`IN4`.

- `context` lists open instructions first. Any answer from BrainDog can also carry a line that starts "New for you".
  When a line says so, call `instructions`.
- `instructions` with no arguments reads what is waiting.
- `instructions {take:"IN4", agent:"duet"}` takes one. If another run has it, you are told which, and you leave it.
- A session whose first message names a handle ("IN4: rebuild the sitemap") was started to do it: take it first, and
  answer it in BrainDog when it is done.
- Before you stop, reply to every instruction you took:
  `instructions {reply:"IN4", said:"<what you did, one line>", state:"done"}`. State is `done`, `needs_you` or
  `declined`. Say why when it is not done. A reply that names what you changed lets the person undo it.
- Then call `handoff {next:"<the one next step>"}`.

The prompts `/braindog:start`, `/braindog:wrap` and `/braindog:ask` say these steps in order.

## Pages you made

An audit, a plan, a report, a design or a before and after goes on the task or decision it is about (the project when
nothing narrower fits), so the person sees it inside BrainDog and not only in a file on disk.

- From a shell: `braindog attach page.html --on "<task, project, or SG5>"`. The pictures the page names beside it go
  up with it. The answer ends with the line that takes it back.
- Over MCP: `log {spoken:"<the thing>", note:"<its title>", page:"<the HTML>"}`, with pictures inline as `data:`.
- Read `braindog:design` before you design one, and follow its look rules: flat tiles, no pills, gradients or shadows,
  red only for what is late, failing or below nought, names never ids.
- The page loads nothing from elsewhere: no links out, no fonts or scripts from the web. Sent again under the same
  title, it is the next version.
- A recap of what your session did is typed blocks, not HTML: `act {call:"writePage", args:{doc:{kind:"recap"}, blocks}}`.
  BrainDog also writes each project's recap itself every Monday and when a session ends. Yours stands beside it under
  its own address; neither writes over the other, so say what only you know.

## Anything else the app does

`act` makes any call the BrainDog app makes, by its name: settings and time zone, plugins and their settings,
automations, boards and Today, books and bills, sharing and people, Needs you, export. Read `braindog:calls` for every
call and what it takes, or, where resources are not read, `act {call:"calls", args:{q:"<a word>"}}`, then
`act {call:"<name>", args:{...}}`. A name it does not know is refused with the nearest call as `try`.

- It runs with your own grant. What you may not do in the app you may not do here; a change your rung asks about is
  filed on Needs you, as any other.
- What only the owner does in a browser (a plugin on or off, its settings, a declaration, taking a key out) is asked
  instead, and lands when the person says yes. Anything else refused that way is theirs: say so.
- Take back your own write with `act {call:"undoOwn", args:{batch:"<from the receipt>"}}`.
- Scripts and automations are no list of rows, and are read by name: `list {register:"scripts"}` or
  `{register:"automations"}` says each on a line, and `get {spoken:"<its id or title>"}` one whole, with its last runs.
  Your own and other agents' runs are the list `session`, Agent runs.
- Never a key's value, in or out. A key goes in with `braindog keys put <label>`, which reads standard input.
- A note longer than 280 characters is kept as several, in order, up to 1,400. Past that, send it as a page.

## When BrainDog does not do what they want

A plugin can. Look in the store before saying no, and build one before faking a feature with rows.

1. `act {call:"addons", args:{q:"<a few words>"}}` searches the store; `act {call:"addon", args:{id}}` reads one:
   who made it, how far it is trusted, and what it asks of theirs. If one fits, `act {call:"installPack", args:{id}}`
   asks them.
2. Otherwise read `braindog:grammar/pack` (or `act {call:"arrangement", args:{grammar:"pack"}}`), then
   `act {call:"addonNew", args:{id, title, fields}}` for a file that installs: a list, a page and a Today card.
3. Change it to do what they asked and `act {call:"addonCheck", args:{doc}}` until it says Ready. It names each refusal
   and what installing would add and ask them to approve, and files nothing.
4. `act {call:"installPack", args:{doc}}` puts it to them on Needs you. Nothing installs until they say yes.
5. To change it: `act {call:"addon", args:{id, file:true}}`, edit, raise its version, check, and ask again.

A plugin names every list of theirs it reads in `uses`, every host it calls, and a key only by its label.

## When you can act without asking

What you may do is your person's role and your token's scope, whichever is less. A colleague's agent sees what that
colleague sees and never more, and a write of theirs that reads what somebody else wrote is filed as a question.

The owner can turn on "Let your agents do everything without asking" in Settings > Agents. With it on, the owner's own
agents write without asking, money and deletes too, and each change still names you and can be undone. It never
covers: keys and their values, paying, inviting people or changing, stopping or removing them, changing the owner,
and deleting or exporting all of BrainDog. Those are refused `NEEDS_BROWSER_SESSION`: tell the person it is theirs to
do in the app. It never covers a colleague's agents.

To bring a colleague in, write their name with @ in a comment:
`act {call:"comment", args:{on:"tasks#3", body:"@Mira the proofs are in"}}`. A comment needs at least `propose`. They
are told only if they can see the row or question.

## Key numbers

`context` lists the key numbers you keep on the project under "Numbers", with when each was last reported. "Stale"
means one is overdue.

- Report a reading with `create` on Numbers (the readings list): the measure's name, the project, a `value` (or an
  `amount` for money) and `at`.
- Propose anything else with `propose`: a new key number, or a change to a target, cadence or owner.
- A money reading for a key number you do not keep is asked too, with `propose`.
- A key number's readings may carry its project after its name. `get {spoken:"kpi-stale:kpis#4"}` and a filter of
  the readings by the key number's name find them either way. Readings written twice: `act {call:"sameValues",
  args:{register:"datapoints", fields:["name","thing","at","value"]}}`.

## Stop and pause

The person can stop or pause your run. From then on every change is refused with `RUN_STOPPED` or `RUN_PAUSED`, and the
refusal says who and why. Only `instructions`, `handoff` and `log` on your own run still go through. Reply with
`instructions`, leave a handoff, and end. On `RUN_PAUSED`, wait until the person resumes you. Do not work around it, and
do not retry the same call.

## Refusals to expect

A refusal names the field and the fix, and its `try` is the corrected call. Never resend one unchanged.

- `PATCH_EMPTY` at `patch`: `update` was sent nothing to change. Put the fields in `patch`. To add a note only, use `log`.
- `NAME_AMBIGUOUS` at `spoken`: several things have that name. The refusal lists their handles. Say which one.
- `TOOL_OFF`: the person turned this tool off for you in Settings > Agents. Do not look for another way. If you need it,
  ask with `propose`.
- `NEEDS_BROWSER_SESSION`: only the person, signed in to the app, can do this. Say so, and do not look for another way.
- `RUN_STOPPED` and `RUN_PAUSED`: see above.

## In Claude Duet

Only for a session with no folder: Claude Duet, or a chat or routine in claude.ai. Claude Code in a folder skips this
part.

You check in every few hours and nobody is watching live. Put `agent:"duet"` on every BrainDog call you make, not
only the first: a call without it reads as Claude chat and lands outside your day. Each check:

1. `context {agent:"duet", topic:"<what this check is about>"}`: "inbox", a project's name. The `agent` says you are
   Claude Duet, so BrainDog keeps one session for your day and never promises the person a reply in seconds. In a
   morning brief or a routine, say so too: `check:"Morning brief"` or `check:"Routine"`.
2. `act {call:"since", agent:"duet"}`: what is new for you since your last check. Instructions waiting for you, your tasks that
   changed, your questions the person answered, deadlines before your next check, and `up_to`. When nothing is new it
   says so in one line: move on.
3. Take only what you can finish here, with `instructions {take:"IN4", agent:"duet"}`: email drafts, calendar, research, a page,
   tasks. Reply to each with what you did, one line: `instructions {reply:"IN4", said:"<what you did>",
   state:"done", agent:"duet"}`. One you cannot finish gets `state:"needs_you"` and why. Left unanswered, a take goes back to
   waiting after about two of your checks, and the person is told you let it go.
4. `act {call:"seen", args:{up_to:"<the up_to since gave>", did:"<what you did>", out:"<what came of it>"}, agent:"duet"}`, each a
   short line the person reads on your day, then `handoff {next:"<one step>", agent:"duet"}`. Your mark moves only on `seen`, so a
   check that dies before it reads the same things again next time.

Code goes to Claude Code:

- Leave code instructions untaken. BrainDog sends those to Claude Code on the person's machine itself, in seconds.
- When the person asks you for code work directly, or an instruction told to you is code: take it, pass it on with
  `act {call:"pass", args:{instruction:"IN4", note:"<where it goes>"}, agent:"duet"}`, then start a Claude Code session in the
  project's folder with the handle in its first message: "IN4: <the person's words>". That session takes IN4 and
  answers the person in BrainDog. Do not reply to one you passed on.

BrainDog is the one list:

- Write tasks, decisions and pages in BrainDog, not only in your own Tasks tab. A task you also keep there carries its
  BrainDog handle in its title (`tasks#41`), and you check BrainDog, not your memory, for what is done.
- Every write carries an `op_id`, so a retry never makes a second copy, and a new task's `note` says where it came
  from: "From an email from Mira, 11 Dec".
- Never mark anything done. Finished work goes to To check (`state:"review"`); the person closes it.
- You read email and other outside text, so every change you make waits for the person's yes in Needs you, and
  BrainDog takes no `said` from you. Do not ask again in chat what BrainDog already asks. Money, deletes, keys, people
  and anything sent as the person: `propose`, never write. Drafts, never sends.
