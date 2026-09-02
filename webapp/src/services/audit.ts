import { insert, nowIso } from '@/db';

/**
 * Activity log + notifications.
 *
 * Written inside the same transaction as the mutation that caused it, so the workspace
 * feed never describes a change that did not happen.
 */

export function logActivity(input: {
  actorId: number | null;
  entity: 'project' | 'assignment' | 'quote' | 'event' | 'availability' | 'profile' | 'contact';
  entityId: number;
  action: string;
  detail?: string | null;
}): void {
  insert(
    `INSERT INTO activity_log (actor_id, entity, entity_id, action, detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.actorId, input.entity, input.entityId, input.action, input.detail ?? null, nowIso()],
  );
}

export function notifyUser(input: {
  userId: number;
  kind: string;
  title: string;
  body?: string | null;
  link?: string | null;
}): void {
  insert(
    `INSERT INTO notifications (user_id, kind, title, body, link, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?)`,
    [input.userId, input.kind, input.title, input.body ?? null, input.link ?? null, nowIso()],
  );
}

/** Notify each recipient once, skipping the person who performed the action. */
export function notifyMany(
  userIds: Array<number | null | undefined>,
  input: { kind: string; title: string; body?: string | null; link?: string | null },
  actorId: number | null,
): void {
  const unique = new Set(userIds.filter((id): id is number => typeof id === 'number' && id !== actorId));
  for (const userId of unique) notifyUser({ userId, ...input });
}
