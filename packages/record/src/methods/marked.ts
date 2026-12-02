/**
 * A new project's own icon, chosen at create beside its hue (`huedOf` in `index.ts`): his word of 2 December, projects
 * drawn by fitting icons rather than uploaded logos.
 *
 * WHICH ROWS: the projects, the rows of the one list that declares `scopes:` (`projectList` in the kernel), where its
 * `identity.mark` is a text field. Any other list keeps the mark it is sent, or none.
 *
 * ONLY A ROW THAT IS SILENT. A mark sent stands, and so does `null`: whoever sent it said this project wears its letter.
 * An empty one is silence. So an import that carries its marks keeps them, and an agent that chose one keeps its choice.
 *
 * NO MODEL. The icon is `suggestIcons` over the project's name, with the other words its list is searched by beside it
 * at half weight (the fields its declaration marks `search: true`, as what it is in a line): the same words give the
 * same icon every time. Never a brand's logo, a filled icon or a control.
 * Where no word fits, nothing is written and the project wears the first letter of its name, as before.
 *
 * AND THE RECORD KNOWS EVERY NAME. A record holds the library's names (the kernel's `LIBRARY_GLYPHS`), so the page lint
 * reads `{{icon:tb-paw}}` as the glyph it is rather than a word nothing draws: the renderer is told them all once, here,
 * as this file loads with the record.
 */

import { LIBRARY_GLYPHS, isMarkGlyph } from '@braindog/kernel';
import { learnWholeLibrary } from 'braindog-render/glyphs/library';
import { suggestIcons } from 'braindog-render/glyphs/suggest';

learnWholeLibrary(LIBRARY_GLYPHS);

/** The parts of a list's declaration this reads. */
export type MarkedDecl = {
  id: string;
  title?: string | undefined;
  scopes?: unknown;
  identity?: { mark?: unknown } | undefined;
  fields: readonly { id: string; type: string; search?: boolean | undefined; retired?: boolean | undefined }[];
};

/** The fields a project's words are read from besides its name: those its list is searched by, in the order declared. */
const wordFields = (decl: MarkedDecl, title: string): string[] =>
  decl.fields.filter((f) => f.search === true && f.retired !== true && f.id !== title).map((f) => f.id);

/** The icon a project of this name and these words is given at create, or `null` where no word fits one. */
export function iconFor(name: string, about = ''): string | null {
  const [icon] = suggestIcons(name, 1, { about, brands: false });
  return icon !== undefined && isMarkGlyph(icon) ? icon : null;
}

/** `fields` with the project's own icon in its mark field where it was silent; anything else exactly as sent. */
export function markedOf<P>(decl: MarkedDecl | undefined, fields: P): P {
  if (decl === undefined || typeof decl.scopes !== 'object' || decl.scopes === null) return fields;
  const mark = decl.identity?.mark;
  if (typeof mark !== 'string' || fields === null || typeof fields !== 'object' || Array.isArray(fields)) return fields;
  if (decl.fields.find((f) => f.id === mark)?.type !== 'text') return fields;
  const row = fields as Record<string, unknown>;
  const sent = row[mark];
  if (sent === null || (typeof sent === 'string' && sent.trim() !== '') || (sent !== undefined && typeof sent !== 'string')) return fields;
  const said = (v: unknown): string => (typeof v === 'string' ? v : '');
  const title = decl.title ?? 'name';
  const icon = iconFor(said(row[title]), wordFields(decl, title).map((k) => said(row[k])).join(' '));
  return icon === null ? fields : ({ ...row, [mark]: icon } as P);
}
