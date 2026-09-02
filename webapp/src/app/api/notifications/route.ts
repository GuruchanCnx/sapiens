import { json, booleanParam, route } from '@/lib/api';
import { requireUser } from '@/lib/authz';
import { markAllNotificationsRead, markNotificationRead, notificationsFor, unreadCount } from '@/services/workspace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/notifications — the caller's own feed. */
export const GET = route(async (request) => {
  const actor = await requireUser();
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const items = notificationsFor(actor, !booleanParam(query, 'unreadOnly'));
  return json({ ok: true, unread: unreadCount(actor), count: items.length, items });
});

/**
 * POST /api/notifications — acknowledge one (`{id}`) or all (`{all: true}`).
 *
 * Marking is idempotent per row and ownership-checked in the UPDATE itself.
 */
export const POST = route(async (request) => {
  const actor = await requireUser();
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; all?: unknown };

  if (body.all === true) {
    return json({ ok: true, marked: markAllNotificationsRead(actor) });
  }
  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) {
    return json({ ok: false, error: 'Provide a notification id, or {"all": true}.', fields: { id: 'id must be a positive integer.' } }, { status: 400 });
  }
  markNotificationRead(actor, id);
  return json({ ok: true, id, unread: unreadCount(actor) });
});
