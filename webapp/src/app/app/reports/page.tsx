import Link from 'next/link';
import { requireStaff } from '@/lib/authz';
import { operationalReport } from '@/services/workspace';
import { EmptyState, PageHead, Panel, barWidth } from '@/components/ui';
import { formatDay } from '@/lib/utils';
import { QUOTE_STATUS_LABELS, type QuoteStatus } from '@/lib/domain';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const actor = await requireStaff();
  const report = operationalReport(actor);

  const maxMonthly = Math.max(1, ...report.monthly.flatMap((row) => [Number(row.opened), Number(row.delivered)]));
  const maxPair = Math.max(1, ...report.byPair.map((row) => Number(row.total)));
  const maxLoad = Math.max(1, ...report.load.map((row) => Number(row.booked_hours)));
  const totalCapacity = report.capacity.reduce((sum, row) => sum + Number(row.declared), 0);

  return (
    <>
      <PageHead
        title="Operations report"
        description="Workflow load, throughput and response behaviour for the delivery team."
        actions={<span className="badge tiny">generated {new Date(report.generatedAt).toLocaleString('en-GB')}</span>}
      />

      <div className="notice notice--warn">
        <span>
          <strong>This is not financial reporting.</strong> The figures below are counts of work and time taken from
          the operations record — there are no rates, invoices or margins in this dataset, and nothing here should be
          read as revenue. Financial statements need an accounting source, which this application deliberately does not
          provide.
        </span>
      </div>

      <section className="metrics" aria-label="Totals">
        <div className="metric">
          <div className="metric__label">Projects opened</div>
          <div className="metric__value">{report.totals.projects}</div>
          <div className="metric__hint">across the last {report.monthly.length} months of activity</div>
        </div>
        <div className="metric" data-tone={report.totals.lateDeliveries > 0 ? 'warn' : 'ok'}>
          <div className="metric__label">Delivered</div>
          <div className="metric__value">{report.totals.delivered}</div>
          <div className="metric__hint">
            {report.totals.lateDeliveries} recorded after the agreed date
          </div>
        </div>
        <div className="metric" data-tone={report.totals.onTime === null ? 'neutral' : report.totals.onTime >= 90 ? 'ok' : 'warn'}>
          <div className="metric__label">On-time rate</div>
          <div className="metric__value">{report.totals.onTime === null ? '—' : `${report.totals.onTime}%`}</div>
          <div className="metric__hint">measured when a project is marked delivered</div>
        </div>
        <div className="metric">
          <div className="metric__label">Quote responsiveness</div>
          <div className="metric__value">
            {report.totals.quoteResponsiveness === null ? '—' : `${report.totals.quoteResponsiveness}%`}
          </div>
          <div className="metric__hint">requests that reached “quoted” or further</div>
        </div>
        <div className="metric">
          <div className="metric__label">Enquiries converted</div>
          <div className="metric__value">
            {report.totals.quoteConversion === null ? '—' : `${report.totals.quoteConversion}%`}
          </div>
          <div className="metric__hint">
            {report.totals.quotes} requests received · only the workflow outcome, not their value
          </div>
        </div>
      </section>

      <div className="split">
        <Panel title="Monthly volume">
          {report.monthly.length === 0 ? (
            <EmptyState title="No activity yet" body="Open a project and this table starts filling in." />
          ) : (
            <table>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col" className="num">
                    Opened
                  </th>
                  <th scope="col" className="num">
                    Delivered
                  </th>
                  <th scope="col">Share delivered</th>
                </tr>
              </thead>
              <tbody>
                {report.monthly.map((row) => (
                  <tr key={row.month}>
                    <td className="mono">{row.month}</td>
                    <td className="num">{row.opened}</td>
                    <td className="num">{row.delivered}</td>
                    <td>
                      <span className="bar__track" style={{ display: 'block' }}>
                        <span className="bar__fill bar__fill--ok" style={{ width: barWidth(Number(row.delivered), maxMonthly) }} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="By service line">
          <div className="bars">
            {report.byService.map((row) => (
              <div className="bar" key={row.service}>
                <span className="muted" title={row.title}>
                  {String(row.title ?? row.service).split(' ').slice(0, 2).join(' ')}
                </span>
                <span className="bar__track">
                  <span className="bar__fill" style={{ width: barWidth(Number(row.total), Math.max(...report.byService.map((item) => Number(item.total)))) }} />
                </span>
                <span className="num bold">
                  {row.delivered}/{row.total}
                </span>
              </div>
            ))}
          </div>
          <p className="tiny muted" style={{ margin: '0.75rem 0 0' }}>
            delivered / total
          </p>
        </Panel>
      </div>

      <div className="split">
        <Panel title="Language pairs in flight">
          {report.byPair.length === 0 ? (
            <EmptyState title="Nothing requested yet" body="Pair demand comes from open and historical projects." />
          ) : (
            <div className="bars">
              {report.byPair.map((row) => (
                <div className="bar" key={row.pair}>
                  <span className="muted mono tiny">{row.pair}</span>
                  <span className="bar__track">
                    <span className="bar__fill" style={{ width: barWidth(Number(row.total), maxPair) }} />
                  </span>
                  <span className="num bold">{row.active}</span>
                </div>
              ))}
            </div>
          )}
          <p className="tiny muted" style={{ margin: '0.75rem 0 0' }}>
            open now, out of all recorded work for that pair
          </p>
        </Panel>

        <Panel title="Roster load" flush>
          <table>
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Open</th>
                <th scope="col" className="num">
                  Booked h
                </th>
                <th scope="col" className="num">
                  Approved
                </th>
              </tr>
            </thead>
            <tbody>
              {report.load.map((row) => (
                <tr key={row.user_id}>
                  <td>
                    <span className="cell-title">{row.name}</span>
                    <div className="cell-sub">{row.role}</div>
                  </td>
                  <td>{row.open_assignments}</td>
                  <td className="num">
                    <span className="bar__track" style={{ display: 'inline-block', width: '70px', verticalAlign: 'middle', marginRight: '0.4rem' }}>
                      <span
                        className={`bar__fill ${Number(row.booked_hours) > 30 ? 'bar__fill--warn' : ''}`}
                        style={{ width: barWidth(Number(row.booked_hours), maxLoad) }}
                      />
                    </span>
                    {Number(row.booked_hours)}
                  </td>
                  <td className="num">{row.approved}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--line)' }}>
            <p className="tiny muted" style={{ margin: 0 }}>
              {totalCapacity}h declared available across the coming days ·{' '}
              <Link href="/app/availability">availability board</Link>
            </p>
          </div>
        </Panel>
      </div>

      <div className="split">
        <Panel title="Declared capacity, next days">
          {report.capacity.length === 0 ? (
            <EmptyState title="No future availability" body="Nobody has declared days ahead of today." />
          ) : (
            <div className="bars">
              {report.capacity.map((row) => (
                <div className="bar" key={row.day}>
                  <span className="muted">{formatDay(row.day)}</span>
                  <span className="bar__track">
                    <span className="bar__fill bar__fill--ok" style={{ width: barWidth(Number(row.declared), Math.max(...report.capacity.map((item) => Number(item.declared)))) }} />
                  </span>
                  <span className="num bold">{Number(row.declared)}h</span>
                </div>
              ))}
            </div>
          )}
          <p className="tiny muted" style={{ margin: '0.75rem 0 0' }}>
            hours declared by the whole roster, per day
          </p>
        </Panel>

        <Panel title="Quote funnel">
          {report.quoteFunnel.length === 0 ? (
            <EmptyState title="Empty queue" body="No quote requests recorded." />
          ) : (
            <table>
              <thead>
                <tr>
                  <th scope="col">Stage</th>
                  <th scope="col" className="num">
                    Requests
                  </th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(QUOTE_STATUS_LABELS) as QuoteStatus[]).map((stage) => {
                  const row = report.quoteFunnel.find((item) => item.status === stage);
                  return (
                    <tr key={stage}>
                      <td>{QUOTE_STATUS_LABELS[stage]}</td>
                      <td className="num">{row?.count ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="tiny muted" style={{ margin: '0.75rem 0 0' }}>
            stage counts only — this report intentionally has no prices, so it cannot be mistaken for a sales report.
          </p>
        </Panel>
      </div>
    </>
  );
}
