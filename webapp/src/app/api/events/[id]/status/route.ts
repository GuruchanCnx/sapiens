import { z } from 'zod';
import { json, numberParam, parseJson, parseWith, route } from '@/lib/api';
import { requireAdmin } from '@/lib/authz';
import { setEventStatus } from '@/services/schedule';
import { EVENT_STATUSES } from '@/lib/domain';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const eventStatusSchema = z.object({ status: z.enum(EVENT_STATUSES) });

/** PATCH /api/events/:id/status — confirm, complete or cancel; the roster is notified. */
export const PATCH = route(async (request, { params }) => {
  const actor = await requireAdmin();
  const id = numberParam(params, 'id')!;
  const body = await parseWith(eventStatusSchema, await parseJson(request));
  const event = setEventStatus(actor, id, body.status);
  return json({ ok: true, event });
});
