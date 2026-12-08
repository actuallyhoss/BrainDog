import { test } from 'node:test';
import assert from 'node:assert/strict';

import { plainLine } from './plain-line.ts';

test('a bold line is its words, with no asterisks', () => {
  assert.equal(plainLine('**On looks, the second one wins clearly.**'), 'On looks, the second one wins clearly.');
  assert.equal(plainLine('Done. __Both__ pass.'), 'Done. Both pass.');
});

test('italics, struck words and code ticks go, and the words stay', () => {
  assert.equal(plainLine('It is *mostly* done, _not_ shipped, ~~twice~~ once.'), 'It is mostly done, not shipped, twice once.');
  assert.equal(plainLine('Ran `pnpm build` and `tsc`'), 'Ran pnpm build and tsc');
  assert.equal(plainLine('Use ``a `tick` inside``'), 'Use a `tick` inside');
});

test('inside code nothing is read as a mark', () => {
  assert.equal(plainLine('Set `**not bold**` here'), 'Set **not bold** here');
});

test('a link is its words, a picture its alt, an address in brackets the address', () => {
  assert.equal(plainLine('See [the plan](https://example.com/plan) and ![a chart](c.png)'), 'See the plan and a chart');
  assert.equal(plainLine('Live at <https://example.com>'), 'Live at example.com');
  assert.equal(plainLine('I made your tracker: https://www.example.com/d/1a2b3c?x=1.'), 'I made your tracker: example.com.', 'a raw link is its host');
  assert.equal(plainLine('Run `curl https://example.com/api`'), 'Run curl https://example.com/api', 'code keeps its address');
  assert.equal(plainLine('Read [the notes][1]'), 'Read the notes');
});

test('headings, quotes, list markers and fences go, and the lines run on', () => {
  assert.equal(plainLine('## Summary\n\n- First thing\n- Second thing\n1. Third'), 'Summary First thing Second thing Third');
  assert.equal(plainLine('> quoted words'), 'quoted words');
  assert.equal(plainLine('- [x] Built it'), 'Built it');
  assert.equal(plainLine('```ts\nconst a = 1;\n```'), 'const a = 1;');
});

test('what only looks like a mark stays', () => {
  assert.equal(plainLine('snake_case_name and 2 * 3 * 4'), 'snake_case_name and 2 * 3 * 4');
  assert.equal(plainLine('a \\*literal\\* star'), 'a *literal* star');
  assert.equal(plainLine('plain words'), 'plain words');
  assert.equal(plainLine(''), '');
});
