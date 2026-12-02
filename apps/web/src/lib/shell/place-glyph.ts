/**
 * A place's glyph, the one the sidebar, the rail, the tab bar and the More page draw it with: the glyph named as the place
 * is where the set holds one (Today, Work, Projects, People, Money), else the one its lead page declares, else the
 * nearest the set holds for the frame's own places (Agents, Pages) until the set names them.
 */
import { isGlyph, type IconName } from '../ui/icons.ts';

const NEAREST: Readonly<Record<string, string>> = { agents: 'session', pages: 'files' };

export function placeGlyph(place: { key: string; icon: string }): IconName {
  const name = place.key === 'work' ? 'work' : place.key.replace(/^section:/u, '').trim().toLowerCase();
  for (const g of [name, place.icon, NEAREST[name] ?? 'doc']) if (isGlyph(g)) return g;
  return 'doc' as IconName;
}
