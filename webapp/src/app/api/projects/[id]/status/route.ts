import { json, numberParam, parseJson, parseWith, route } from '@/lib/api';
import { requireAdmin } from '@/lib/authz';
import { projectStatusSchema } from '@/lib/validation';
import { changeProjectStatus } from '@/services/projects';
import { PROJECT_TRANSITIONS } from '@/lib/domain';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * PATCH /api/projects/:id/status — advance the workflow.
 *
 * Illegal moves are refused with the set of allowed next states, so an API client can
 * recover without reading the UI.
 */
export const PATCH = route(async (request, { params }) => {
  const actor = await requireAdmin();
  const id = numberParam(params, 'id')!;
  const body = await parseWith(projectStatusSchema, await parseJson(request));
  const project = changeProjectStatus(actor, id, body.status, body.note ?? null);

  return json({
    ok: true,
    project: { id: project.id, code: project.code, status: project.status, on_time: project.on_time },
    allowedNext: PROJECT_TRANSITIONS[project.status] ?? [],
  });
});
