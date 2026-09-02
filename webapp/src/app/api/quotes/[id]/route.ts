import { json, numberParam, route } from '@/lib/api';
import { requireStaff } from '@/lib/authz';
import { getQuote, quoteAttachments } from '@/services/quotes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/quotes/:id — full request with attachment metadata (staff only).
 *
 * Contact details are returned in full because a coordinator has to reply to them; access
 * to this endpoint is the control, not field masking.
 */
export const GET = route(async (request, { params }) => {
  await requireStaff();
  const id = numberParam(params, 'id')!;
  const quote = getQuote(id);
  const attachments = quoteAttachments(id).map((file) => ({
    id: file.id,
    filename: file.filename,
    mime_type: file.mime_type,
    size_bytes: file.size_bytes,
    sha256: file.sha256,
    download: `/api/attachments/${file.id}`,
  }));

  return json({ ok: true, quote, attachments });
});
