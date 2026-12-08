/**
 * A SESSION'S WORDS ON ONE LINE, AS PLAIN TEXT (3 Dec): the Agents page and Today's Agents now showed a session's line
 * as `**On looks, the X wins clearly.**`, asterisks and all. An answer is written in markdown, and a line cut from it
 * is drawn as text, so its marks are read and dropped here, once, wherever a session's words are cut to a line: what
 * it is doing now, its last message, its summary, an answer on one line.
 *
 * WHAT GOES: `code` ticks, **strong** and __strong__, *em* and _em_, ~~struck~~, a link or a picture as its words, an
 * address in <angle brackets> as the address, a heading's #s, a quote's >, a list's marker, a fence, a backslash before
 * a mark, and a web address past its host. WHAT STAYS: everything inside code as written, an underscore inside a word (`snake_case`), a lone * between
 * spaces (`2 * 3`). Every run of spaces and line breaks is one space. Pure, read by `plain-line.test.ts`.
 */

/** Inline marks of a run of text that holds no code. A mark written to be read as itself is set aside first, as a
    private character no mark is read in, and put back as itself last. */
function unmark(raw: string): string {
  const s = raw.replace(/\\([\\`*_{}[\]()#+\-.!~>|])/gu, (_, c: string) => `\uE000${String(c.codePointAt(0))}\uE001`);
  return (
    s
      /* A picture as its words, a link as its words, a reference link as its words. */
      .replace(/!\[([^\]]*)\]\([^)]*\)/gu, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/gu, '$1')
      /* An address in angle brackets as the address. */
      .replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/gu, '$1')
      /* Strong before em, so `**` is never read as two `*`. */
      .replace(/\*\*(?=\S)([^*]*?\S)\*\*/gu, '$1')
      .replace(/(^|[^\w])__(?=\S)(.*?\S)__(?=[^\w]|$)/gu, '$1$2')
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/gu, '$1$2')
      .replace(/(^|[^\w])_(?=[^\s_])([^_]*?[^\s_])_(?=[^\w]|$)/gu, '$1$2')
      .replace(/~~(?=\S)(.*?\S)~~/gu, '$1')
      .replace(/\uE000(\d+)\uE001/gu, (_, n: string) => String.fromCodePoint(Number(n)))
  );
}

/** One line of block marks: a heading's #s, a quote's >, a list's marker, a task box. */
const unblock = (line: string): string =>
  line
    .replace(/^\s*```.*$/u, '')
    .replace(/^\s{0,3}(?:>\s?)+/u, '')
    .replace(/^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/u, '$1')
    .replace(/^\s*(?:[-*+•]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/u, '');

/**
 * A WEB ADDRESS ON ONE LINE IS ITS HOST: "I made your tracker: https://example.com/d/1a2b…" read as a raw link, cut
 * mid-path. The host says where it is; the address itself is a press away on the session's own page.
 */
const hostOnly = (line: string): string =>
  line.replace(/\bhttps?:\/\/[^\s<>()[\]"']+/giu, (url) => {
    const tail = /[.,;:!?]+$/u.exec(url)?.[0] ?? '';
    const bare = url.slice(0, url.length - tail.length);
    const host = /^https?:\/\/(?:[^@/]*@)?([^/:?#]+)/iu.exec(bare)?.[1] ?? bare;
    return `${host.replace(/^www\./iu, '')}${tail}`;
  });

/** `text` as plain words on one line. */
export function plainLine(text: string): string {
  const lines = text.replace(/\r\n?/gu, '\n').split('\n').map(unblock).join(' ');
  /* CODE AS WRITTEN: the marks are read only between code spans. */
  let out = '';
  let at = 0;
  for (const m of lines.matchAll(/(`+)([\s\S]*?[^`])\1(?!`)/gu)) {
    out += hostOnly(unmark(lines.slice(at, m.index))) + m[2]!.trim();
    at = m.index + m[0].length;
  }
  out += hostOnly(unmark(lines.slice(at)));
  return out.replace(/\s+/gu, ' ').trim();
}
