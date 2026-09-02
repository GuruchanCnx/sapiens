import Link from 'next/link';
import { requireStaff } from '@/lib/authz';
import { listQuotes, quoteStatusCounts } from '@/services/quotes';
import { QUOTE_STATUS_LABELS, QUOTE_TRANSITIONS, type QuoteStatus } from '@/lib/domain';
import { ActionForm } from '@/components/ActionForm';
import { setQuoteStatusAction } from '../actions';
import { EmptyState, LanguagePair, PageHead, QuoteBadge } from '@/components/ui';
import { formatDay } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const actor = await requireStaff();
  const params = await searchParams;
  const status = QUOTE_STATUS_LABELS[params.status as QuoteStatus] ? (params.status as QuoteStatus) : undefined;

  const quotes = listQuotes(actor, { status, search: params.q });
  const counts = quoteStatusCounts();

  return (
    <>
      <PageHead
        title="Quote inbox"
        description={
          actor.role === 'admin'
            ? 'Everything that arrives through the public form, including source documents. Triage moves a request forward and notifies the requester if they have an account.'
            : 'Read-only for staff: quote handling sits with the administrators.'
        }
        actions={<span className="badge badge--info">{counts.find((row) => row.status === 'new')?.count ?? 0} new</span>}
      />

      <div className="row" style={{ gap: '0.35rem' }}>
        <Link className={`badge ${!status ? 'badge--navy' : ''}`} href="/app/quotes">
          All
        </Link>
        {(Object.keys(QUOTE_STATUS_LABELS) as QuoteStatus[]).map((option) => {
          const count = counts.find((row) => row.status === option)?.count ?? 0;
          return (
            <Link key={option} className={`badge ${status === option ? 'badge--info' : ''}`} href={`/app/quotes?status=${option}`}>
              {QUOTE_STATUS_LABELS[option]}
              {count > 0 ? ` · ${count}` : ''}
            </Link>
          );
        })}
      </div>

      <div className="panel">
        <div className="panel__body">
          <form className="filters" method="GET" action="/app/quotes">
            <div className="field">
              <label htmlFor="q">Search</label>
              <input id="q" name="q" className="input" placeholder="Reference, name, email or organisation" defaultValue={params.q ?? ''} maxLength={80} />
            </div>
            <div className="field">
              <label htmlFor="status">Status</label>
              <select id="status" name="status" className="select" defaultValue={status ?? ''}>
                <option value="">Any status</option>
                {(Object.keys(QUOTE_STATUS_LABELS) as QuoteStatus[]).map((option) => (
                  <option key={option} value={option}>
                    {QUOTE_STATUS_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn btn--ghost btn--sm" type="submit">
              Apply
            </button>
            {params.q || params.status ? (
              <Link className="btn btn--ghost btn--sm" href="/app/quotes">
                Clear
              </Link>
            ) : null}
            <span className="tiny muted" style={{ marginLeft: 'auto' }}>
              {quotes.length} request{quotes.length === 1 ? '' : 's'}
            </span>
          </form>
        </div>
      </div>

      <div className="table-shell">
        {quotes.length === 0 ? (
          <EmptyState title="Nothing in the queue" body="Requests submitted through /quote land here within the same second." />
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Pair</th>
                <th scope="col">Volume</th>
                <th scope="col">Needed by</th>
                <th scope="col">Status</th>
                <th scope="col">Handler</th>
                {actor.role === 'admin' ? <th scope="col" className="num">Triage</th> : null}
              </tr>
            </thead>
            <tbody>
              {quotes.map((quote) => {
                const options = actor.role === 'admin' ? (QUOTE_TRANSITIONS[quote.status] ?? []) : [];
                return (
                  <tr key={quote.id}>
                    <td>
                      <Link className="cell-title mono" href={`/app/quotes/${quote.id}`}>
                        {quote.reference}
                      </Link>
                      <div className="cell-sub">
                        {quote.contact_name} · {quote.organisation ?? 'no organisation'}
                      </div>
                      <div className="cell-sub tiny">
                        {quote.service_title ?? quote.service_key} · {(quote.attachment_count ?? 0) > 0 ? `${quote.attachment_count} file(s)` : 'no documents'}
                      </div>
                    </td>
                    <td>
                      <LanguagePair source={quote.source_language} target={quote.target_language} />
                    </td>
                    <td className="num">{quote.word_count ? quote.word_count.toLocaleString('en') : '—'}</td>
                    <td className="nowrap">{quote.deadline ? formatDay(quote.deadline) : 'flexible'}</td>
                    <td>
                      <QuoteBadge status={quote.status} />
                    </td>
                    <td className="small">{quote.handled_by_name ?? <span className="muted">unassigned</span>}</td>
                    {actor.role === 'admin' ? (
                      <td className="num">
                        {options.length === 0 ? (
                          <span className="tiny muted">closed</span>
                        ) : (
                          <div className="row" style={{ gap: '0.3rem', justifyContent: 'flex-end' }}>
                            {options.slice(0, 2).map((option) => (
                              <ActionForm
                                key={option}
                                action={setQuoteStatusAction}
                                submitLabel={QUOTE_STATUS_LABELS[option]}
                                submitClassName={
                                  option === 'declined' || option === 'withdrawn'
                                    ? 'btn btn--danger btn--sm'
                                    : 'btn btn--ghost btn--sm'
                                }
                                showResult={false}
                              >
                                <input type="hidden" name="quoteId" value={quote.id} />
                                <input type="hidden" name="status" value={option} />
                              </ActionForm>
                            ))}
                          </div>
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {actor.role === 'admin' ? (
        <p className="tiny muted">
          Attachments are stored for the demonstration on this host only. In production they belong in private object
          storage with signed links, scanning and a retention job — see the hardening list in <code>README.md</code>.
        </p>
      ) : null}
    </>
  );
}
