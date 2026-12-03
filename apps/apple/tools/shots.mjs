/**
 * The simulator screenshot walk (plan section 6), light and dark, into `.notes/shots/apps/<milestone>/` under the main
 * checkout (never the tracked tree).
 *
 *   node apps/apple/tools/dev.mjs                      the Cloud on this Mac, with a seeded record
 *   pnpm --filter @braindog/web dev                    the web app on 5183
 *   node apps/apple/tools/build.mjs sim --server http://localhost:5183 --press email:mina@the-studio.example
 *   node apps/apple/tools/build.mjs sim --server http://localhost:5183 --launch --press code:<the six digits>
 *   node apps/apple/tools/shots.mjs m2 [--only today,needs] [--themes light,dark]
 *
 * ONE SIMULATOR, THE ONE BOOTED, or the one named (`--device "N2 iPad"`, booted, whatever else is). It refuses when none
 * or more than one is booted and none is named, and it builds nothing: it relaunches
 * what `build.mjs sim` last installed, signed in, with a Debug launch press per screen (`BrainDogApp.swift`, `Links`),
 * which calls exactly what the screen's controls call. The status bar reads 9:41 and full.
 *
 * A step may write to the record (Add, an answer): the seed is a dev record on this Mac and nothing else.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { argv, exit } from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';

const apple = join(import.meta.dirname, '..');
const [milestone = 'm2', ...rest] = argv.slice(2);
const opt = (name) => {
  const at = rest.indexOf(`--${name}`);
  return at >= 0 ? rest[at + 1] : null;
};
const only = opt('only')?.split(',') ?? null;
const themes = (opt('themes') ?? 'light,dark').split(',');
/* `--out <folder>`: where the pictures go, for a lane that keeps its own. */
const out = opt('out') ?? join(homedir(), 'Developer', 'braindog', '.notes', 'shots', 'apps', milestone);
/* `--server http://localhost:5203`: another lane's web dev server may hold 5183. */
const server = opt('server') ?? 'http://localhost:5183';
/* `--device <name>`: this lane's own simulator, beside another lane's. */
const named = opt('device');

/** Each screen: its name, the launch press (`go:` steps joined by `;;`, three seconds apart), and how long to wait. */
const WALKS = {
  /* EVERY SCREEN ONCE, on Maya's demo record (`demo-record.mjs make`): what a polish pass looks at. */
  all: [
    /* THE TABS AS THE DESIGN DRAWS THEM (the rewrite of 2 Dec): Today, Work, Agents, Pages, More, then Search. */
    ['today', 'go:tab:/', 9],
    ['today-end', 'go:tab:/;;end', 12],
    ['work', 'go:tab:/?work', 10],
    ['work-from-today', 'go:tab:/;;click:main a[href$="?work"]', 13],
    ['agents', 'go:tab:/p/agents', 9],
    ['pages', 'go:tab:/pages', 9],
    ['more', 'go:tab:/?menu', 9],
    ['money', 'go:/p/money', 11],
    ['money-end', 'go:/p/money;;end', 14],
    ['projects', 'go:/p/portfolio', 11],
    ['project', 'go:/p/tidepool', 11],
    ['people', 'go:/p/people', 11],
    ['person', 'go:/r/people/8', 11],
    ['tasks', 'go:/r/tasks', 11],
    ['task', 'go:/r/tasks/13', 11],
    ['activity', 'go:/audit', 11],
    ['slash', 'go:/slash', 11],
    ['search-empty', 'go:search:', 8],
    ['search-results', 'go:search:north', 10],
    ['account', 'go:account', 8],
    ['settings', 'go:settings', 8],
    ['settings-area', 'go:/settings/notifications', 12],
    ['tell-empty', 'go:tell:', 7],
    ['tell-typed', 'go:tell:New project: autumn fair|Paid $120 for the domain renewal yesterday|Call June tomorrow', 8],
    ['ask', 'go:ask:What is due this week?', 7],
    ['widgets', 'go:widgets', 9],
    ['widgets2', 'go:widgets2', 9],
    ['share-link', 'go:share:Read before the launch https://www.example.com/spring-launch-checklist', 9],
    ['share-photo', 'go:share:Paid $34 for lunch with June today|photo', 9],
    ['lock-cover', 'go:tab:/;;lock', 8],
    ['attach', 'go:attach', 9],
    ['share-web', 'go:/p/tidepool;;click:.share-trigger', 14],
    ['send-web', 'go:/p/tidepool;;click:.sb-more', 14],
    ['refreshing', 'go:tab:/?work;;refreshing', 12],
    ['bounce', 'go:tab:/;;offset:-260', 12],
  ],
  m2: [
    ['today', 'go:tab:/', 9],
    ['work', 'go:tab:/?work', 10],
    ['card', 'go:/decide/SG3', 11],
    ['pushed-list', 'go:tab:/;;click:main a[href*="/r/"]', 13],
    ['money', 'go:/p/money', 11],
    ['search-empty', 'go:search:', 8],
    ['search-results', 'go:search:brand', 10],
    ['account', 'go:account', 8],
    ['settings', 'go:settings', 8],
    ['settings-sessions', 'go:/settings/signing-in;;see:.sessions', 15],
  ],
  /* NEEDS YOU IS WORK'S NOW (the rewrite of 2 Dec), its answers the web's own: the native list and its swipes are gone. */
  m3: [
    ['work', 'go:tab:/?work', 10],
    ['tell-empty', 'go:tell:', 7],
    ['tell-typed', 'go:tell:New project: autumn fair|Paid £120 for the domain renewal yesterday|Call Nadia tomorrow', 8],
    ['tell-ask', 'go:ask:What is due this week?', 7],
    ['tell-receipt', 'go:tell:New project: winter market|Call Nadia tomorrow;;tellAdd', 12],
  ],
  /* M5: the widgets and the share sheet are drawn by their own views in a Debug gallery over the app (`Gallery.swift`),
     since nobody can add a widget to a simulator's Home Screen or press Share in another app without a finger. */
  m5: [
    ['widgets', 'go:widgets', 9],
    ['share-link', 'go:share:Read before the launch|https://www.example.com/spring-launch-checklist', 9],
    ['share-photo', 'go:share:Paid £34 for lunch with Nadia today|photo', 9],
    ['tell-widget-opens', 'go:tab:/;;tellLink', 10],
  ],
  /* M4 and M5's second pass: a push as it lands (sent with `simctl push`, see PUSHES below), the native phone settings
     with Face ID lock and Say what it is about, the lock cover, the press-and-hold actions, and the new widgets. */
  /* AUDIT 7, 8, 9 AND 12: the widgets as Today's tiles say them (key numbers with their age, Coming up, Needs you from
     Work), Agents now and New to read at every size, the gallery's own sample beside the record's, Tell an agent from the
     app and from the share sheet. The iPad's sidebar is the `pad` walk, on an iPad. */
  n2: [
    ['widgets', 'go:widgets', 10],
    ['widgets2', 'go:widgets2', 9],
    ['widgets3', 'go:widgets3', 10],
    ['widgets3-sample', 'go:widgets3:sample', 9],
    ['agent-tell', 'go:agent', 10],
    ['share-agent', 'go:share-agent:Check the launch checklist before Friday', 10],
    ['tell-agent-intent-opens', 'go:tab:/;;agent:S1', 11],
  ],
  pad: [
    ['sidebar-today', 'go:tab:/', 16],
    ['sidebar-work', 'go:tab:/?work', 16],
    ['sidebar-agents', 'go:tab:/p/agents', 30],
    ['sidebar-money', 'go:/p/money', 18],
    ['sidebar-folded', 'go:bar;;tab:/p/agents', 30],
  ],
  ios4: [
    ['settings-phone', 'go:settings', 9],
    ['lock-cover', 'go:tab:/;;lock', 8],
    ['quick-tell', 'go:quick:tell', 8],
    ['quick-needs', 'go:quick:needs', 8],
    ['quick-search', 'go:quick:search', 8],
    ['push-opens-question', 'go:push:/decide/SG1', 11],
    ['push-opens-session', 'go:push:/agents/S1', 11],
    ['widgets-due-number', 'go:widgets2', 9],
  ],
};

/* Pushes for the walk, shown on the lock screen and as a banner over the app: what Apple would carry (`apns.ts`), the
   record's name before every path as the Worker puts it. `--record <slug>`: the signed-in record's (Maya's by default). */
const record = opt('record') ?? 'maya-demo';
const pushed = (open, kind, body, category, why) => ({
  aps: { alert: { title: 'BrainDog', body }, sound: 'default', category, 'mutable-content': 1, 'thread-id': record },
  open: `/${record}${open}`,
  kind,
  ...(why ? { why } : {}),
  record,
});
const PUSHES = {
  ios4: [
    ['push-question', pushed('/decide/SG1', 'needs', 'Something in your BrainDog needs you', 'question')],
    ['push-mention', pushed('/decide/SG2/thread', 'people', 'Someone mentioned you in a comment', 'open')],
    ['push-session', pushed('/agents/S1', 'agents', 'An agent needs your answer', 'open', 'asks')],
  ],
};

const walk = WALKS[milestone];
if (!walk) {
  console.error(`There is no walk called ${milestone}: ${Object.keys(WALKS).join(' or ')}.`);
  exit(1);
}

const booted = Object.values(JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'booted', '-j'], { encoding: 'utf8' })).devices)
  .flat()
  .filter((d) => named === null || d.name === named);
if (booted.length !== 1) {
  console.error(booted.length === 0 ? 'No simulator is booted: run build.mjs sim first.' : `${booted.length} simulators are booted; shut all but one down.`);
  exit(1);
}
const udid = booted[0].udid;
mkdirSync(out, { recursive: true });
spawnSync('xcrun', ['simctl', 'status_bar', udid, 'override', '--time', '9:41', '--batteryLevel', '100', '--batteryState', 'charged', '--cellularBars', '4', '--wifiBars', '3']);

for (const theme of themes) {
  spawnSync('xcrun', ['simctl', 'ui', udid, 'appearance', theme]);
  for (const [name, press, wait] of walk) {
    if (only && !only.includes(name)) continue;
    spawnSync('node', [join(apple, 'tools', 'build.mjs'), 'sim', '--server', server, '--launch', '--press', press, ...(named ? ['--device', named] : [])], { stdio: 'ignore' });
    await sleep(wait * 1000);
    const file = join(out, `${name}-${theme}.png`);
    spawnSync('xcrun', ['simctl', 'io', udid, 'screenshot', file], { stdio: 'ignore' });
    console.log(`  ${name}-${theme}.png`);
  }
  for (const [name, payload] of PUSHES[milestone] ?? []) {
    if (only && !only.includes(name)) continue;
    spawnSync('node', [join(apple, 'tools', 'build.mjs'), 'sim', '--server', server, '--launch', '--press', 'go:tab:/', ...(named ? ['--device', named] : [])], { stdio: 'ignore' });
    await sleep(8000);
    const file = join(out, `${name}.apns`);
    writeFileSync(file, JSON.stringify(payload));
    spawnSync('xcrun', ['simctl', 'push', udid, 'dog.brain.app', file], { stdio: 'ignore' });
    await sleep(3000);
    spawnSync('xcrun', ['simctl', 'io', udid, 'screenshot', join(out, `${name}-${theme}.png`)], { stdio: 'ignore' });
    console.log(`  ${name}-${theme}.png`);
  }
}
