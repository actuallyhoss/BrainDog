/**
 * The patches that change what a row is drawn by: its picture, or its mark. Pure, beside `picture-write.ts`, which sends
 * them, so what they write is read without a record.
 */

import type { FileValue } from '../record/field-draft.ts';
import { markFieldOf } from '../page/mark-pick.ts';
import { pictureFieldOf, projectList, type PictureTarget } from './picture.ts';

/**
 * The patch that sets a row's picture to `file`, or takes it off for `null`; `null` where its list keeps no picture. A
 * PROJECT IS DRAWN BY ITS ICON FIRST, so a picture chosen for one takes its icon off with it, or it would never be seen.
 */
export function picturePatch(register: string, file: FileValue | null): Record<string, unknown> | null {
  const field = pictureFieldOf(register);
  if (field === null) return null;
  const mark = file !== null && projectList(register) ? markFieldOf(register) : null;
  return { [field]: file, ...(mark === null ? {} : { [mark]: null }) };
}

/**
 * The patch that changes what a row is drawn by to a glyph: the mark set to `glyph` (or taken off for `null`), and a
 * picture it holds taken off with it, since a picture is drawn over any glyph. `null` where its list keeps no mark.
 */
export function glyphPatch(target: PictureTarget, glyph: string | null): Record<string, unknown> | null {
  const mark = markFieldOf(target.register);
  if (mark === null) return null;
  const picture = pictureFieldOf(target.register);
  /* A PROJECT'S LOGO GOES WITH ITS NEW ICON even where it was not drawn (an icon was), so taking the icon off later
     never brings back a logo nobody saw. */
  const off = picture !== null && (target.picture !== null || (glyph !== null && projectList(target.register)));
  return { [mark]: glyph, ...(off ? { [picture]: null } : {}) };
}
