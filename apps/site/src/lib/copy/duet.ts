/**
 * The words of `/duet`, the one page on the site that names Claude Duet (12 December, the Duet build: "the home page
 * names no product; only /duet names Claude Duet"). The page imports this file itself, as the Slash page does its own,
 * so `copy.ts` does not spread it. Maya's names and figures in its drawings are `lib/demo/maya.ts`'s.
 *
 * EVERY SENTENCE IS TRUE OF WHAT IS BUILT, or of Anthropic's own pages for Duet (read 11 December,
 * `loop/plans/duet-2026-12-11/reports`): Duet checks every few hours, reads the account's connectors and skills,
 * runs routines and a morning brief, and no app can reach its Tasks tab. BrainDog treats every Duet session as one
 * that read outside text, so its changes come to Needs you as questions until it earns a kind (`ladder.ts`).
 */
import { DOCS, MCP } from '../links.ts';

/** Where the skill file is served from `static/`; the skill's own lane writes it there. */
export const SKILL_ZIP = '/braindog-skill.zip';

export const duetPage = {
  head: {
    kicker: 'Claude Duet + BrainDog',
    title: 'Duet does the work. BrainDog keeps it.',
    lead: 'Connect BrainDog to Claude Duet in two minutes. Duet reads your projects, tasks and decisions at every check, and everything it does lands in one record your other agents and your team can see.',
    connect: 'Connect Claude Duet',
    how: 'How it works',
  },

  /* THE HEAD'S PICTURE: one of Duet's checks writing a question to BrainDog, and a coding session reading it. */
  picture: {
    label: "A drawing: Claude Duet's morning check writes a question to BrainDog, and Claude Code reads it before it starts",
    check: (at: string) => `${at} check`,
    writes: 'writes it to BrainDog',
    reads: 'everyone reads it',
    needs: 'Needs you',
    asked: 'Suggested by Claude Duet. It read your email, so it asks.',
    read: (at: string, what: string) => `read it at ${at}, ${what}`,
  },

  lands: {
    title: 'What lands where',
    say: 'Duet and the agents you already use read the same record and write to it. You decide in one list.',
    label: 'A diagram: Claude Duet and your other agents read from and write to BrainDog, and BrainDog asks you',
    duet: { name: 'Claude Duet', lines: ['Checks every few hours', 'Morning brief', 'Routines', 'Email, calendar, research'] },
    others: { name: 'Claude Code, ChatGPT, Cursor, your team', say: 'Write here as they work' },
    braindog: { parts: ['Tasks', 'Decisions', 'Pages', 'Money', 'Keys', 'Needs you'] },
    you: { name: 'You', lines: ['Decide in one list', 'Undo anything', "Pushed to your phone when it can't wait"] },
    arrows: {
      duetIn: 'writes what it did',
      duetOut: 'reads at every check',
      othersIn: 'write as they work',
      othersOut: 'read before they start',
      ask: 'asks you',
      yes: 'your yes',
    },
  },

  steps: {
    title: 'Connect in three steps',
    say: 'About two minutes, once. Every check after that starts from your record.',
    one: {
      title: 'Add BrainDog in Claude',
      say: 'Settings › Connectors › Add custom connector. Paste this address, then pick Suggest when BrainDog asks.',
      address: MCP,
      copy: 'Copy the address',
    },
    two: {
      title: 'Add the BrainDog skill',
      say: 'Download it here, then Customize › Skills › Upload.',
      name: 'BrainDog skill',
      sub: 'How to read and write your record',
      download: 'Download the skill',
    },
    three: {
      title: 'Give Duet its rules',
      say: "Paste these into Duet's instructions.",
      rules:
        "Read BrainDog first at every check. Write tasks, decisions and pages there, not only in your Tasks tab. Put a BrainDog task's handle in any Claude Code session you start. Never mark a task done: move it to To check.",
    },
  },

  routines: {
    title: 'Routines to paste',
    say: 'Paste one into Duet as a routine. Each reads BrainDog first and writes what it found back to it.',
    list: [
      { icon: 'sun', text: 'Every morning at 8, read what waits in BrainDog and put it in my brief.' },
      { icon: 'calendar', text: 'After each meeting, suggest the tasks and decisions in BrainDog.' },
      { icon: 'file', text: "Every Friday at 4, write the week's recap as a BrainDog page." },
      { icon: 'clock', text: "Every day at 5, find anything waiting on someone for three days and draft a nudge. Don't send." },
    ],
  },

  expect: {
    title: 'What to expect',
    say: 'What Duet does well here, and where it stops.',
    list: [
      { icon: 'board', lead: "Duet's own Tasks tab stays in Claude.", rest: "BrainDog doesn't copy it. Duet works from BrainDog instead." },
      { icon: 'shield', lead: 'Duet asks before it changes anything here.', rest: 'It reads your email, so a yes is always yours.' },
      { icon: 'clock', lead: 'Duet hears you at its next check, every few hours.', rest: 'Anything urgent comes to your phone from BrainDog at once.' },
      { icon: 'terminal', lead: 'Code goes straight from BrainDog to Claude Code in seconds.', rest: 'Duet passes code on only when you ask Duet.' },
    ],
  },

  team: {
    title: 'On a Claude Team plan',
    /* Team plans switch Duet on by themselves on 17 December unless an owner keeps it off (Anthropic's help, read
       11 December), so "from 17 Dec" stays true after the day. */
    say: "From 17 Dec every seat gets its own Duet, and they don't share a list. Connect each one to the same BrainDog and the team works from one.",
    link: 'How sharing works',
    href: `${DOCS}/use/sharing`,
    head: 'Team',
    count: (people: number) => `${people} people · ${people} Claude Duets · one list`,
    checked: (at: string) => `Checked ${at}`,
    waiting: (n: number) => `${n} suggestions wait in one list, each with whose Duet made it.`,
    label: "A drawing: a team of four in BrainDog, each person's Claude Duet with its last check",
  },

  faq: {
    title: 'Questions',
    questions: [
      {
        q: 'Does BrainDog use my Claude plan?',
        a: "No. Duet's checks count on your Claude limit. BrainDog never runs Claude for you and never sees your Claude login.",
      },
      {
        q: "Does it sync Duet's Tasks tab?",
        a: "No app can read or write that tab. BrainDog is the list Duet works from, so there's nothing to sync.",
      },
      {
        q: 'What does a check cost?',
        a: "Each Duet check reads what changed since its last one. When nothing has, that's one line.",
      },
      {
        q: 'Can Duet change things on its own?',
        a: 'Not at first. It starts at Suggest. After ten kept changes of one kind in two weeks, BrainDog offers to let it do that kind alone.',
        link: { label: 'How approvals work', href: `${DOCS}/use/decide` },
      },
      {
        q: 'What about ChatGPT, Cursor or my team?',
        a: "They connect the same way and write to the same record. That's the point.",
        link: { label: 'Connect your agents', href: '/agents' },
      },
    ],
  },

  /** The last ask, on the free tile: the home page's words, with Duet in them. */
  free: {
    say: 'Sign up with your email, then connect Duet in two minutes. No card.',
  },
} as const;
