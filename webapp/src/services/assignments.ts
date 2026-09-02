import { all, get, insert, nowIso, transaction, update } from '@/db';
import {
  ASSIGNMENT_STATUS_LABELS,
  ASSIGNMENT_TRANSITIONS,
  PROJECT_STATUS_LABELS,
  PROJECT_TRANSITIONS,
  type AssignmentStatus,
  type Discipline,
} from '@/lib/domain';
import { AuthError, type Actor, ValidationError } from '@/lib/authz';
import type { AssignmentRow } from '@/lib/types';
import { logActivity, notifyMany } from './audit';
import { getProjectForActor } from './projects';

const ASSIGNMENT_SELECT = `
  SELECT
    a.id, a.project_id, p.code AS project_code, p.title AS project_title,
    p.status AS project_status, p.due_date AS project_due,
    a.user_id, u.name AS user_name, u.role AS user_role,
    a.discipline, a.status, a.allocated_hours, a.notes, a.updated_at
  FROM assignments a
  JOIN users u ON u.id = a.user_id
  JOIN projects p ON p.id = a.project_id
`;

/** Which disciplines a role is eligible for. Equipment logistics stays with administrators. */
const ELIGIBLE_DISCIPLINES: Record<string, Discipline[]> = {
  translator: ['translation', 'review'],
  interpreter: ['interpreting'],
  admin: ['translation', 'interpreting', 'review', 'equipment'],
  client: [],
};

export function listAssignments(actor: Actor, filters: { status?: AssignmentStatus; userId?: number; projectId?: number } = {}): AssignmentRow[] {
  const where: string[] = ['1 = 1'];
  const params: Array<string | number> = [];

  // Clients never see the internal roster; staff see their own work, admins see everything.
  if (actor.role === 'client') {
    where.push('1 = 0');
  } else if (actor.role !== 'admin') {
    where.push('a.user_id = ?');
    params.push(actor.id);
  }
  if (filters.status) {
    where.push('a.status = ?');
    params.push(filters.status);
  }
  if (filters.userId && actor.role === 'admin') {
    where.push('a.user_id = ?');
    params.push(filters.userId);
  }
  if (filters.projectId) {
    where.push('a.project_id = ?');
    params.push(filters.projectId);
  }

  return all<AssignmentRow>(
    `${ASSIGNMENT_SELECT}
     WHERE ${where.join(' AND ')}
     ORDER BY CASE a.status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 WHEN 'in_progress' THEN 2
                            WHEN 'submitted' THEN 3 ELSE 4 END,
              COALESCE(p.due_date, '9999-12-31'),
              a.id DESC`,
    params,
  );
}

export function offerAssignment(
  actor: Actor,
  input: { projectId: number; userId: number; discipline: Discipline; allocatedHours?: number | null; notes?: string | null },
): AssignmentRow {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can offer assignments.');

  const project = getProjectForActor(actor, input.projectId);
  if (['delivered', 'closed', 'cancelled'].includes(project.status)) {
    throw new ValidationError(`Cannot staff a ${PROJECT_STATUS_LABELS[project.status as keyof typeof PROJECT_STATUS_LABELS].toLowerCase()} project.`, {
      projectId: 'That project is finished.',
    });
  }

  const candidate = get<{ id: number; name: string; role: 'admin' | 'translator' | 'interpreter' | 'client'; is_active: number }>(
    `SELECT id, name, role, is_active FROM users WHERE id = ?`,
    [input.userId],
  );
  if (!candidate || !candidate.is_active) throw new ValidationError('That team member could not be found.', { userId: 'Unknown or deactivated account.' });
  if (!ELIGIBLE_DISCIPLINES[candidate.role]?.includes(input.discipline)) {
    throw new ValidationError(`${candidate.name} (${candidate.role}) is not eligible for ${input.discipline} work.`, {
      discipline: `Eligible for: ${ELIGIBLE_DISCIPLINES[candidate.role]?.join(', ') || 'nothing'}.`,
    });
  }
  const duplicate = get<{ id: number }>(
    `SELECT id FROM assignments WHERE project_id = ? AND user_id = ? AND discipline = ?`,
    [input.projectId, input.userId, input.discipline],
  );
  if (duplicate) throw new ValidationError('That person already holds this role on the project.', { userId: 'Already assigned.' });

  const assignmentId = transaction(() => {
    const id = insert(
      `INSERT INTO assignments (project_id, user_id, discipline, status, allocated_hours, notes, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)`,
      [input.projectId, input.userId, input.discipline, input.allocatedHours ?? null, input.notes ?? null, nowIso(), nowIso()],
    );
    // Offering work also moves an intake/triaged project forward to "assigned".
    const nextStatus = project.status === 'intake' ? 'triaged' : project.status === 'triaged' ? 'assigned' : null;
    if (nextStatus && (PROJECT_TRANSITIONS[project.status] ?? []).includes(nextStatus)) {
      update('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?', [nextStatus, nowIso(), input.projectId]);
    }
    logActivity({
      actorId: actor.id,
      entity: 'assignment',
      entityId: id,
      action: 'offered',
      detail: `${candidate.name} offered ${input.discipline} work on ${project.code}.`,
    });
    return id;
  });

  notifyMany(
    [input.userId],
    {
      kind: 'assignment',
      title: `New ${input.discipline} offer — ${project.code}`,
      body: `${project.title}. Due ${project.due_date ?? 'TBD'}.`,
      link: '/app/assignments',
    },
    actor.id,
  );

  const row = get<AssignmentRow>(`${ASSIGNMENT_SELECT} WHERE a.id = ?`, [assignmentId]);
  if (!row) throw new ValidationError('The assignment could not be reloaded.');
  return row;
}

function loadAssignmentForActor(actor: Actor, assignmentId: number): AssignmentRow {
  const row = get<AssignmentRow>(`${ASSIGNMENT_SELECT} WHERE a.id = ?`, [assignmentId]);
  if (!row) throw new ValidationError('That assignment could not be found.');
  if (actor.role !== 'admin' && row.user_id !== actor.id) {
    throw new AuthError(403, 'You can only change your own assignments.');
  }
  return row;
}

export function updateAssignment(
  actor: Actor,
  assignmentId: number,
  patch: { status?: AssignmentStatus; allocatedHours?: number | null; notes?: string | null },
): AssignmentRow {
  return transaction(() => {
    const current = loadAssignmentForActor(actor, assignmentId);

    if (patch.status && patch.status !== current.status) {
      const permitted = ASSIGNMENT_TRANSITIONS[current.status] ?? [];
      if (!permitted.includes(patch.status)) {
        throw new ValidationError(
          `An ${ASSIGNMENT_STATUS_LABELS[current.status].toLowerCase()} assignment cannot become ${ASSIGNMENT_STATUS_LABELS[patch.status].toLowerCase()}.`,
          {
            status: `Allowed next: ${permitted.map((s) => ASSIGNMENT_STATUS_LABELS[s]).join(', ') || 'none'}.`,
          },
        );
      }
    }

    const sets: string[] = ['updated_at = ?'];
    const params: Array<string | number | null> = [nowIso()];
    if (patch.status) {
      sets.push('status = ?');
      params.push(patch.status);
    }
    if (patch.allocatedHours !== undefined) {
      sets.push('allocated_hours = ?');
      params.push(patch.allocatedHours ?? null);
    }
    if (patch.notes !== undefined) {
      sets.push('notes = ?');
      params.push(patch.notes ?? null);
    }
    params.push(assignmentId);
    update(`UPDATE assignments SET ${sets.join(', ')} WHERE id = ?`, params);

    update('UPDATE projects SET updated_at = ? WHERE id = ?', [nowIso(), current.project_id]);

    if (patch.status && patch.status !== current.status) {
      logActivity({
        actorId: actor.id,
        entity: 'assignment',
        entityId: assignmentId,
        action: patch.status,
        detail: `${current.user_name} · ${current.project_code}: ${ASSIGNMENT_STATUS_LABELS[current.status]} → ${ASSIGNMENT_STATUS_LABELS[patch.status]}`,
      });

      if (patch.status === 'submitted' || patch.status === 'declined') {
        const admins = all<{ id: number }>(`SELECT id FROM users WHERE role = 'admin' AND is_active = 1`);
        notifyMany(
          admins.map((row) => row.id),
          {
            kind: 'assignment',
            title: `${current.project_code}: ${ASSIGNMENT_STATUS_LABELS[patch.status].toLowerCase()}`,
            body: patch.notes ?? `${current.user_name} ${current.discipline} work.`,
            link: `/app/projects/${current.project_id}`,
          },
          actor.id,
        );
      }
      if (patch.status === 'declined') {
        notifyMany(
          [current.user_id],
          {
            kind: 'assignment',
            title: `Replaced on ${current.project_code}`,
            body: 'The coordinator is re-offering this work.',
            link: '/app/assignments',
          },
          actor.id,
        );
      }
    }

    const row = get<AssignmentRow>(`${ASSIGNMENT_SELECT} WHERE a.id = ?`, [assignmentId]);
    if (!row) throw new ValidationError('The assignment could not be reloaded.');
    return row;
  });
}

export function withdrawAssignment(actor: Actor, assignmentId: number): void {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can withdraw an assignment.');
  const current = loadAssignmentForActor(actor, assignmentId);
  if (current.status === 'approved') {
    throw new ValidationError('Approved work is kept for the delivery record.', { form: 'Withdraw before approval instead.' });
  }
  update('DELETE FROM assignments WHERE id = ?', [assignmentId]);
  logActivity({
    actorId: actor.id,
    entity: 'assignment',
    entityId: assignmentId,
    action: 'withdrawn',
    detail: `${current.user_name} removed from ${current.project_code}.`,
  });
}

export function openOfferCount(userId: number): number {
  const row = get<{ count: number }>(`SELECT COUNT(1) AS count FROM assignments WHERE user_id = ? AND status = 'pending'`, [userId]);
  return Number(row?.count ?? 0);
}
