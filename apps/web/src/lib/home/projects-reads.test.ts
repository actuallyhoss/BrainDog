/**
 * The Projects board's read, once at a time (`projects-reads.ts`): a new ask drops the answer out, the record's moves read
 * again at most once a quiet period, and a failure is said only for the ask it answers.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { coalesced } from './projects-reads.ts';

/** A board read whose answers the test hands back one by one, on a clock and a timer the test moves. */
function rig() {
  let t = 0;
  const timers: { at: number; fn: () => void; off: boolean }[] = [];
  const pending: { ok: (v: string) => void; no: () => void }[] = [];
  const drawn: string[] = [];
  let failed = 0;
  let asked = 0;
  const reads = coalesced<string>({
    read: () => {
      asked += 1;
      return new Promise<string>((ok, no) => pending.push({ ok, no: () => no(new Error('x')) }));
    },
    land: (v) => drawn.push(v),
    fail: () => (failed += 1),
    quiet: 1000,
    now: () => t,
    later: (fn, ms) => {
      const one = { at: t + ms, fn, off: false };
      timers.push(one);
      return () => (one.off = true);
    },
  });
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const tick = async (ms: number) => {
    t += ms;
    for (const one of timers.filter((x) => !x.off && x.at <= t)) {
      one.off = true;
      one.fn();
    }
    await flush();
  };
  return { reads, pending, drawn, tick, flush, asked: () => asked, failed: () => failed };
}

test('A NEW ASK WHILE ONE IS OUT DROPS THAT ANSWER, and reads once more after it', async () => {
  const r = rig();
  r.reads.ask();
  r.reads.ask();
  r.reads.ask();
  assert.equal(r.asked(), 1);
  r.pending[0]!.ok('old');
  await r.flush();
  assert.deepEqual(r.drawn, []);
  assert.equal(r.asked(), 2);
  r.pending[1]!.ok('new');
  await r.flush();
  assert.deepEqual(r.drawn, ['new']);
});

test('THE RECORD MOVING READS AGAIN AT MOST ONCE A QUIET PERIOD, however often it moves', async () => {
  const r = rig();
  r.reads.ask();
  r.pending[0]!.ok('a');
  await r.flush();
  for (let i = 0; i < 5; i++) {
    r.reads.moved();
    await r.tick(100);
  }
  assert.equal(r.asked(), 1);
  await r.tick(600);
  assert.equal(r.asked(), 2);
  r.pending[1]!.ok('b');
  await r.flush();
  r.reads.moved();
  await r.tick(1000);
  assert.equal(r.asked(), 3);
  /* MOVES WHILE A READ IS OUT ARE ONE MORE READ AFTER IT, still a quiet period after the last began. */
  r.reads.moved();
  r.reads.moved();
  r.pending[2]!.ok('c');
  await r.flush();
  assert.equal(r.asked(), 3);
  await r.tick(1000);
  assert.equal(r.asked(), 4);
  assert.deepEqual(r.drawn, ['a', 'b', 'c']);
});

test('A FAILURE IS SAID FOR THE ASK IT ANSWERS, and an ask after it reads again', async () => {
  const r = rig();
  r.reads.ask();
  r.reads.ask();
  r.pending[0]!.no();
  await r.flush();
  assert.equal(r.failed(), 0);
  r.pending[1]!.no();
  await r.flush();
  assert.equal(r.failed(), 1);
  r.reads.ask();
  r.pending[2]!.ok('back');
  await r.flush();
  assert.deepEqual(r.drawn, ['back']);
});

test('STOPPED, NOTHING MORE IS READ OR DRAWN', async () => {
  const r = rig();
  r.reads.ask();
  r.reads.moved();
  r.reads.stop();
  r.pending[0]!.ok('late');
  await r.tick(5000);
  assert.deepEqual(r.drawn, []);
  assert.equal(r.asked(), 1);
});
