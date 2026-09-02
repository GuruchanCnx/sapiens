import { json, parseJson, parseWith, route } from '@/lib/api';
import { requireUser } from '@/lib/authz';
import { passwordChangeSchema } from '@/lib/validation';
import { changePassword } from '@/services/people';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/profile/password — rotate your own password.
 *
 * Requires the current password, enforces the composition rule, and re-hashes with bcrypt.
 * It cannot be used against another account: there is no user id in the payload.
 */
export const POST = route(async (request) => {
  const actor = await requireUser();
  const input = await parseWith(passwordChangeSchema, await parseJson(request));
  changePassword(actor, input);
  return json({ ok: true, changed: true, note: 'Use the new password at your next sign-in.' });
});
