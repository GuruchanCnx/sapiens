import { json, parseMultipart, parseWith, booleanParam, route, stringParam } from '@/lib/api';
import { quoteSchema } from '@/lib/validation';
import { createQuoteRequest, listQuotes, quoteStatusCounts } from '@/services/quotes';
import { requireStaff, requireUser } from '@/lib/authz';
import { QUOTE_STATUSES, type QuoteStatus } from '@/lib/domain';
import type { Actor } from '@/lib/authz';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/quotes — public quote submission, multipart with up to five documents.
 *
 * An authenticated caller is linked to the request so it also shows up in their workspace;
 * anonymous callers are accepted, because that is the whole point of the public form.
 */
export const POST = route(async (request) => {
  const { values, files } = await parseMultipart(request);
  const input = await parseWith(quoteSchema, values);

  // A signed-in submitter is linked to the request; anonymous submissions are still accepted.
  const actor: Actor | null = await requireUser().catch(() => null);

  const { quote, attachments } = await createQuoteRequest(input, files, actor);

  return json(
    {
      ok: true,
      reference: quote.reference,
      id: quote.id,
      status: quote.status,
      attachments: attachments.length,
      files: attachments.map((file) => ({ id: file.id, filename: file.filename, size: file.size_bytes })),
      receipt: `/quote?ref=${quote.reference}`,
    },
    { status: 201 },
  );
});

/** GET /api/quotes — the coordinator inbox. Staff only. */
export const GET = route(async (request) => {
  const actor = await requireStaff();
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const status = stringParam(query, 'status') as QuoteStatus | undefined;
  if (status && !QUOTE_STATUSES.includes(status)) {
    return json({ ok: false, error: `Unknown status "${status}".`, fields: { status: `Allowed: ${QUOTE_STATUSES.join(', ')}` } }, { status: 400 });
  }
  const items = listQuotes(actor, { status, search: stringParam(query, 'q') });
  return json({
    ok: true,
    count: items.length,
    pipeline: quoteStatusCounts(),
    includeContext: booleanParam(query, 'context'),
    items: items.map((item) => ({
      id: item.id,
      reference: item.reference,
      contact: { name: item.contact_name, email: item.contact_email, phone: item.phone, organisation: item.organisation },
      service: item.service_key,
      pair: `${item.source_language} → ${item.target_language}`,
      word_count: item.word_count,
      deadline: item.deadline,
      status: item.status,
      handled_by: item.handled_by_name,
      attachments: item.attachment_count ?? 0,
      created_at: item.created_at,
      ...(booleanParam(query, 'context') ? { project_context: item.project_context, review_notes: item.review_notes } : {}),
    })),
  });
});
