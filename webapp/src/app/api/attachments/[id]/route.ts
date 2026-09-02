import fs from 'node:fs';
import { numberParam, route } from '@/lib/api';
import { requireUser } from '@/lib/authz';
import { assertCanReadAttachment, findAttachment } from '@/services/quotes';
import { resolveStoredPath } from '@/lib/uploads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/attachments/:id — streams one stored document.
 *
 * Downloads are authorised per attachment: staff may read any, an authenticated client only
 * the files on a request they submitted. There is no public path to a stored file.
 */
export const GET = route(async (_request, { params }) => {
  const actor = await requireUser();
  const id = numberParam(params, 'id')!;
  const { attachment, quote } = findAttachment(id);
  assertCanReadAttachment(actor, quote);

  const filePath = resolveStoredPath(attachment.stored_name);
  const body = fs.readFileSync(filePath);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': attachment.mime_type,
      'Content-Length': String(attachment.size_bytes),
      'Content-Disposition': `attachment; filename="${attachment.filename.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`,
      // Private: responses must not be cached by shared caches or the browser.
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
