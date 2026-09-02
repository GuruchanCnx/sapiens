import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/authz';
import { getQuote, quoteAttachments } from '@/services/quotes';
import { QUOTE_STATUS_LABELS, QUOTE_TRANSITIONS } from '@/lib/domain';
import { ActionForm } from '@/components/ActionForm';
import { openProjectFromQuoteAction, setQuoteStatusAction } from '../../actions';
import { EmptyState, LanguagePair, PageHead, Panel, QuoteBadge } from '@/components/ui';
import { formatDateTime, formatDay, humanSize } from '@/lib/utils';
import { get } from '@/db';

export const dynamic = 'force-dynamic';

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const quoteId = Number(id);
  if (!Number.isInteger(quoteId) || quoteId <= 0) notFound();

  const actor = await requireStaff();
  let quote;
  try {
    quote = getQuote(quoteId);
  } catch {
    notFound();
  }

  const attachments = quoteAttachments(quoteId);
  const transitions = actor.role === 'admin' ? (QUOTE_TRANSITIONS[quote.status] ?? []) : [];
  const existingProject = get<{ id: number; code: string; status: string }>(
    `SELECT id, code, status FROM projects WHERE instructions LIKE ? ORDER BY id DESC LIMIT 1`,
    [`Opened from ${quote.reference}.%`],
  );
  const linkedClient = get<{ id: number; name: string }>(
    `SELECT id, name FROM users WHERE lower(email) = ?`,
    [quote.contact_email.toLowerCase()],
  );

  return (
    <>
      <nav className="tiny muted" aria-label="Breadcrumb">
        <Link href="/app/quotes">Quote inbox</Link> / <span className="mono">{quote.reference}</span>
      </nav>

      <PageHead
        title={quote.organisation ?? quote.contact_name}
        description={`${quote.service_title ?? quote.service_key} · received ${formatDateTime(quote.created_at)}`}
        actions={<QuoteBadge status={quote.status} />}
      />

      <div className="split split--wide-left">
        <div className="stack">
          <Panel title="Request">
            <dl className="dl">
              <div>
                <dt>Language pair</dt>
                <dd>
                  <LanguagePair source={quote.source_language} target={quote.target_language} />
                </dd>
              </div>
              <div>
                <dt>Volume</dt>
                <dd>{quote.word_count ? `${quote.word_count.toLocaleString('en')} words` : 'not stated'}</dd>
              </div>
              <div>
                <dt>Needed by</dt>
                <dd>{quote.deadline ? formatDay(quote.deadline) : 'flexible'}</dd>
              </div>
              <div>
                <dt>Contact</dt>
                <dd>
                  {quote.contact_name}
                  <br />
                  <a href={`mailto:${quote.contact_email}`} className="small">
                    {quote.contact_email}
                  </a>
                  {quote.phone ? (
                    <>
                      <br />
                      <a href={`tel:${quote.phone.replace(/[^\d+]/g, '')}`} className="small">
                        {quote.phone}
                      </a>
                    </>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Account on file</dt>
                <dd>
                  {linkedClient ? (
                    <>
                      {linkedClient.name}{' '}
                      <Link className="tiny" href={`/app/quotes?q=${encodeURIComponent(quote.contact_email)}`}>
                        see their requests
                      </Link>
                    </>
                  ) : (
                    <span className="muted">no account for this address</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Handled by</dt>
                <dd>{quote.handled_by_name ?? <span className="muted">unassigned</span>}</dd>
              </div>
            </dl>

            <h4 style={{ marginTop: '1.2rem' }}>Project context</h4>
            <p className="small" style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
              {quote.project_context}
            </p>
          </Panel>

          <Panel title={`Source documents · ${attachments.length}`} flush>
            {attachments.length === 0 ? (
              <EmptyState title="No documents attached" body="The estimate will be based on the description and the stated volume." />
            ) : (
              <table>
                <thead>
                  <tr>
                    <th scope="col">File</th>
                    <th scope="col">Type</th>
                    <th scope="col" className="num">
                      Size
                    </th>
                    <th scope="col">Integrity</th>
                    <th scope="col" className="num">
                      Download
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {attachments.map((file) => (
                    <tr key={file.id}>
                      <td className="cell-title">{file.filename}</td>
                      <td className="small muted">{file.mime_type}</td>
                      <td className="num">{humanSize(file.size_bytes)}</td>
                      <td className="tiny mono muted" title={file.sha256}>
                        sha256:{' '}
                        {actor.role === 'admin' ? `${file.sha256.slice(0, 12)}…` : <span className="muted">staff+ only</span>}
                      </td>
                      <td className="num">
                        <a className="btn btn--ghost btn--sm" href={`/api/attachments/${file.id}`}>
                          Retrieve
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--line)' }}>
              <p className="tiny muted" style={{ margin: 0 }}>
                Downloads are authorised per file: an administrator can retrieve any attachment, a client only the files
                on a request they submitted. Nothing is served from a public directory.
              </p>
            </div>
          </Panel>
        </div>

        <aside className="stack">
          {actor.role === 'admin' ? (
            <Panel title="Triage">
              {transitions.length === 0 ? (
                <p className="small muted" style={{ marginBottom: 0 }}>
                  This request is finished — <strong>{QUOTE_STATUS_LABELS[quote.status]}</strong> is a final state.
                </p>
              ) : (
                <ActionForm action={setQuoteStatusAction} submitLabel="Update status">
                  <input type="hidden" name="quoteId" value={quote.id} />
                  <div className="field">
                    <label htmlFor="status">Move to</label>
                    <select id="status" name="status" className="select" defaultValue={transitions[0]}>
                      {transitions.map((option) => (
                        <option key={option} value={option}>
                          {QUOTE_STATUS_LABELS[option]}
                        </option>
                      ))}
                    </select>
                    <small>
                      Only these moves are legal from {QUOTE_STATUS_LABELS[quote.status].toLowerCase()}. Anything else is
                      rejected by the server.
                    </small>
                  </div>
                  <div className="field">
                    <label htmlFor="reviewNotes">Note for the requester</label>
                    <textarea id="reviewNotes" name="reviewNotes" className="textarea" rows={3} maxLength={2000} defaultValue={quote.review_notes ?? ''} />
                  </div>
                </ActionForm>
              )}
            </Panel>
          ) : (
            <div className="card card--muted">
              <h3>Read-only</h3>
              <p className="small muted" style={{ marginBottom: 0 }}>
                You can see what the client asked for and the documents supplied. Quoting and status handling stay with
                the administrators.
              </p>
            </div>
          )}

          {actor.role === 'admin' ? (
            <Panel title="Open as a project">
              {existingProject ? (
                <p className="small" style={{ marginBottom: 0 }}>
                  Already opened as{' '}
                  <Link href={`/app/projects/${existingProject.id}`} className="mono">
                    {existingProject.code}
                  </Link>{' '}
                  (<code>{existingProject.status}</code>).
                </p>
              ) : (
                <>
                  <p className="small muted">
                    Carries the pair, volume, deadline and the context text into a new intake record, and marks this
                    request accepted so the two cannot disagree.
                  </p>
                  <ActionForm action={openProjectFromQuoteAction} submitLabel="Open project from this request">
                    <input type="hidden" name="quoteId" value={quote.id} />
                  </ActionForm>
                </>
              )}
            </Panel>
          ) : null}

          <div className="card">
            <h3>Activity on this request</h3>
            <ul className="list-plain">
              <li>
                <span>
                  Received <strong>{formatDateTime(quote.created_at)}</strong>
                </span>
              </li>
              <li>
                <span>
                  Last change <strong>{formatDateTime(quote.updated_at)}</strong>
                </span>
              </li>
              {quote.review_notes ? (
                <li>
                  <span className="muted">Note: {quote.review_notes.slice(0, 160)}</span>
                </li>
              ) : null}
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}
