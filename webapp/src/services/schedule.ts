import { all, get, insert, nowIso, run, transaction, update } from '@/db';
import { AuthError, type Actor, ValidationError } from '@/lib/authz';
import type { EventRow } from '@/lib/types';
import type { AvailabilityState } from '@/lib/domain';
import type { AvailabilityBulkInput, AvailabilityInput, EventCreateInput } from '@/lib/validation';
import { logActivity, notifyMany } from './audit';
import { addDaysIsoDay, todayIsoDay } from '@/lib/utils';

const EVENT_SELECT = `
  SELECT
    e.id, e.project_id, p.code AS project_code, e.title, e.venue, e.mode,
    e.starts_at, e.ends_at, e.languages, e.equipment, e.status, e.notes
  FROM events e
  LEFT JOIN projects p ON p.id = e.project_id
`;

export function listEvents(
  actor: Actor,
  filters: { from?: string; to?: string; includePast?: boolean; projectId?: number; limit?: number } = {},
): EventRow[] {
  const where: string[] = ['1 = 1'];
  const params: Array<string | number> = [];

  // Clients only ever see events attached to their own projects.
  if (actor.role === 'client') {
    where.push(`EXISTS (SELECT 1 FROM projects cp WHERE cp.id = e.project_id AND cp.client_user_id = ?)`);
    params.push(actor.id);
  }
  if (filters.projectId) {
    where.push('e.project_id = ?');
    params.push(filters.projectId);
  }
  if (filters.from) {
    where.push('substr(e.starts_at, 1, 10) >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    where.push('substr(e.starts_at, 1, 10) <= ?');
    params.push(filters.to);
  }
  if (!filters.includePast && !filters.from && !filters.projectId) {
    // Keep yesterday's events visible (they still need wrap-up) but drop older history.
    where.push(`e.starts_at >= ?`);
    params.push(new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString());
  }

  const limit = Math.min(Math.max(filters.limit ?? 60, 1), 200);
  params.push(limit);

  return all<EventRow>(
    `${EVENT_SELECT}
     WHERE ${where.join(' AND ')}
     ORDER BY e.starts_at ASC
     LIMIT ?`,
    params,
  );
}

export function getEvent(eventId: number): EventRow {
  const row = get<EventRow>(`${EVENT_SELECT} WHERE e.id = ?`, [eventId]);
  if (!row) throw new ValidationError('That event could not be found.');
  return row;
}

export function createEvent(actor: Actor, input: EventCreateInput): EventRow {
  // Administrators schedule anything; a linguist may attach an event to a project they work on.
  if (actor.role !== 'admin') {
    if (!input.projectId) throw new AuthError(403, 'Only administrators can create stand-alone events.');
    const linked = get<{ hit: number }>(
      `SELECT 1 AS hit FROM assignments WHERE project_id = ? AND user_id = ?`,
      [input.projectId, actor.id],
    );
    if (!linked) throw new AuthError(403, 'You can only schedule against a project you are assigned to.');
  }

  const eventId = transaction(() => {
    const id = insert(
      `INSERT INTO events (project_id, title, venue, mode, starts_at, ends_at, languages, equipment, status, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.projectId ?? null,
        input.title,
        input.venue,
        input.mode,
        input.startsAt,
        input.endsAt,
        input.languages,
        input.equipment ?? null,
        input.status,
        input.notes ?? null,
        actor.id,
        nowIso(),
      ],
    );
    logActivity({
      actorId: actor.id,
      entity: 'event',
      entityId: id,
      action: 'created',
      detail: `${input.title} — ${input.startsAt.slice(0, 16)} (${input.mode}).`,
    });
    return id;
  });

  if (input.projectId) {
    notifyMany(
      rosterUserIds(input.projectId),
      {
        kind: 'event',
        title: `Scheduled: ${input.title}`,
        body: `${input.venue} · ${new Date(input.startsAt).toLocaleString('en-GB')}`,
        link: '/app/schedule',
      },
      actor.id,
    );
  }

  return getEvent(eventId);
}

function rosterUserIds(projectId: number): number[] {
  return all<{ user_id: number }>(
    `SELECT DISTINCT user_id FROM assignments WHERE project_id = ? AND status != 'declined'`,
    [projectId],
  ).map((row) => row.user_id);
}

export function setEventStatus(
  actor: Actor,
  eventId: number,
  status: 'scheduled' | 'confirmed' | 'completed' | 'cancelled',
): EventRow {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can change an event status.');
  const current = getEvent(eventId);
  update('UPDATE events SET status = ? WHERE id = ?', [status, eventId]);
  logActivity({ actorId: actor.id, entity: 'event', entityId: eventId, action: status, detail: current.title });
  if (current.project_id) {
    notifyMany(rosterUserIds(current.project_id), { kind: 'event', title: `${current.title} is ${status}`, link: '/app/schedule' }, actor.id);
  }
  return getEvent(eventId);
}

export function eventRoster(eventId: number): Array<{ id: number; name: string; discipline: string; status: string }> {
  return all<{ id: number; name: string; discipline: string; status: string }>(
    `SELECT u.id, u.name, a.discipline, a.status
       FROM events e
       JOIN assignments a ON a.project_id = e.project_id
       JOIN users u ON u.id = a.user_id
      WHERE e.id = ? AND a.status != 'declined'
      ORDER BY u.name`,
    [eventId],
  );
}

export function availabilityFor(actor: Actor, userId: number, from: string, days: number): Array<{
  id: number;
  user_id: number;
  day: string;
  state: AvailabilityState;
  capacity_hours: number;
  note: string | null;
}> {
  if (actor.role !== 'admin' && actor.id !== userId) {
    throw new AuthError(403, 'You can only view your own availability.');
  }
  const to = addDaysIsoDay(days - 1, new Date(`${from}T00:00:00`));
  return all(
    `SELECT id, user_id, day, state, capacity_hours, note
       FROM availability
      WHERE user_id = ? AND day BETWEEN ? AND ?
      ORDER BY day`,
    [userId, from, to],
  );
}

export function saveAvailability(actor: Actor, input: AvailabilityInput & { userId?: number }) {
  const userId = resolveTargetUser(actor, input.userId);
  run(
    `INSERT INTO availability (user_id, day, state, capacity_hours, note)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, day)
     DO UPDATE SET state = excluded.state, capacity_hours = excluded.capacity_hours, note = excluded.note`,
    [userId, input.day, input.state, input.capacityHours, input.note ?? null],
  );
  logActivity({
    actorId: actor.id,
    entity: 'availability',
    entityId: userId,
    action: 'updated',
    detail: `${input.day}: ${input.state} (${input.capacityHours}h).`,
  });
  return getAvailabilityRow(userId, input.day);
}

function getAvailabilityRow(userId: number, day: string) {
  const row = get<{
    id: number;
    user_id: number;
    day: string;
    state: AvailabilityState;
    capacity_hours: number;
    note: string | null;
  }>(
    `SELECT id, user_id, day, state, capacity_hours, note FROM availability WHERE user_id = ? AND day = ?`,
    [userId, day],
  );
  if (!row) throw new ValidationError('Availability could not be reloaded.');
  return row;
}

export function saveAvailabilityRange(actor: Actor, input: AvailabilityBulkInput & { userId?: number }): number {
  const userId = resolveTargetUser(actor, input.userId);
  const start = new Date(`${input.from}T00:00:00`);
  let written = 0;
  transaction(() => {
    for (let offset = 0; offset < input.days; offset += 1) {
      const day = addDaysIsoDay(offset, start);
      // Weekends are skipped so a "working week" update does not claim Saturday cover.
      const weekday = new Date(`${day}T00:00:00`).getDay();
      if (weekday === 0 || weekday === 6) continue;
      run(
        `INSERT INTO availability (user_id, day, state, capacity_hours, note)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id, day)
         DO UPDATE SET state = excluded.state, capacity_hours = excluded.capacity_hours, note = excluded.note`,
        [userId, day, input.state, input.capacityHours, input.note ?? null],
      );
      written += 1;
    }
    logActivity({
      actorId: actor.id,
      entity: 'availability',
      entityId: userId,
      action: 'bulk_updated',
      detail: `${written} working day(s) from ${input.from}: ${input.state} (${input.capacityHours}h).`,
    });
  });
  return written;
}

function resolveTargetUser(actor: Actor, requestedUserId: number | undefined): number {
  if (!requestedUserId || requestedUserId === actor.id) return actor.id;
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can edit another person’s availability.');
  const exists = get<{ id: number }>(`SELECT id FROM users WHERE id = ? AND is_active = 1`, [requestedUserId]);
  if (!exists) throw new ValidationError('That team member could not be found.');
  return requestedUserId;
}

export type CapacityCell = {
  userId: number;
  name: string;
  role: 'admin' | 'translator' | 'interpreter';
  day: string;
  state: AvailabilityState | 'undeclared';
  capacityHours: number;
  bookedHours: number;
  onSite: boolean;
  note: string | null;
};

/**
 * Availability board: what each linguist declared for the next working days, beside their
 * open booked hours and any on-site duty. Composed in TypeScript rather than one wide join,
 * because joining assignments to events fans rows out and inflates the hour totals.
 */
export function capacityBoard(days = 5, from = todayIsoDay()): { days: string[]; cells: CapacityCell[] } {
  const dayList = Array.from({ length: days }, (_, index) => addDaysIsoDay(index, new Date(`${from}T00:00:00`)));
  const to = dayList[dayList.length - 1] ?? from;

  const staff = all<{ id: number; name: string; role: 'admin' | 'translator' | 'interpreter' }>(
    `SELECT id, name, role FROM users
      WHERE is_active = 1 AND role IN ('admin','translator','interpreter')
      ORDER BY role, name`,
  );

  const availability = all<{
    user_id: number;
    day: string;
    state: AvailabilityState;
    capacity_hours: number;
    note: string | null;
  }>(
    `SELECT user_id, day, state, capacity_hours, note FROM availability WHERE day BETWEEN ? AND ?`,
    [from, to],
  );
  const availabilityByKey = new Map(availability.map((row) => [`${row.user_id}:${row.day}`, row]));

  const booked = all<{ user_id: number; hours: number }>(
    `SELECT user_id, SUM(COALESCE(allocated_hours, 0)) AS hours
       FROM assignments
      WHERE status IN ('accepted','in_progress','submitted')
      GROUP BY user_id`,
  );
  const bookedByUser = new Map(booked.map((row) => [row.user_id, Number(row.hours ?? 0)]));

  const onSite = all<{ user_id: number; day: string }>(
    `SELECT DISTINCT a.user_id, substr(e.starts_at, 1, 10) AS day
       FROM assignments a
       JOIN events e ON e.project_id = a.project_id
      WHERE a.status != 'declined' AND e.status != 'cancelled'
        AND substr(e.starts_at, 1, 10) BETWEEN ? AND ?`,
    [from, to],
  );
  const onSiteKeys = new Set(onSite.map((row) => `${row.user_id}:${String(row.day).slice(0, 10)}`));

  const cells: CapacityCell[] = [];
  for (const person of staff) {
    for (const day of dayList) {
      const declared = availabilityByKey.get(`${person.id}:${day}`);
      cells.push({
        userId: person.id,
        name: person.name,
        role: person.role,
        day,
        state: declared?.state ?? 'undeclared',
        capacityHours: declared ? Number(declared.capacity_hours) : 0,
        bookedHours: bookedByUser.get(person.id) ?? 0,
        onSite: onSiteKeys.has(`${person.id}:${day}`),
        note: declared?.note ?? null,
      });
    }
  }
  return { days: dayList, cells };
}

export function upcomingEventCount(): number {
  const row = get<{ count: number }>(
    `SELECT COUNT(1) AS count FROM events WHERE starts_at >= ? AND status IN ('scheduled','confirmed')`,
    [new Date().toISOString()],
  );
  return Number(row?.count ?? 0);
}
