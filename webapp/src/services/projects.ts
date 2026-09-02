import crypto from 'node:crypto';
import { all, get, insert, nowIso, run, transaction, update } from '@/db';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_TERMINAL,
  PROJECT_TRANSITIONS,
  type ProjectStatus,
} from '@/lib/domain';
import { AuthError, projectScope, type Actor, ValidationError } from '@/lib/authz';
import { likeContains } from '@/lib/sql';
import type { ActivityRow, AssignmentRow, EventRow, ProjectRow } from '@/lib/types';
import { logActivity, notifyMany } from './audit';
import { daysUntil } from '@/lib/utils';
import type { ProjectCreateInput } from '@/lib/validation';

const PROJECT_SELECT = `
  SELECT
    p.id, p.code, p.title, p.client_name, p.client_user_id, p.service_key,
    s.title AS service_title,
    p.source_language, p.target_language,
    sl.name_en AS source_language_name, tl.name_en AS target_language_name,
    p.status, p.priority, p.due_date, p.word_count, p.field_of_work, p.instructions,
    p.on_time, p.created_at, p.updated_at,
    (SELECT COUNT(1) FROM assignments a WHERE a.project_id = p.id) AS assignment_count,
    (SELECT COUNT(1) FROM assignments a
      WHERE a.project_id = p.id AND a.status IN ('pending','accepted','in_progress')) AS open_assignment_count,
    (SELECT GROUP_CONCAT(u.name, ', ') FROM assignments a
      JOIN users u ON u.id = a.user_id
      WHERE a.project_id = p.id AND a.status != 'declined') AS assignee_names
  FROM projects p
  LEFT JOIN services s ON s.key = p.service_key
  LEFT JOIN languages sl ON sl.code = p.source_language
  LEFT JOIN languages tl ON tl.code = p.target_language
`;

export type ProjectFilters = {
  status?: ProjectStatus;
  priority?: string;
  service?: string;
  search?: string;
  overdueOnly?: boolean;
  mineOnly?: boolean;
  actorId?: number;
  limit?: number;
};

export function listProjects(actor: Actor, filters: ProjectFilters = {}): ProjectRow[] {
  const scope = projectScope(actor);
  const where: string[] = ['1 = 1'];
  const params: Array<string | number> = [];

  if (filters.status) {
    where.push('p.status = ?');
    params.push(filters.status);
  }
  if (filters.priority) {
    where.push('p.priority = ?');
    params.push(filters.priority);
  }
  if (filters.service) {
    where.push('p.service_key = ?');
    params.push(filters.service);
  }
  if (filters.search) {
    where.push('(p.title LIKE ? ESCAPE \'\\\' OR p.code LIKE ? ESCAPE \'\\\' OR p.client_name LIKE ? ESCAPE \'\\\')');
    const needle = likeContains(filters.search);
    params.push(needle, needle, needle);
  }
  if (filters.overdueOnly) {
    where.push(`p.due_date IS NOT NULL AND p.due_date < date('now') AND p.status NOT IN ('delivered','closed','cancelled')`);
  }
  if (filters.mineOnly && filters.actorId) {
    where.push('EXISTS (SELECT 1 FROM assignments a WHERE a.project_id = p.id AND a.user_id = ?)');
    params.push(filters.actorId);
  }

  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 250);
  // Placeholder order must match the SQL text: filters, then the scope predicate, then LIMIT.
  const values = [...params, ...scope.params, limit];

  return all<ProjectRow>(
    `${PROJECT_SELECT}
     WHERE ${where.join(' AND ')}${scope.clause}
     ORDER BY CASE p.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
              COALESCE(p.due_date, '9999-12-31') ASC,
              p.id DESC
     LIMIT ?`,
    values,
  );
}

export function getProjectForActor(actor: Actor, projectId: number): ProjectRow {
  const scope = projectScope(actor);
  const row = get<ProjectRow>(`${PROJECT_SELECT} WHERE p.id = ?${scope.clause}`, [projectId, ...scope.params]);
  if (!row) throw new AuthError(403, 'That project is not available to your account.');
  return row;
}

export function getProjectContext(actor: Actor, projectId: number): {
  project: ProjectRow;
  assignments: AssignmentRow[];
  events: EventRow[];
  activity: ActivityRow[];
} {
  const project = getProjectForActor(actor, projectId);
  const assignments = all<AssignmentRow>(
    `SELECT a.id, a.project_id, p.code AS project_code, p.title AS project_title, p.status AS project_status,
            p.due_date AS project_due, a.user_id, u.name AS user_name, u.role AS user_role,
            a.discipline, a.status, a.allocated_hours, a.notes, a.updated_at
       FROM assignments a
       JOIN users u ON u.id = a.user_id
       JOIN projects p ON p.id = a.project_id
      WHERE a.project_id = ?
      ORDER BY CASE a.status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 WHEN 'in_progress' THEN 2
                             WHEN 'submitted' THEN 3 ELSE 4 END, u.name`,
    [projectId],
  );
  const events = all<EventRow>(
    `SELECT e.id, e.project_id, p.code AS project_code, e.title, e.venue, e.mode, e.starts_at, e.ends_at,
            e.languages, e.equipment, e.status, e.notes
       FROM events e
       LEFT JOIN projects p ON p.id = e.project_id
      WHERE e.project_id = ?
      ORDER BY e.starts_at`,
    [projectId],
  );
  const activity = all<ActivityRow>(
    `SELECT al.id, u.name AS actor_name, al.entity, al.entity_id, al.action, al.detail, al.created_at
       FROM activity_log al
       LEFT JOIN users u ON u.id = al.actor_id
      WHERE al.entity = 'project' AND al.entity_id = ?
      ORDER BY al.id DESC
      LIMIT 25`,
    [projectId],
  );
  return { project, assignments, events, activity };
}

function generateProjectCode(): string {
  // Time-ordered, collision-checked; retries a few times against the UNIQUE index.
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = 100 + crypto.randomInt(0, 900);
    const code = `SAP-${year}-${suffix}${attempt === 0 ? '' : String(attempt)}`;
    const clash = get('SELECT 1 AS hit FROM projects WHERE code = ?', [code]);
    if (!clash) return code;
  }
  return `SAP-${year}-${Date.now().toString().slice(-6)}`;
}

export function createProject(input: ProjectCreateInput, actor: Actor): ProjectRow {
  const timestamp = nowIso();
  const projectId = transaction(() => {
    const id = insert(
      `INSERT INTO projects (
         code, title, client_name, client_user_id, service_key, source_language, target_language,
         status, priority, due_date, word_count, field_of_work, instructions, on_time,
         created_by, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      [
        generateProjectCode(),
        input.title,
        input.clientName,
        input.clientUserId ?? null,
        input.serviceKey,
        input.sourceLanguage,
        input.targetLanguage,
        'intake',
        input.priority,
        input.dueDate ?? null,
        input.wordCount ?? null,
        input.fieldOfWork ?? null,
        input.instructions ?? null,
        actor.id,
        timestamp,
        timestamp,
      ],
    );
    logActivity({ actorId: actor.id, entity: 'project', entityId: id, action: 'created', detail: `Opened as intake (${input.sourceLanguage} → ${input.targetLanguage}).` });
    return id;
  });
  return getProjectForActor(actor, projectId);
}

export function updateProjectFields(
  actor: Actor,
  projectId: number,
  patch: Partial<ProjectCreateInput>,
): ProjectRow {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can edit project details.');
  getProjectForActor(actor, projectId);

  const sets: string[] = [];
  const params: Array<string | number | null> = [];
  const map: Record<string, string> = {
    title: 'title',
    clientName: 'client_name',
    serviceKey: 'service_key',
    sourceLanguage: 'source_language',
    targetLanguage: 'target_language',
    priority: 'priority',
    dueDate: 'due_date',
    wordCount: 'word_count',
    fieldOfWork: 'field_of_work',
    instructions: 'instructions',
  };
  for (const [key, column] of Object.entries(map)) {
    const value = (patch as Record<string, unknown>)[key];
    if (value === undefined) continue;
    sets.push(`${column} = ?`);
    params.push(value === null ? null : (value as string | number));
  }
  if (sets.length === 0) throw new ValidationError('Nothing to update.', { form: 'Send at least one field to change.' });

  sets.push('updated_at = ?');
  params.push(nowIso(), projectId);
  update(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`, params);
  logActivity({ actorId: actor.id, entity: 'project', entityId: projectId, action: 'updated', detail: `Edited ${Object.keys(patch).filter((k) => (patch as Record<string, unknown>)[k] !== undefined).join(', ')}.` });
  return getProjectForActor(actor, projectId);
}

/** Legal next statuses for this actor and this project. Drives both the API and the UI. */
export function allowedTransitions(actor: Actor, project: ProjectRow): ProjectStatus[] {
  const options = PROJECT_TRANSITIONS[project.status] ?? [];
  if (actor.role === 'admin') return options;
  // Linguists advance their own work through assignments, not the project record.
  return [];
}

export function changeProjectStatus(actor: Actor, projectId: number, next: ProjectStatus, note?: string | null): ProjectRow {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can move a project through the workflow.');

  return transaction(() => {
    const current = getProjectForActor(actor, projectId);
    if (PROJECT_TERMINAL.includes(current.status)) {
      throw new ValidationError(`A ${PROJECT_STATUS_LABELS[current.status].toLowerCase()} project cannot be reopened.`, {
        status: 'Closed and cancelled projects are final.',
      });
    }
    const permitted = PROJECT_TRANSITIONS[current.status] ?? [];
    if (!permitted.includes(next)) {
      throw new ValidationError(`Cannot move a project from ${PROJECT_STATUS_LABELS[current.status]} to ${PROJECT_STATUS_LABELS[next]}.`, {
        status: `Allowed next: ${permitted.map((s) => PROJECT_STATUS_LABELS[s]).join(', ') || 'none'}.`,
      });
    }

    const timestamp = nowIso();
    // On-time delivery is judged at the moment of delivery, then frozen as a metric input.
    const onTime =
      next === 'delivered'
        ? current.due_date && timestamp.slice(0, 10) > current.due_date
          ? 0
          : 1
        : current.on_time;

    update(
      `UPDATE projects SET status = ?, on_time = ?, updated_at = ? WHERE id = ?`,
      [next, onTime, timestamp, projectId],
    );

    logActivity({
      actorId: actor.id,
      entity: 'project',
      entityId: projectId,
      action: 'status_changed',
      detail: `${PROJECT_STATUS_LABELS[current.status]} → ${PROJECT_STATUS_LABELS[next]}${note ? ` — ${note}` : ''}`,
    });

    const stakeholders = all<{ user_id: number }>(
      `SELECT DISTINCT user_id FROM assignments WHERE project_id = ?
       UNION SELECT client_user_id FROM projects WHERE id = ? AND client_user_id IS NOT NULL`,
      [projectId, projectId],
    ).map((row) => row.user_id);

    notifyMany(
      stakeholders,
      {
        kind: 'project',
        title: `${current.code} is now ${PROJECT_STATUS_LABELS[next].toLowerCase()}`,
        body: note ?? null,
        link: `/app/projects/${projectId}`,
      },
      actor.id,
    );

    return getProjectForActor(actor, projectId);
  });
}

export function projectStatusSummary(actor: Actor): Array<{ status: ProjectStatus; count: number }> {
  const scope = projectScope(actor);
  return all<{ status: ProjectStatus; count: number }>(
    `SELECT p.status AS status, COUNT(1) AS count
       FROM projects p
      WHERE 1 = 1${scope.clause}
      GROUP BY p.status
      ORDER BY COUNT(1) DESC`,
    scope.params,
  );
}

export function assigneeNames(projectId: number): string {
  const row = get<{ names: string | null }>(
    `SELECT GROUP_CONCAT(u.name, ', ') AS names
       FROM assignments a JOIN users u ON u.id = a.user_id
      WHERE a.project_id = ? AND a.status != 'declined'`,
    [projectId],
  );
  return row?.names ?? 'nobody yet';
}

export function touchProject(projectId: number): void {
  run('UPDATE projects SET updated_at = ? WHERE id = ?', [nowIso(), projectId]);
}

/**
 * Accepting a quote opens the delivery record.
 *
 * The request is not copied by hand: the pair, volume, deadline and client notes carried by
 * the quote become the project's intake fields, and the quote is marked accepted in the same
 * transaction so the two records can never disagree.
 */
export function openProjectFromQuote(actor: Actor, quoteId: number): ProjectRow {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can convert a quote into a project.');

  const projectId = transaction(() => {
    const quote = get<QuoteSource>(
      `SELECT id, reference, contact_name, contact_email, organisation, service_key,
              source_language, target_language, project_context, word_count, deadline, status
         FROM quote_requests WHERE id = ?`,
      [quoteId],
    );
    if (!quote) throw new ValidationError('That quote request could not be found.');
    if (!['quoted', 'accepted'].includes(quote.status)) {
      throw new ValidationError('Only a quoted request can be opened as a project.', {
        status: `Current status is "${quote.status}"; move it to "quoted" first.`,
      });
    }

    const timestamp = nowIso();
    const clientName = quote.organisation ?? quote.contact_name;
    const clientUser = get<{ id: number }>(`SELECT id FROM users WHERE lower(email) = ?`, [quote.contact_email.toLowerCase()]);
    const title = deriveTitle(quote);

    const id = insert(
      `INSERT INTO projects (
         code, title, client_name, client_user_id, service_key, source_language, target_language,
         status, priority, due_date, word_count, field_of_work, instructions, on_time,
         created_by, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'intake', ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      [
        generateProjectCode(),
        title,
        clientName,
        clientUser?.id ?? null,
        quote.service_key,
        quote.source_language,
        quote.target_language,
        quote.deadline && daysUntil(quote.deadline) !== null && daysUntil(quote.deadline)! <= 3 ? 'high' : 'normal',
        quote.word_count,
        null,
        `Opened from ${quote.reference}.\n\n${quote.project_context}`,
        actor.id,
        timestamp,
        timestamp,
      ],
    );

    if (quote.status === 'quoted') {
      update(
        `UPDATE quote_requests SET status = 'accepted', handled_by = ?, updated_at = ?,
                review_notes = COALESCE(review_notes, '') || ? WHERE id = ?`,
        [actor.id, timestamp, `\nAccepted and opened as project #${id}.`, quoteId],
      );
    }

    logActivity({
      actorId: actor.id,
      entity: 'quote',
      entityId: quoteId,
      action: 'converted',
      detail: `${quote.reference} accepted and opened as a project.`,
    });

    return id;
  });

  const project = get<ProjectRow>(`${PROJECT_SELECT} WHERE p.id = ?`, [projectId]);
  if (!project) throw new ValidationError('The project could not be reloaded.');
  return project;
}

function deriveTitle(quote: QuoteSource): string {
  const organisation = quote.organisation ?? quote.contact_name;
  const summary = quote.project_context.replace(/\s+/g, ' ').trim();
  const short = summary.length > 68 ? `${summary.slice(0, 68).trimEnd()}…` : summary;
  return `${organisation}: ${short || 'requested work'}`;
}

type QuoteSource = {
  id: number;
  reference: string;
  contact_name: string;
  contact_email: string;
  organisation: string | null;
  service_key: string;
  source_language: string;
  target_language: string;
  project_context: string;
  word_count: number | null;
  deadline: string | null;
  status: string;
};
