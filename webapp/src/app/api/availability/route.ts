import { json, numberParam, parseJson, parseWith, route, stringParam } from '@/lib/api';
import { requireStaff, requireUser } from '@/lib/authz';
import { availabilityBulkSchema, availabilitySchema } from '@/lib/validation';
import { availabilityFor, capacityBoard, saveAvailability, saveAvailabilityRange } from '@/services/schedule';
import { todayIsoDay } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/availability — one person's declared days, or the whole board.
 *
 * `?userId=` is answered by the service's own scoping rule: an administrator gets anyone,
 * everyone else gets only their own row set. `?board=1` returns the capacity grid instead.
 */
export const GET = route(async (request) => {
  const actor = await requireStaff();
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const from = stringParam(query, 'from') ?? todayIsoDay();
  const days = Math.min(numberParam(query, 'days') ?? 5, 21);
  const userId = numberParam(query, 'userId');

  if (userId) {
    return json({ ok: true, scope: 'person', userId, from, days, items: availabilityFor(actor, userId, from, days) });
  }
  const board = capacityBoard(days, from);
  return json({ ok: true, scope: 'board', from, requestedDays: days, days: board.days, cells: board.cells });
});

/** PUT /api/availability — declare a single day, or a working-day range with `mode: "range"`. */
export const PUT = route(async (request) => {
  const actor = await requireUser();
  const body = await parseJson(request);
  const userId = body.userId === undefined || body.userId === null ? undefined : Number(body.userId);

  if (body.mode === 'range') {
    const input = await parseWith(availabilityBulkSchema, body);
    const written = saveAvailabilityRange(actor, { ...input, userId });
    return json({ ok: true, daysWritten: written });
  }

  const input = await parseWith(availabilitySchema, body);
  const row = saveAvailability(actor, { ...input, userId });
  return json({ ok: true, availability: row });
});
