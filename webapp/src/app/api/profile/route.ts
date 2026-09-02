import { json, parseJson, parseWith, route } from '@/lib/api';
import { requireUser } from '@/lib/authz';
import { profileSchema } from '@/lib/validation';
import { profileFor, updateProfile } from '@/services/people';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/profile — the caller's own account, including language preferences. */
export const GET = route(async () => {
  const actor = await requireUser();
  return json({ ok: true, profile: profileFor(actor) });
});

/** PATCH /api/profile — update contact details and preferred working languages. */
export const PATCH = route(async (request) => {
  const actor = await requireUser();
  const input = await parseWith(profileSchema, await parseJson(request));
  return json({ ok: true, profile: updateProfile(actor, input) });
});
