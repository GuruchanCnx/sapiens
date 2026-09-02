import { json, numberParam, parseJson, parseWith, route } from '@/lib/api';
import { requireUser } from '@/lib/authz';
import { assignmentUpdateSchema } from '@/lib/validation';
import { updateAssignment, withdrawAssignment } from '@/services/assignments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * PATCH /api/assignments/:id — accept, decline, start, submit or approve.
 *
 * The owner of the assignment may move their own work; only an administrator may touch
 * someone else's. Both go through the same transition table.
 */
export const PATCH = route(async (request, { params }) => {
  const actor = await requireUser();
  const id = numberParam(params, 'id')!;
  const patch = await parseWith(assignmentUpdateSchema, await parseJson(request));
  const assignment = updateAssignment(actor, id, patch);
  return json({ ok: true, assignment });
});

/** DELETE /api/assignments/:id — withdraw an offer that has not been approved. */
export const DELETE = route(async (_request, { params }) => {
  const actor = await requireUser();
  const id = numberParam(params, 'id')!;
  withdrawAssignment(actor, id);
  return json({ ok: true, id });
});
