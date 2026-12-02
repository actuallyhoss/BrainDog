/**
 * `/agents/S12`: one session's conversation (the rewrite of 2 Dec). The address names a run by its handle, and anything
 * else is the app's own "not found" before a read goes out.
 */
import { error, type LoadEvent } from '@sveltejs/kit';

export function load({ params }: Pick<LoadEvent<{ run: string }>, 'params'>): { run: string } {
  if (!/^S[1-9][0-9]{0,8}$/u.test(params.run)) error(404, 'Not found');
  return { run: params.run };
}
