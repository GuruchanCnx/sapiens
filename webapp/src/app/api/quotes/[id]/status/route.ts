import { json, numberParam, parseJson, parseWith, route } from '@/lib/api';
import { requireAdmin } from '@/lib/authz';
import { quoteStatusSchema } from '@/lib/validation';
import { updateQuoteStatus } from '@/services/quotes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * PATCH /api/quotes/:id/status — triage a request.
 *
 * Transitions are enforced by the service: new → under_review → quoted → accepted/declined,
 * with withdrawal allowed until someone has answered.
 */
export const PATCH = route(async (request, { params }) => {
  const actor = await requireAdmin();
  const id = numberParam(params, 'id')!;
  const body = await parseWith(quoteStatusSchema, await parseJson(request));
  const quote = updateQuoteStatus(actor, id, body.status, body.reviewNotes ?? null);
  return json({ ok: true, id: quote.id, reference: quote.reference, status: quote.status });
});
