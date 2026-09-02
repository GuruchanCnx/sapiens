import { json, numberParam, parseJson, parseWith, route } from '@/lib/api';
import { requireUser } from '@/lib/authz';
import { getProjectContext, updateProjectFields } from '@/services/projects';
import { projectUpdateSchema } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/projects/:id — project with assignments, events and its own activity trail. */
export const GET = route(async (_request, { params }) => {
  const actor = await requireUser();
  const id = numberParam(params, 'id')!;
  const context = getProjectContext(actor, id);
  return json({ ok: true, ...context });
});

/** PATCH /api/projects/:id — edit fields. Administrators only (enforced in the service). */
export const PATCH = route(async (request, { params }) => {
  const actor = await requireUser();
  const id = numberParam(params, 'id')!;
  const patch = await parseWith(projectUpdateSchema, await parseJson(request));
  const project = updateProjectFields(actor, id, patch);
  return json({
    ok: true,
    project: { id: project.id, code: project.code, status: project.status, updated_at: project.updated_at },
  });
});
