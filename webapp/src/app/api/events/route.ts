import { json, numberParam, parseJson, parseWith, booleanParam, route, stringParam } from '@/lib/api';
import { requireUser } from '@/lib/authz';
import { eventCreateSchema } from '@/lib/validation';
import { createEvent, eventRoster, listEvents } from '@/services/schedule';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/events — schedule for the caller's role, oldest-first from today. */
export const GET = route(async (request) => {
  const actor = await requireUser();
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const items = listEvents(actor, {
    from: stringParam(query, 'from'),
    to: stringParam(query, 'to'),
    includePast: booleanParam(query, 'past'),
    projectId: numberParam(query, 'projectId'),
    limit: numberParam(query, 'limit'),
  });

  return json({
    ok: true,
    scope: actor.role,
    count: items.length,
    items: items.map((event) => ({
      id: event.id,
      title: event.title,
      project: event.project_code,
      venue: event.venue,
      mode: event.mode,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      languages: event.languages,
      equipment: event.equipment,
      status: event.status,
      roster: eventRoster(event.id),
    })),
  });
});

/** POST /api/events — schedule against a project (admins) or a project the caller works on. */
export const POST = route(async (request) => {
  const actor = await requireUser();
  const input = await parseWith(eventCreateSchema, await parseJson(request));
  const event = createEvent(actor, input);
  return json({ ok: true, event }, { status: 201 });
});
