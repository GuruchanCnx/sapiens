import { all, get, update } from '@/db';
import { AuthError, projectScope, type Actor } from '@/lib/authz';
import { nowIso } from '@/lib/utils';
import type { ActivityRow, NotificationRow } from '@/lib/types';
import type { ProjectStatus } from '@/lib/domain';
import type { QuoteStatus } from '@/lib/domain';

export type DashboardData = {
  metrics: Array<{ key: string; label: string; value: string; hint: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' }>;
  statuses: Array<{ status: ProjectStatus; count: number }>;
  dueSoon: Array<{ id: number; code: string; title: string; due_date: string | null; priority: string; status: ProjectStatus }>;
  myWork: Array<{ id: number; project_code: string; project_title: string; discipline: string; status: string; due: string | null }>;
  upcoming: Array<{ id: number; title: string; starts_at: string; venue: string; mode: string; status: string }>;
  activity: ActivityRow[];
  quotePipeline: Array<{ status: QuoteStatus; count: number }>;
};

function count(sql: string, params: Array<string | number> = []): number {
  const row = get<{ value: number | string }>(sql, params);
  return Number(row?.value ?? 0);
}

/** Metrics shown to the signed-in user, already constrained to what that role may see. */
export function dashboardFor(actor: Actor): DashboardData {
  const scope = projectScope(actor);

  const active = count(
    `SELECT COUNT(1) AS value FROM projects p
      WHERE p.status IN ('intake','triaged','assigned','in_production','review','on_hold')${scope.clause}`,
    scope.params,
  );
  const dueSoon = count(
    `SELECT COUNT(1) AS value FROM projects p
      WHERE p.due_date IS NOT NULL
        AND p.due_date BETWEEN date('now') AND date('now','+7 day')
        AND p.status NOT IN ('delivered','closed','cancelled')${scope.clause}`,
    scope.params,
  );
  const overdue = count(
    `SELECT COUNT(1) AS value FROM projects p
      WHERE p.due_date IS NOT NULL AND p.due_date < date('now')
        AND p.status NOT IN ('delivered','closed','cancelled')${scope.clause}`,
    scope.params,
  );
  const deliveredThisMonth = count(
    `SELECT COUNT(1) AS value FROM projects p
      WHERE p.status IN ('delivered','closed')
        AND substr(p.updated_at, 1, 7) = substr(date('now'), 1, 7)${scope.clause}`,
    scope.params,
  );

  const myWork =
    actor.role === 'client'
      ? []
      : all<{ id: number; project_code: string; project_title: string; discipline: string; status: string; due: string | null }>(
          `SELECT a.id, p.code AS project_code, p.title AS project_title, a.discipline, a.status, p.due_date AS due
             FROM assignments a JOIN projects p ON p.id = a.project_id
            WHERE (${actor.role === 'admin' ? '1 = 1' : 'a.user_id = ?'})
              AND a.status IN ('pending','accepted','in_progress','submitted')
            ORDER BY CASE a.status WHEN 'pending' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'accepted' THEN 2 ELSE 3 END,
                     COALESCE(p.due_date, '9999-12-31')
            LIMIT 8`,
          actor.role === 'admin' ? [] : [actor.id],
        );

  const openOffers =
    actor.role === 'client'
      ? 0
      : count(
          `SELECT COUNT(1) AS value FROM assignments a
            WHERE a.status = 'pending'${actor.role === 'admin' ? '' : ' AND a.user_id = ?'}`,
          actor.role === 'admin' ? [] : [actor.id],
        );

  const quotePipeline =
    actor.role === 'admin'
      ? all<{ status: QuoteStatus; count: number }>(
          `SELECT status, COUNT(1) AS count FROM quote_requests GROUP BY status`,
        )
      : [];
  const newQuotes =
    actor.role === 'admin'
      ? count(`SELECT COUNT(1) AS value FROM quote_requests WHERE status = 'new'`)
      : 0;

  const upcoming = all<{ id: number; title: string; starts_at: string; venue: string; mode: string; status: string }>(
    `SELECT e.id, e.title, e.starts_at, e.venue, e.mode, e.status
       FROM events e LEFT JOIN projects p ON p.id = e.project_id
      WHERE e.starts_at >= ? AND e.status IN ('scheduled','confirmed')
        ${actor.role === 'client' ? 'AND p.client_user_id = ?' : ''}
      ORDER BY e.starts_at LIMIT 5`,
    actor.role === 'client' ? [new Date().toISOString(), actor.id] : [new Date().toISOString()],
  );

  const statuses = all<{ status: ProjectStatus; count: number }>(
    `SELECT p.status AS status, COUNT(1) AS count FROM projects p
      WHERE 1 = 1${scope.clause} GROUP BY p.status`,
    scope.params,
  );

  const activity = activityFeed(actor, 12);

  const onTime = onTimeDeliveryRate(actor);

  return {
    metrics: [
      {
        key: 'active',
        label: actor.role === 'client' ? 'Active projects' : 'Projects in production',
        value: String(active),
        hint: 'Anything not delivered, closed or cancelled',
        tone: 'neutral',
      },
      {
        key: 'due_soon',
        label: 'Due within 7 days',
        value: String(dueSoon),
        hint: 'Client deadlines approaching',
        tone: dueSoon > 0 ? 'warn' : 'ok',
      },
      {
        key: 'overdue',
        label: 'Past due',
        value: String(overdue),
        hint: 'Needs a coordinator decision',
        tone: overdue > 0 ? 'bad' : 'ok',
      },
      actor.role === 'admin'
        ? {
            key: 'quotes',
            label: 'New quote requests',
            value: String(newQuotes),
            hint: 'Waiting for triage in the inbox',
            tone: newQuotes > 0 ? 'warn' : 'ok',
          }
        : {
            key: 'offers',
            label: 'Open offers',
            value: String(openOffers),
            hint: 'Assignments awaiting your reply',
            tone: openOffers > 0 ? 'warn' : 'ok',
          },
      {
        key: 'on_time',
        label: 'On-time delivery',
        value: onTime === null ? '—' : `${onTime}%`,
        hint: 'Deliveries recorded against the agreed date',
        tone: onTime === null ? 'neutral' : onTime >= 90 ? 'ok' : 'warn',
      },
      {
        key: 'delivered_month',
        label: 'Delivered this month',
        value: String(deliveredThisMonth),
        hint: 'Rolling count for the current calendar month',
        tone: 'neutral',
      },
    ],
    statuses,
    dueSoon: all<{ id: number; code: string; title: string; due_date: string | null; priority: string; status: ProjectStatus }>(
      `SELECT p.id, p.code, p.title, p.due_date, p.priority, p.status FROM projects p
        WHERE p.due_date IS NOT NULL
          AND p.due_date BETWEEN date('now') AND date('now','+14 day')
          AND p.status NOT IN ('delivered','closed','cancelled')${scope.clause}
        ORDER BY p.due_date LIMIT 6`,
      scope.params,
    ),
    myWork,
    upcoming,
    activity,
    quotePipeline,
  };
}

/** Activity feed scoped to the actor: admins see everything, others only their own projects. */
export function activityFeed(actor: Actor, limit = 20): ActivityRow[] {
  if (actor.role === 'admin') {
    return all<ActivityRow>(
      `SELECT al.id, u.name AS actor_name, al.entity, al.entity_id, al.action, al.detail, al.created_at
         FROM activity_log al LEFT JOIN users u ON u.id = al.actor_id
        ORDER BY al.id DESC LIMIT ?`,
      [limit],
    );
  }
  if (actor.role === 'client') {
    return all<ActivityRow>(
      `SELECT al.id, u.name AS actor_name, al.entity, al.entity_id, al.action, al.detail, al.created_at
         FROM activity_log al
         LEFT JOIN users u ON u.id = al.actor_id
        WHERE al.entity = 'project'
          AND al.entity_id IN (SELECT id FROM projects WHERE client_user_id = ?)
        ORDER BY al.id DESC LIMIT ?`,
      [actor.id, limit],
    );
  }
  return all<ActivityRow>(
    `SELECT al.id, u.name AS actor_name, al.entity, al.entity_id, al.action, al.detail, al.created_at
       FROM activity_log al
       LEFT JOIN users u ON u.id = al.actor_id
      WHERE (al.entity = 'assignment' AND al.entity_id IN (SELECT id FROM assignments WHERE user_id = ?))
         OR (al.entity = 'project' AND al.entity_id IN (SELECT project_id FROM assignments WHERE user_id = ?))
         OR (al.actor_id = ?)
      ORDER BY al.id DESC LIMIT ?`,
    [actor.id, actor.id, actor.id, limit],
  );
}

export function notificationsFor(actor: Actor, includeRead = true): NotificationRow[] {
  return all<NotificationRow>(
    `SELECT id, kind, title, body, link, read_at, created_at
       FROM notifications WHERE user_id = ?${includeRead ? '' : ' AND read_at IS NULL'}
      ORDER BY read_at IS NOT NULL, id DESC LIMIT 40`,
    [actor.id],
  );
}

export function unreadCount(actor: Actor): number {
  const row = get<{ count: number }>(
    `SELECT COUNT(1) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL`,
    [actor.id],
  );
  return Number(row?.count ?? 0);
}

export function markNotificationRead(actor: Actor, id: number): void {
  const changed = update('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL', [
    nowIso(),
    id,
    actor.id,
  ]);
  if (changed === 0) throw new AuthError(403, 'That notification is not yours (or was already read).');
}

export function markAllNotificationsRead(actor: Actor): number {
  return update('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [nowIso(), actor.id]);
}

/**
 * Operational reporting.
 *
 * This deliberately reports workflow load and delivery behaviour. It is NOT financial
 * reporting: there are no rates, invoices or margins anywhere in this dataset, and the
 * figures here must not be presented as revenue.
 */
export function operationalReport(actor: Actor) {
  if (actor.role === 'client') throw new AuthError(403, 'Reporting is limited to the internal workspace.');
  const scope = projectScope(actor);

  const monthly = all<{ month: string; opened: number; delivered: number }>(
    `SELECT substr(p.created_at, 1, 7) AS month,
            COUNT(1) AS opened,
            SUM(CASE WHEN p.status IN ('delivered','closed') THEN 1 ELSE 0 END) AS delivered
       FROM projects p
      WHERE 1 = 1${scope.clause}
      GROUP BY substr(p.created_at, 1, 7)
      ORDER BY month DESC
      LIMIT 6`,
    scope.params,
  ).reverse();

  const byService = all<{ service: string; title: string; total: number; delivered: number }>(
    `SELECT p.service_key AS service, s.title,
            COUNT(1) AS total,
            SUM(CASE WHEN p.status IN ('delivered','closed') THEN 1 ELSE 0 END) AS delivered
       FROM projects p LEFT JOIN services s ON s.key = p.service_key
      WHERE 1 = 1${scope.clause}
      GROUP BY p.service_key, s.title
      ORDER BY COUNT(1) DESC`,
    scope.params,
  );

  const byPair = all<{ pair: string; total: number; active: number }>(
    `SELECT p.source_language || ' → ' || p.target_language AS pair,
            COUNT(1) AS total,
            SUM(CASE WHEN p.status IN ('intake','triaged','assigned','in_production','review','on_hold') THEN 1 ELSE 0 END) AS active
       FROM projects p
      WHERE 1 = 1${scope.clause}
      GROUP BY pair
      ORDER BY COUNT(1) DESC
      LIMIT 8`,
    scope.params,
  );

  const load = all<{
    user_id: number;
    name: string;
    role: string;
    open_assignments: number;
    booked_hours: number;
    approved: number;
  }>(
    `SELECT u.id AS user_id, u.name, u.role,
            (SELECT COUNT(1) FROM assignments a WHERE a.user_id = u.id AND a.status IN ('pending','accepted','in_progress')) AS open_assignments,
            (SELECT COALESCE(SUM(a.allocated_hours),0) FROM assignments a WHERE a.user_id = u.id AND a.status IN ('accepted','in_progress','submitted')) AS booked_hours,
            (SELECT COUNT(1) FROM assignments a WHERE a.user_id = u.id AND a.status = 'approved') AS approved
       FROM users u
      WHERE u.role IN ('admin','translator','interpreter') AND u.is_active = 1
      ORDER BY booked_hours DESC, u.name`,
  );

  const capacity = all<{ day: string; declared: number; unavailable: number }>(
    `SELECT day, SUM(capacity_hours) AS declared,
            SUM(CASE WHEN state = 'unavailable' THEN 1 ELSE 0 END) AS unavailable
       FROM availability WHERE day >= date('now')
      GROUP BY day ORDER BY day LIMIT 14`,
  );

  const quoteFunnel = all<{ status: QuoteStatus; count: number }>(
    `SELECT status, COUNT(1) AS count FROM quote_requests GROUP BY status`,
  );
  const totalQuotes = quoteFunnel.reduce((sum, row) => sum + Number(row.count), 0);
  const won = Number(quoteFunnel.find((row) => row.status === 'accepted')?.count ?? 0);
  const responded = Number(
    quoteFunnel.filter((row) => ['quoted', 'accepted', 'declined'].includes(row.status)).reduce((sum, row) => sum + Number(row.count), 0),
  );

  const deliveredRows = all<{ due: string | null; updated: string }>(
    `SELECT p.due_date AS due, p.updated_at AS updated FROM projects p
      WHERE p.status IN ('delivered','closed')${scope.clause}`,
  );
  const agesDays = deliveredRows
    .filter((row) => row.due)
    .map((row) => Math.round((new Date(String(row.updated)).getTime() - new Date(String(row.due)).getTime()) / 86_400_000));
  const lateDeliveries = agesDays.filter((days) => days > 0).length;

  return {
    generatedAt: nowIso(),
    monthly,
    byService,
    byPair,
    load,
    capacity,
    quoteFunnel,
    totals: {
      projects: monthly.reduce((sum, row) => sum + Number(row.opened), 0),
      delivered: monthly.reduce((sum, row) => sum + Number(row.delivered), 0),
      quotes: totalQuotes,
      quoteConversion: totalQuotes > 0 ? Math.round((won / totalQuotes) * 100) : null,
      quoteResponsiveness: totalQuotes > 0 ? Math.round((responded / totalQuotes) * 100) : null,
      lateDeliveries,
      onTime: onTimeDeliveryRate(actor),
    },
  };
}

export function onTimeDeliveryRate(actor: Actor): number | null {
  const scope = projectScope(actor);
  const row = get<{ delivered: number | string; onTime: number | string }>(
    `SELECT COUNT(1) AS delivered,
            SUM(CASE WHEN p.on_time = 1 THEN 1 ELSE 0 END) AS onTime
       FROM projects p
      WHERE p.status IN ('delivered','closed') AND p.on_time IS NOT NULL${scope.clause}`,
    scope.params,
  );
  const delivered = Number(row?.delivered ?? 0);
  if (!delivered) return null;
  return Math.round((Number(row?.onTime ?? 0) / delivered) * 100);
}
