import { json, numberParam, parseJson, parseWith, booleanParam, route, stringParam } from '@/lib/api';
import { requireUser, requireAdmin } from '@/lib/authz';
import { projectCreateSchema } from '@/lib/validation';
import { createProject, listProjects, projectStatusSummary } from '@/services/projects';
import { PROJECT_STATUSES, type ProjectStatus } from '@/lib/domain';
import { all } from '@/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/projects — the queue, already row-scoped for the caller.
 *
 * Any signed-in role may read, because the same scope predicate the portal pages use is
 * applied here: staff get the queue, a client gets only the projects raised for their own
 * account. Writing is restricted separately below.
 *
 * Filters: status, priority, service, q (title/code/client), overdue=1, mine=1, limit.
 */
export const GET = route(async (request) => {
  const actor = await requireUser();
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const status = stringParam(query, 'status') as ProjectStatus | undefined;
  if (status && !PROJECT_STATUSES.includes(status)) {
    return json(
      { ok: false, error: `Unknown status "${status}".`, fields: { status: `Allowed: ${PROJECT_STATUSES.join(', ')}` } },
      { status: 400 },
    );
  }

  const items = listProjects(actor, {
    status,
    priority: stringParam(query, 'priority'),
    service: stringParam(query, 'service'),
    search: stringParam(query, 'q'),
    overdueOnly: booleanParam(query, 'overdue'),
    mineOnly: booleanParam(query, 'mine'),
    actorId: actor.id,
    limit: numberParam(query, 'limit'),
  });

  return json({
    ok: true,
    count: items.length,
    scope: actor.role,
    statuses: projectStatusSummary(actor),
    items: items.map((item) => ({
      id: item.id,
      code: item.code,
      title: item.title,
      client: item.client_name,
      service: item.service_key,
      pair: `${item.source_language} → ${item.target_language}`,
      status: item.status,
      priority: item.priority,
      due_date: item.due_date,
      word_count: item.word_count,
      assignments: item.assignment_count,
      open_assignments: item.open_assignment_count,
      assignees: item.assignee_names,
      updated_at: item.updated_at,
    })),
  });
});

/** POST /api/projects — open a project. Administrators only. */
export const POST = route(async (request) => {
  const actor = await requireAdmin();
  const input = await parseWith(projectCreateSchema, await parseJson(request));
  const project = createProject(input, actor);

  if (input.clientUserId) {
    const client = all<{ id: number }>(`SELECT id FROM users WHERE id = ? AND role = 'client'`, [input.clientUserId]);
    if (client.length === 0) {
      // Still a valid project; note it rather than failing the write.
      return json({ ok: true, project, warning: 'clientUserId did not match a client account, so no owner is linked.' });
    }
  }

  return json({
    ok: true,
    project: {
      id: project.id,
      code: project.code,
      status: project.status,
      pair: `${project.source_language} → ${project.target_language}`,
      due_date: project.due_date,
    },
  }, { status: 201 });
});
