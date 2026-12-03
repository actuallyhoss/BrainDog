/**
 * What a Claude Code conversation's words are cut to before they are kept anywhere (agents rewrite, conversations).
 *
 * ONE CUT, ON BOTH SIDES OF THE WIRE. The hook that writes a session's lines on his machine cuts each text with this
 * before the line is spooled (`apps/cli/src/convo.ts`), so nothing it names leaves the machine; the record cuts every
 * text again with this and with `looksLikeCredential` before it keeps a line (`conversation.ts`), so a hook older or
 * wronger than this one cannot put a key in the record either.
 *
 * WHAT GOES: a key in an issuer's shape (the shapes `coerce.ts` refuses), a long random run, a value named a password,
 * a secret or a token, a Bearer or Basic header, a password inside a link, an email address and a phone number. Each
 * is said in brackets (`[hidden]`, `[email]`, `[phone]`), so a line still reads.
 *
 * IMPORTS NOTHING, so the hook's own entry (`inbox-file.ts`, bundled on its own) can carry it without carrying the
 * kernel, and its subpath export (`@braindog/kernel/conversation-clean`) is all the command line imports of it.
 */

export const HIDDEN = '[hidden]';
export const EMAIL = '[email]';
export const PHONE = '[phone]';

/** The shapes a key is issued in, as `coerce.ts` `KEY_SHAPES` reads them, global so each is replaced where it stands. */
const SHAPES: readonly RegExp[] = [
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----|$)/gu,
  /\b[rsp]k_(?:live|test)_[A-Za-z0-9]{16,}/gu,
  /\bgh[opsur]_[A-Za-z0-9]{30,}/gu,
  /\bgithub_pat_[A-Za-z0-9_]{30,}/gu,
  /\bglpat-[A-Za-z0-9_-]{20,}/gu,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/gu,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/gu,
  /\bAIza[0-9A-Za-z_-]{35}/gu,
  /\bsk-(?:ant|proj)-[A-Za-z0-9_-]{20,}/gu,
  /\bsk-[A-Za-z0-9]{32,}/gu,
  /\bnpm_[A-Za-z0-9]{36}/gu,
  /\b(?:phx|vcp)_[A-Za-z0-9]{20,}/gu,
  /\bhb_[A-Za-z0-9_-]{16,}/gu,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/gu,
  /hooks\.slack\.com\/services\/[A-Za-z0-9/]{20,}/gu,
  /discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]{20,}/gu,
  /\bbot\d{5,}:[A-Za-z0-9_-]{30,}/gu,
  /\bdo[opr]_v1_[0-9a-f]{64}/gu,
  /\bkey-[0-9a-f]{32}\b/gu,
];

/** A password inside a link, `https://user:pass@host`: the scheme kept, the pair said hidden. */
const USERINFO = /\b([a-z][a-z0-9+.-]{0,31}:\/\/)[^\s/:@]+:[^\s/@]+@/giu;

/**
 * A header's credentials: `Bearer <token>`, `Basic <base64>`, `Token <token>`, the word kept. Only a value that looks
 * made (`made`) or a Bearer's of twenty or more, so "Basic settings" and "a Bearer token" stay.
 */
const HEADER = /\b(Bearer|bearer|Basic|Token)(\s+)([A-Za-z0-9._~+/=-]{8,4096})/gu;

/** A value a name says is secret, always cut: `password=x`, `"secret": "x"`, `PGPASSWORD=x`, `--password x`. */
const SECRET_NAMED =
  /\b([A-Za-z0-9_]*(?:passw(?:or)?d|passphrase|secret|private[_-]?key|pwd))(["']?\s*[:=]\s*|\s+(?=["']))("[^"\n]*"|'[^'\n]*'|[^\s"',;&)}]+)/giu;
const SECRET_FLAG = /(--?(?:password|passwd|pass|passphrase|secret|token|api-key|apikey|auth-token|access-token)(?:=|\s+))("[^"\n]*"|'[^'\n]*'|[^\s"']+)/giu;

/**
 * A value a weaker name points at (`token=`, `api_key:`, `AUTH=`), cut when it looks made rather than written: eight
 * or more characters holding a digit or both cases. `token: expired` and `key = name` stay.
 */
const KEY_NAMED = /\b([A-Za-z0-9_]*(?:token|api[_-]?key|apikey|access[_-]?key|auth|credentials?|key))(["']?\s*[:=]\s*)("[^"\n]*"|'[^'\n]*'|[^\s"',;&)}]+)/giu;

/** An email address. `git@host:` is a repository's address and stays. */
const ADDRESS = /(?<![A-Za-z0-9._%+-])([A-Za-z0-9._%+-]+)@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})(?![A-Za-z0-9-])/gu;

/**
 * A phone number: a `+` and nine to fifteen digits, or nine to fifteen digits broken by spaces, dashes, dots or
 * brackets, or a bare run of ten or eleven digits starting with 0. Not a date (`2026-12-02`), a time, a version or an
 * address in a network; a bare run that does not start with 0 (an epoch, an id) stays.
 */
const PHONE_RUN = /(?<![\w.:/-])(\+\s?)?(\(?\d[\d\s().-]{6,22}\d)(?![\w:/]|\.\d)/gu;

const classOf = (c: string): number => (c >= 'a' && c <= 'z' ? 0 : c >= 'A' && c <= 'Z' ? 1 : c >= '0' && c <= '9' ? 2 : 3);

/** Whether a run reads as random rather than as words: `coerce.ts` `random`, from twenty characters. */
export function randomRun(run: string): boolean {
  if (run.length < 20) return false;
  if (!/[a-z]/u.test(run) || !/[A-Z]/u.test(run) || !/[0-9]/u.test(run)) return false;
  if (run.replace(/[A-Za-z0-9]/gu, '').length > run.length / 10) return false;
  let turns = 0;
  for (let i = 1; i < run.length; i++) if (classOf(run[i]!) !== classOf(run[i - 1]!)) turns++;
  if (turns < 0.4 * (run.length - 1)) return false;
  let words = 0;
  for (const [w] of run.matchAll(/[a-z]{3,}/gu)) words += w.length;
  if (words >= 0.45 * run.length) return false;
  const counts = new Map<string, number>();
  for (const c of run) counts.set(c, (counts.get(c) ?? 0) + 1);
  let bits = 0;
  for (const n of counts.values()) bits -= (n / run.length) * Math.log2(n / run.length);
  return bits >= 3.5;
}

const made = (value: string): boolean => {
  const v = value.replace(/^["']|["']$/gu, '');
  if (v.length < 8 || /^\$\{?[A-Z_][A-Z0-9_]*\}?$/u.test(v) || /^<[^>]*>$/u.test(v)) return false;
  return /\d/u.test(v) || (/[a-z]/u.test(v) && /[A-Z]/u.test(v));
};

const phoneLike = (sign: string | undefined, body: string): boolean => {
  const digits = body.replace(/\D/gu, '');
  if (digits.length < 9 || digits.length > 15) return false;
  if (/^\d{4}-\d{2}-\d{2}/u.test(body) || /^\d{2}[-.]\d{2}[-.]\d{4}/u.test(body)) return false;
  if (/^\d+(?:\.\d+){2,}$/u.test(body)) return false;
  const broken = /[\s().-]/u.test(body);
  if (sign !== undefined) return true;
  if (!broken) return /^0\d{9,10}$/u.test(body);
  /* Broken by spaces alone, it may be a count of things: a phone's groups are two to four digits. */
  return body.split(/[\s().-]+/u).filter((g) => g !== '').every((g) => g.length >= 2 && g.length <= 5);
};

/**
 * The text with every key, secret value, address and phone number in it cut, and nothing else changed. Never throws;
 * a text that is not a string is said as empty.
 */
export function cutText(text: unknown): string {
  if (typeof text !== 'string' || text === '') return '';
  let t = text.replace(/[\u200B-\u200D\u2060\uFEFF]/gu, '');
  for (const shape of SHAPES) t = t.replace(shape, HIDDEN);
  t = t.replace(USERINFO, `$1${HIDDEN}@`);
  t = t.replace(HEADER, (whole, word: string, gap: string, value: string) =>
    made(value) || (/^bearer$/iu.test(word) && value.length >= 20) ? `${word}${gap}${HIDDEN}` : whole,
  );
  t = t.replace(SECRET_FLAG, `$1${HIDDEN}`);
  t = t.replace(SECRET_NAMED, (whole, name: string, eq: string, value: string) => (value === HIDDEN ? whole : `${name}${eq}${HIDDEN}`));
  t = t.replace(KEY_NAMED, (whole, name: string, eq: string, value: string) => (made(value) && value !== HIDDEN ? `${name}${eq}${HIDDEN}` : whole));
  t = t.replace(ADDRESS, (whole, local: string, _domain: string, at: number, all: string) => (local === 'git' && all[at + whole.length] === ':' ? whole : EMAIL));
  t = t.replace(PHONE_RUN, (whole, sign: string | undefined, body: string) => (phoneLike(sign, body) ? PHONE : whole));
  t = t.replace(/[A-Za-z0-9+/=_-]{20,4096}/gu, (run) => (randomRun(run) ? HIDDEN : run));
  return t;
}

/**
 * A text cut (`cutText`), its runs of blank lines made one, and held to `most` characters, ending on a word with `…`
 * when it was longer. `cut` says whether it was shortened.
 */
export function clipText(text: unknown, most: number): { text: string; cut: boolean } {
  const plain = cutText(text)
    .replace(/\r\n?/gu, '\n')
    .replace(/[ \t]+\n/gu, '\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
  const chars = [...plain];
  if (chars.length <= most) return { text: plain, cut: false };
  const head = chars.slice(0, Math.max(1, most - 1)).join('');
  const space = head.search(/\s\S*$/u);
  return { text: `${(space > most * 0.6 ? head.slice(0, space) : head).trimEnd()}…`, cut: true };
}

/**
 * NOT HIS WORDS: what a client puts in the prompt place itself. A background task's notice and a system note arrive as a
 * turn of their own, wrapped in the client's tags, and are not something he asked. `hisWords` takes those blocks out of
 * an ask and answers what is left, trimmed: empty where the turn was the client's alone, which is then no ask at all.
 */
const CLIENT_BLOCK = /<(task-notification|system-reminder|local-command-stdout|local-command-stderr)>[\s\S]*?<\/\1>/gu;

export function hisWords(prompt: string): string {
  return prompt.replace(CLIENT_BLOCK, '').trim();
}
