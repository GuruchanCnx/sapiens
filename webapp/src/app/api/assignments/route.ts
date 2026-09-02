import { json, numberParam, parseJson, parseWith, route, stringParam } from '@/lib/api';
import { requireStaff, requireAdmin } from '@/lib/authz';
import { assignmentCreateSchema } from '@/lib/validation';
import { listAssignments, offerAssignment } from '@/services/assignments';
import { ASSIGNMENT_STATUSES, type AssignmentStatus } from '@/lib/domain';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/assignments — offers and in-flight work.
 *
 * A translator or interpreter only ever receives their own rows; an administrator sees the
 * whole board. There is no parameter that widens that scope.
 */
export const GET = route(async (request) => {
  const actor = await requireStaff();
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const status = stringParam(query, 'status') as AssignmentStatus | undefined;
  if (status && !ASSIGNMENT_STATUSES.includes(status)) {
    return json(
      { ok: false, error: `Unknown status "${status}".`, fields: { status: `Allowed: ${ASSIGNMENT_STATUSES.join(', ')}` } },
      { status: 400 },
    );
  }
  const items = listAssignments(actor, {
    status,
    userId: numberParam(query, 'userId'),
    projectId: numberParam(query, 'projectId'),
  });
  return json({ ok: true, scope: actor.role, count: items.length, items });
});

/** POST /api/assignments — offer work to an eligible, active team member. */
export const POST = route(async (request) => {
  const actor = await requireAdmin();
  const input = await parseWith(assignmentCreateSchema, await parseJson(request));
  const assignment = offerAssignment(actor, input);
  return json({ ok: true, assignment }, { status: 201 });
});
