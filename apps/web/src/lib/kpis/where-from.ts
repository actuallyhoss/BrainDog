/**
 * WHERE A NUMBER CAME FROM, read off its measure: the site its readings are fed from, else the script that feeds them,
 * else how its values arrive. Never a name this file knows. Today's tiles and a project's Numbers both say it.
 */

const SOURCE_SAID: Readonly<Record<string, string>> = { numbers: 'Numbers', figure: 'worked out', feed: 'a feed', agent: 'an agent', typed: 'typed in' };

export function whereFrom(k: { measures?: string | null | undefined; source?: string | null | undefined }): { site: string | null; feed: string | null; said: string } {
  const m = k.measures ?? '';
  const site = /\bfrom ((?:[a-z0-9-]+\.)+[a-z]{2,})\b/iu.exec(m)?.[1] ?? null;
  const feed = /\bscript ([a-z0-9][a-z0-9._-]*[a-z0-9])\b/iu.exec(m)?.[1] ?? null;
  const said = site ?? feed ?? SOURCE_SAID[k.source ?? 'numbers'] ?? 'Numbers';
  return { site, feed, said };
}
