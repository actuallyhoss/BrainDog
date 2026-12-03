/**
 * What each holding cost, what it is worth now and what it has gained, worked out from its buys, its own price and,
 * for gold, the gold rate a person or a feed says.
 *
 * WHAT IT COST. A holding with buys counts their grams or shares into `qty` and what they cost, fees in, into `cost`,
 * and `unit_cost` is that cost spread over the count. Each buy's own `paid` is its count times its price, plus its fees.
 * A holding with no buys is costed as before, its count times what one cost, so a holding written before buys existed
 * keeps every number it had. Buys in two currencies are never added: the holding keeps its own count and cost.
 *
 * WHAT IT IS WORTH, in this order: the holding's own price ("Worth each now"), when somebody gave one; for gold, the
 * newest gold rate for its karat, or else the newest rate of any karat turned to this one by their purities (the 24k
 * rate times the karat over 24, a 21k rate times 18 over 21 for 18k gold), so gold is valued from the first rate anybody
 * sets, feed or no feed; and else what it cost. `valued_by` says which of the three it was, so a page can say a value
 * is only what was paid. GOLD WITH A COUNT AND A RATE IS VALUED EVEN WITH NO COST: a bracelet nobody knows the price of
 * is still worth its grams, it only has no gain.
 *
 * A HOLDING WITH NO BUYS AND NO PRICE EACH keeps the cost somebody wrote on it, and is costed by that.
 *
 * WHAT IT GAINED is its worth less its cost, and the gain over the cost as a percent, said only when something other
 * than the cost priced it and both are in one currency. A holding that stands at what it cost has no gain, not a gain
 * of nought.
 *
 * EACH BUY IS WORTH SOMETHING TOO, SINCE 3.8.0 (24 Nov, the owner: "see each ingot i have, when i bought it and for how
 * much"). A buy's `value` is its count at its holding's own price, when somebody gave one, and else, for gold, at the
 * gold rate for the buy's karat, or its holding's when the buy says none, read exactly as the holding's is; and its
 * `gain` is that less what it paid, in one currency. A buy of a holding valued at what it cost has no worth and no
 * gain, as its holding has none. Every buy of a holding is written when its holding is worked out, so a new gold rate
 * moves each buy's worth with its holding's. Buys are written only while a run has queued fewer than 150 writes, so a
 * record with many buys never runs past what one run may write; the rest are written by the next run, which finds them
 * still out of date.
 *
 * THE GOLD RATE. One row a karat is current: the newest by its day, and by when it was written on a tie. A rate written
 * with no day is dated today. A new rate is current, the one before it not, and every gold holding is worked out again
 * against it.
 *
 * IN USE (`live`), SINCE 3.8.4, is a current rate that prices something: the current 24k rate, which the night's net
 * worth in grams of gold is read by, and the current rate of each other karat some gold is valued by, a holding or a
 * buy, its own karat's or the one it is turned from. A 21k rate kept after the last 21k gold became 24k is current for
 * 21k and in use for nothing, so the page no longer says the gold rate is a week old while the rate the gold is valued
 * by is today's. Marked after the holdings are worked out, from what they were valued by.
 *
 * STARTED BY A RULE with the row that moved: a holding is worked out; a buy is priced and its holding worked out (a buy
 * deleted, or moved to another holding, works out every holding, since which holding it left is not said); a gold rate is marked and
 * every gold holding worked out. STARTED BY THE CLOCK once a day, with no row, it marks the rates and works out every
 * holding nothing has worked out yet, which is how a record that held holdings before this version gains its gains with
 * nobody writing a row again, then the gold holdings and the first page of the rest. The unvalued and the gold are read past
 * the first fifty, by number; only that last page is one page of fifty.
 *
 * A PRICE WRITTEN WITH NO DAY IS STAMPED WITH TODAY in `priced_on`, and a price said again is dated again when the rule
 * says the price moved and the day did not (`changed`, the fields the write moved, comma separated). A day somebody
 * wrote is never written over, and a price taken away takes its day with it. Nothing is written to a row that already
 * says what this would write.
 */

/** A karat's share of pure gold. */
const PURITY = { '24k': 24, '22k': 22, '21k': 21, '18k': 18 };

const amount = (m) => m !== null && typeof m === 'object' && typeof m.amount === 'number' && typeof m.currency === 'string';
const same = (a, b) => (amount(a) && amount(b) ? a.amount === b.amount && a.currency === b.currency : !amount(a) && !amount(b));
const number = (n) => typeof n === 'number' && Number.isFinite(n);
/** Counts are kept to six places, so a sum of grams reads 46.5 and not 46.50000000000001. */
const tidy = (n) => Math.round(n * 1e6) / 1e6;

/** What one buy paid: its count times its price, plus its fees in the same currency. `null` when it cannot be said. */
function paidOf(buy) {
  const { qty, price, fees } = buy.fields;
  if (!number(qty) || !amount(price)) return null;
  if (amount(fees) && fees.currency !== price.currency) return null;
  return { amount: Math.round(qty * price.amount) + (amount(fees) ? fees.amount : 0), currency: price.currency };
}

/** The current rate a karat: the newest row by its day, then by when it was written. */
function currentOf(rates) {
  const best = {};
  for (const r of rates) {
    const k = r.fields.karat;
    if (typeof k !== 'string' || !amount(r.fields.per_gram)) continue;
    const day = typeof r.fields.on === 'string' ? r.fields.on : '';
    const was = best[k];
    if (!was || day > was.day || (day === was.day && r.seq > was.seq)) best[k] = { day, seq: r.seq, id: r.id, per_gram: r.fields.per_gram };
  }
  return best;
}

/**
 * The rate a karat is valued by, as `[karat, rate]`, or `null`: its own current rate, else the 24k rate, else the newest
 * of any other karat, each turned to this karat by their purities in `rateFor`.
 */
function sourceOf(current, karat) {
  if (typeof karat !== 'string' || PURITY[karat] === undefined) return null;
  if (current[karat]) return [karat, current[karat]];
  if (current['24k']) return ['24k', current['24k']];
  const others = Object.entries(current).filter(([k]) => PURITY[k] !== undefined);
  return others.sort(([, a], [, b]) => (b.day > a.day ? 1 : b.day < a.day ? -1 : b.seq - a.seq))[0] ?? null;
}

/** What a gram of this karat is worth by the rates, or `null`. Not rounded, so the holding's worth is rounded once. */
function rateFor(current, karat) {
  const from = sourceOf(current, karat);
  if (!from) return null;
  const [k, rate] = from;
  if (k === karat) return rate.per_gram;
  return { amount: (rate.per_gram.amount * PURITY[karat]) / PURITY[k], currency: rate.per_gram.currency };
}

/** A rate with a price and no day, which is dated today. */
const undated = (r) => amount(r.fields.per_gram) && !(typeof r.fields.on === 'string' && r.fields.on !== '');

/** The current rate a karat, with a rate nobody dated read as today's, so it can be the current one. */
function ratesNow(rates, today) {
  return currentOf(rates.map((r) => (undated(r) ? { ...r, fields: { ...r.fields, on: today } } : r)));
}

/** Notes that some gold of this karat, and more than none of it, is valued by the rates. */
function use(room, current, karat) {
  const from = sourceOf(current, karat);
  if (from) room.used.add(from[1].id);
}

/**
 * Dates a rate nobody dated, and marks in use the current 24k rate and the current rate each gold the run worked out
 * was valued by (`room.used`), and every other rate not. When the gold was more than a run could read (`room.short`), a
 * current rate already in use stays in use, as gold the run did not reach may be valued by it.
 */
function markRates(ctx, rates, current, today, room) {
  const was = new Set(rates.filter((r) => r.fields.live === true).map((r) => r.id));
  const ids = new Set(Object.entries(current).filter(([k, c]) => k === '24k' || room.used.has(c.id) || (room.short && was.has(c.id))).map(([, c]) => c.id));
  for (const r of rates) {
    const next = undated(r) ? { on: today } : {};
    const now = ids.has(r.id);
    if ((r.fields.live === true) !== now) next.live = now;
    if (Object.keys(next).length > 0) put(ctx, room, 'gold_rates#' + r.seq, next, r.version);
  }
}

/**
 * THE WRITES A RUN LEAVES ITS BUYS: a run may queue 200 and is refused whole past them, so buys are written only while
 * fewer than 150 writes are queued, and the holdings and the rates are always written.
 */
const BUYS_UNDER = 150;

/** One write, counted, so the buys know how much room is left. */
function put(ctx, room, spoken, patch, version) {
  room.wrote += 1;
  ctx.update(spoken, patch, version);
}

/**
 * What one buy is worth now and has gained, as `{ value, gain }`, each `null` when it cannot be said: its count at its
 * holding's own price, else for gold at the rate for its karat or its holding's, and the worth less what it paid.
 */
function buyWorth(buy, holding, current) {
  const qty = buy.fields.qty;
  const f = holding.fields;
  let each = null;
  if (amount(f.price)) each = f.price;
  else if (f.kind === 'gold') each = rateFor(current, typeof buy.fields.karat === 'string' ? buy.fields.karat : f.karat);
  if (!number(qty) || each === null) return { value: null, gain: null };
  const value = { amount: Math.round(qty * each.amount), currency: each.currency };
  const paid = paidOf(buy);
  const gain = paid !== null && paid.currency === value.currency ? { amount: value.amount - paid.amount, currency: value.currency } : null;
  return { value, gain };
}

/** Writes each buy's paid, worth and gain where they moved, while the run has room for buys. */
function priceBuys(ctx, buys, holding, current, room) {
  for (const b of buys) {
    if (room.wrote >= BUYS_UNDER) return;
    const paid = paidOf(b);
    const { value, gain } = buyWorth(b, holding, current);
    const next = {};
    if (paid !== null && !same(b.fields.paid, paid)) next.paid = paid;
    if (!same(b.fields.value, value)) next.value = value;
    if (!same(b.fields.gain, gain)) next.gain = gain;
    if (Object.keys(next).length === 0) continue;
    put(ctx, room, 'holding_buys#' + b.seq, next, b.version);
  }
}

/** Works out one holding against its buys and the rates, and writes what moved, its buys first. */
async function work(ctx, row, current, today, repriced, room) {
  if (!row) return;
  const f = row.fields;
  const buys = await every(ctx, 'holding_buys', { field: 'item', is: row.id });
  if (f.kind === 'gold' && !amount(f.price))
    for (const b of buys) if (number(b.fields.qty) && b.fields.qty > 0) use(room, current, typeof b.fields.karat === 'string' ? b.fields.karat : f.karat);
  priceBuys(ctx, buys, row, current, room);
  const next = {};

  let qty = f.qty;
  let cost = null;
  const paid = buys.map(paidOf);
  const currencies = new Set(paid.filter(Boolean).map((p) => p.currency));
  if (buys.length > 0 && paid.every(Boolean) && currencies.size === 1) {
    qty = tidy(buys.reduce((s, b) => s + b.fields.qty, 0));
    const [currency] = currencies;
    cost = { amount: paid.reduce((s, p) => s + p.amount, 0), currency };
    if (f.qty !== qty) next.qty = qty;
    const each = qty > 0 ? { amount: Math.round(cost.amount / qty), currency } : null;
    if (each && !same(f.unit_cost, each)) next.unit_cost = each;
    const first = buys.map((b) => b.fields.bought_on).filter((d) => typeof d === 'string').sort()[0];
    if (first && f.acquired_on !== first) next.acquired_on = first;
  } else if (number(qty) && amount(f.unit_cost)) {
    cost = { amount: Math.round(qty * f.unit_cost.amount), currency: f.unit_cost.currency };
  } else if (amount(f.cost)) {
    /* A COST WRITTEN ON THE HOLDING ITSELF, with no buys and nothing paid each: the gold bar bought for £3,100 and valued
       by the gold rate. Its gain is its worth less that, so Worth now less Paid in is Gain on the page. */
    cost = f.cost;
  }
  const gram = f.kind === 'gold' ? rateFor(current, f.karat) : null;
  if (!number(qty) || (cost === null && !amount(f.price) && !gram)) {
    if (Object.keys(next).length > 0) put(ctx, room, 'holdings#' + row.seq, next, row.version);
    return;
  }

  let value = cost;
  let by = 'cost';
  if (amount(f.price)) {
    value = { amount: Math.round(qty * f.price.amount), currency: f.price.currency };
    by = 'price';
  } else if (gram) {
    value = { amount: Math.round(qty * gram.amount), currency: gram.currency };
    by = 'gold_rate';
  }
  if (by === 'gold_rate' && qty > 0) use(room, current, f.karat);
  const gained = cost !== null && by !== 'cost' && value.currency === cost.currency;
  const gain = gained ? { amount: value.amount - cost.amount, currency: cost.currency } : null;
  const pct = gained && cost.amount > 0 ? Math.round(((value.amount - cost.amount) / cost.amount) * 1000) / 10 : null;

  if (cost !== null && !same(f.cost, cost)) next.cost = cost;
  if (!same(f.value, value)) next.value = value;
  if (f.valued_by !== by) next.valued_by = by;
  if (!same(f.gain, gain)) next.gain = gain;
  if ((number(f.gain_pct) ? f.gain_pct : null) !== pct) next.gain_pct = pct;
  if (amount(f.price) && (!f.priced_on || repriced) && f.priced_on !== today) next.priced_on = today;
  if (!amount(f.price) && f.priced_on) next.priced_on = null;
  if (Object.keys(next).length > 0) put(ctx, room, 'holdings#' + row.seq, next, row.version);
}

/**
 * Every row of a list that `where` lets through. A script's list is one page of fifty, in the list's own order and with
 * no cursor, so the rows are asked for by number instead: the top number is found by asking above the highest seen,
 * then (0, top] is cut in halves until each half comes back short. At most 60 reads; `short` says some were left.
 */
async function every(ctx, register, where) {
  const PAGE = 50;
  const READS = 60;
  let reads = 0;
  const ask = (above, upto) => {
    reads += 1;
    const parts = [...(where ? [where] : []), ...(above > 0 ? [{ field: 'seq', gt: above }] : []), ...(upto === null ? [] : [{ field: 'seq', lte: upto }])];
    return parts.length === 0 ? ctx.record.list(register) : ctx.record.list(register, parts.length === 1 ? parts[0] : { all: parts });
  };
  const first = await ask(0, null);
  if (first.length < PAGE) return first;
  const seen = new Map(first.map((r) => [r.id, r]));
  let top = Math.max(...first.map((r) => r.seq));
  for (;;) {
    if (reads >= READS) break;
    const above = await ask(top, null);
    for (const r of above) seen.set(r.id, r);
    if (above.length < PAGE) break;
    top = Math.max(...above.map((r) => r.seq));
  }
  const spans = [[0, top]];
  let short = false;
  while (spans.length > 0) {
    if (reads >= READS) {
      short = true;
      break;
    }
    const [a, b] = spans.pop();
    const page = await ask(a, b);
    for (const r of page) seen.set(r.id, r);
    if (page.length >= PAGE && b - a > 1) {
      const mid = Math.floor((a + b) / 2);
      spans.push([a, mid], [mid, b]);
    }
  }
  const rows = [...seen.values()];
  rows.short = short;
  return rows;
}

export default async function run(ctx) {
  const input = ctx.input !== null && typeof ctx.input === 'object' ? ctx.input : {};
  const today = typeof ctx.today === 'function' ? ctx.today() : ctx.now().slice(0, 10);
  const moved = typeof input.changed === 'string' ? input.changed.split(',') : [];
  const repriced = moved.includes('price') && !moved.includes('priced_on');
  const rates = await every(ctx, 'gold_rates');
  const id = typeof input.id === 'string' ? input.id : null;
  /* `used`: the ids of the rates the gold this run works out is valued by, which `markRates` marks in use; `short`: the
     gold was more than the run could read. */
  const room = { wrote: 0, used: new Set(), short: false };

  if (id !== null && input.register === 'holding_buys') {
    const buy = await ctx.record.get(id);
    const current = currentOf(rates);
    const holding = buy !== null && typeof buy.fields.item === 'string' ? await ctx.record.get(buy.fields.item) : null;
    /* A BUY OF NO HOLDING THAT STANDS is still paid what it cost. One with a holding is written with its holding's buys,
       once, so its paid, worth and gain go in one write. */
    const paid = buy === null ? null : paidOf(buy);
    if (buy !== null && holding === null && paid !== null && !same(buy.fields.paid, paid)) put(ctx, room, 'holding_buys#' + buy.seq, { paid }, buy.version);
    /* GONE, OR MOVED FROM ONE HOLDING TO ANOTHER: which holding it left is not said, so every holding is worked out. */
    if (buy === null || (input.op === 'update' && moved.includes('item'))) {
      for (const row of await every(ctx, 'holdings')) await work(ctx, row, current, today, false, room);
      return;
    }
    await work(ctx, holding, current, today, false, room);
    return;
  }
  if (id !== null && input.register === 'gold_rates') {
    const current = ratesNow(rates, today);
    const gold = await every(ctx, 'holdings', { field: 'kind', is: 'gold' });
    room.short = gold.short === true;
    for (const row of gold) await work(ctx, row, current, today, false, room);
    markRates(ctx, rates, current, today, room);
    return;
  }
  if (id !== null) {
    await work(ctx, await ctx.record.get(id), currentOf(rates), today, repriced, room);
    return;
  }
  /* THE CLOCK: every holding nothing has worked out yet, the gold, and the first page of the rest, which catches a
     holding whose buy a rule could not start a run for on a busy day; then the rates, by what the gold was valued by. */
  const current = ratesNow(rates, today);
  const done = new Set();
  const lists = [{ field: 'valued_by', empty: true }, { field: 'kind', is: 'gold' }, null];
  const rows = [];
  for (const where of lists) {
    const got = await (where === null ? ctx.record.list('holdings') : every(ctx, 'holdings', where));
    if (where?.field === 'kind' && got.short) room.short = true;
    rows.push(...got);
  }
  for (const row of rows) {
    if (done.has(row.id)) continue;
    done.add(row.id);
    await work(ctx, row, current, today, false, room);
  }
  markRates(ctx, rates, current, today, room);
}
