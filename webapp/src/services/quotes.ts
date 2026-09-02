import { all, get, insert, nowIso, run, transaction, update } from '@/db';
import { makeReference } from '@/lib/utils';
import { QUOTE_STATUS_LABELS, QUOTE_TRANSITIONS, type QuoteStatus } from '@/lib/domain';
import { AuthError, type Actor, ValidationError } from '@/lib/authz';
import { likeContains } from '@/lib/sql';
import type { QuoteAttachmentRow, QuoteRow } from '@/lib/types';
import type { QuoteInput } from '@/lib/validation';
import { logActivity, notifyMany } from './audit';
import { MAX_FILES_PER_REQUEST, removeAttachmentsForQuote, storeAttachments, validateUpload } from '@/lib/uploads';

const QUOTE_SELECT = `
  SELECT
    q.id, q.reference, q.contact_name, q.contact_email, q.phone, q.organisation,
    q.service_key, s.title AS service_title,
    q.source_language, q.target_language, q.project_context, q.word_count, q.deadline,
    q.status, q.review_notes, h.name AS handled_by_name, q.created_at, q.updated_at,
    (SELECT COUNT(1) FROM quote_attachments qa WHERE qa.quote_id = q.id) AS attachment_count
  FROM quote_requests q
  LEFT JOIN services s ON s.key = q.service_key
  LEFT JOIN users h ON h.id = q.handled_by
`;

export type QuoteFilters = { status?: QuoteStatus; search?: string; limit?: number };

export function listQuotes(_actor: Actor, filters: QuoteFilters = {}): QuoteRow[] {
  const where: string[] = ['1 = 1'];
  const params: Array<string | number> = [];
  if (filters.status) {
    where.push('q.status = ?');
    params.push(filters.status);
  }
  if (filters.search) {
    where.push(
      `(q.reference LIKE ? ESCAPE '\\' OR q.contact_name LIKE ? ESCAPE '\\' OR q.contact_email LIKE ? ESCAPE '\\' OR q.organisation LIKE ? ESCAPE '\\')`,
    );
    const needle = likeContains(filters.search);
    params.push(needle, needle, needle, needle);
  }
  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 250);
  params.push(limit);
  return all<QuoteRow>(
    `${QUOTE_SELECT}
     WHERE ${where.join(' AND ')}
     ORDER BY CASE q.status WHEN 'new' THEN 0 WHEN 'under_review' THEN 1 WHEN 'quoted' THEN 2 ELSE 3 END,
              q.created_at DESC
     LIMIT ?`,
    params,
  );
}

export function getQuote(quoteId: number): QuoteRow {
  const row = get<QuoteRow>(`${QUOTE_SELECT} WHERE q.id = ?`, [quoteId]);
  if (!row) throw new ValidationError('That quote request could not be found.');
  return row;
}

export function quoteAttachments(quoteId: number): QuoteAttachmentRow[] {
  return all<QuoteAttachmentRow>(
    `SELECT id, quote_id, filename, stored_name, mime_type, size_bytes, sha256, created_at
       FROM quote_attachments WHERE quote_id = ? ORDER BY id`,
    [quoteId],
  );
}

export function findAttachment(attachmentId: number): { attachment: QuoteAttachmentRow; quote: QuoteRow } {
  const attachment = get<QuoteAttachmentRow>(
    `SELECT id, quote_id, filename, stored_name, mime_type, size_bytes, sha256, created_at
       FROM quote_attachments WHERE id = ?`,
    [attachmentId],
  );
  if (!attachment) throw new ValidationError('That attachment does not exist.');
  return { attachment, quote: getQuote(attachment.quote_id) };
}

/**
 * Attachment access: staff may read any attachment; an authenticated client may read only
 * files on a quote they personally submitted. Anonymous callers never get here.
 */
export function assertCanReadAttachment(actor: Actor, quote: QuoteRow): void {
  if (actor.role === 'admin' || actor.role === 'translator' || actor.role === 'interpreter') return;
  const owns = get<{ hit: number }>(
    `SELECT 1 AS hit FROM quote_requests WHERE id = ? AND submitted_by = ?`,
    [quote.id, actor.id],
  );
  if (!owns) throw new AuthError(403, 'That attachment belongs to another requester.');
}

export type StoredFile = { id: number; filename: string; size_bytes: number };

/**
 * Creates the request and stores its documents together.
 *
 * Files are validated before anything is written; if a write fails after the row exists,
 * the row and any already-written files are rolled back so the queue never shows a request
 * with half its attachments.
 */
export async function createQuoteRequest(
  input: QuoteInput,
  files: File[],
  actor: Actor | null,
): Promise<{ quote: QuoteRow; attachments: StoredFile[] }> {
  files.forEach(validateUpload);
  if (files.length > MAX_FILES_PER_REQUEST) {
    throw new ValidationError(`A maximum of ${MAX_FILES_PER_REQUEST} files can be attached.`, {
      attachments: `A maximum of ${MAX_FILES_PER_REQUEST} files can be attached.`,
    });
  }

  const timestamp = nowIso();
  const reference = makeReference('Q');

  const quoteId = transaction(() => {
    const id = insert(
      `INSERT INTO quote_requests (
         reference, contact_name, contact_email, phone, organisation, service_key,
         source_language, target_language, project_context, word_count, deadline,
         status, review_notes, submitted_by, handled_by, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', NULL, ?, NULL, ?, ?)`,
      [
        reference,
        input.contactName,
        input.contactEmail.toLowerCase(),
        input.phone ?? null,
        input.organisation ?? null,
        input.serviceKey,
        input.sourceLanguage,
        input.targetLanguage,
        input.projectContext,
        input.wordCount ?? null,
        input.deadline ?? null,
        actor?.id ?? null,
        timestamp,
        timestamp,
      ],
    );

    logActivity({
      actorId: actor?.id ?? null,
      entity: 'quote',
      entityId: id,
      action: 'created',
      detail: `Inbound request ${reference} (${input.sourceLanguage} → ${input.targetLanguage}, ${files.length} file(s)).`,
    });

    return id;
  });

  let attachments: StoredFile[] = [];
  try {
    attachments = await storeAttachments(quoteId, files);
  } catch (error) {
    removeAttachmentsForQuote(quoteId);
    run('DELETE FROM quote_requests WHERE id = ?', [quoteId]);
    throw error;
  }

  const admins = all<{ id: number }>(`SELECT id FROM users WHERE role = 'admin' AND is_active = 1`);
  notifyMany(
    admins.map((row) => row.id),
    {
      kind: 'quote',
      title: 'New quote request',
      body: `${input.organisation ?? input.contactName} — ${input.sourceLanguage.toUpperCase()} → ${input.targetLanguage.toUpperCase()}`,
      link: '/app/quotes',
    },
    actor?.id ?? null,
  );

  return { quote: getQuote(quoteId), attachments };
}

export function updateQuoteStatus(
  actor: Actor,
  quoteId: number,
  next: QuoteStatus,
  reviewNotes?: string | null,
): QuoteRow {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can triage quote requests.');

  return transaction(() => {
    const current = getQuote(quoteId);
    const permitted = QUOTE_TRANSITIONS[current.status] ?? [];
    if (current.status === next) return current;
    if (!permitted.includes(next)) {
      throw new ValidationError(
        `A ${QUOTE_STATUS_LABELS[current.status].toLowerCase()} request cannot become ${QUOTE_STATUS_LABELS[next].toLowerCase()}.`,
        { status: `Allowed next: ${permitted.map((s) => QUOTE_STATUS_LABELS[s]).join(', ') || 'none'}.` },
      );
    }

    update(
      `UPDATE quote_requests SET status = ?, review_notes = COALESCE(?, review_notes), handled_by = ?, updated_at = ? WHERE id = ?`,
      [next, reviewNotes ?? null, actor.id, nowIso(), quoteId],
    );

    logActivity({
      actorId: actor.id,
      entity: 'quote',
      entityId: quoteId,
      action: 'status_changed',
      detail: `${current.reference}: ${QUOTE_STATUS_LABELS[current.status]} → ${QUOTE_STATUS_LABELS[next]}${reviewNotes ? ` — ${reviewNotes}` : ''}`,
    });

    notifyMany(
      [current.contact_email ? get<{ id: number }>(`SELECT id FROM users WHERE lower(email) = ?`, [current.contact_email.toLowerCase()])?.id : null],
      {
        kind: 'quote',
        title: `Your request ${current.reference} is now ${QUOTE_STATUS_LABELS[next].toLowerCase()}`,
        body: reviewNotes ?? null,
        link: '/app/quotes',
      },
      actor.id,
    );

    return getQuote(quoteId);
  });
}

export function quoteStatusCounts(): Array<{ status: QuoteStatus; count: number }> {
  return all<{ status: QuoteStatus; count: number }>(
    `SELECT status, COUNT(1) AS count FROM quote_requests GROUP BY status ORDER BY COUNT(1) DESC`,
  );
}
