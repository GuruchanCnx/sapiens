import Link from 'next/link';
import { requireUser } from '@/lib/authz';
import { dashboardFor } from '@/services/workspace';
import { EmptyState, LanguagePair, Metric, Panel, ProjectBadge, PageHead } from '@/components/ui';
import { formatDateTime, formatDay, relativeTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function WorkspaceHome() {
  const actor = await requireUser();
  const data = dashboardFor(actor);

  return (
    <>
      <PageHead
        title={`Good day, ${actor.name.split(' ')[0]}`}
        description={
          actor.role === 'client'
            ? 'Everything below is limited to the projects raised for your organisation.'
            : actor.role === 'admin'
              ? 'Queue-wide view: workflow load, deadlines, the quote inbox and the activity trail.'
              : 'Your open work, the dates you are booked on, and what has moved on your projects.'
        }
        actions={
          actor.role === 'admin' ? (
            <>
              <Link className="btn btn--ghost btn--sm" href="/app/projects/new">
                New project
              </Link>
              <Link className="btn btn--primary btn--sm" href="/app/quotes">
                Quote inbox
              </Link>
            </>
          ) : (
            <Link className="btn btn--ghost btn--sm" href="/app/assignments">
              My work
            </Link>
          )
        }
      />

      <section className="metrics" aria-label="Key numbers">
        {data.metrics.map((metric) => (
          <Metric key={metric.key} label={metric.label} value={metric.value} hint={metric.hint} tone={metric.tone} />
        ))}
      </section>

      <div className="split split--wide-left">
        <div className="stack">
          {actor.role === 'client' ? null : (
            <Panel
              title={actor.role === 'admin' ? 'Work needing a decision' : 'Your open assignments'}
              action={
                <Link className="btn btn--ghost btn--sm" href="/app/assignments">
                  All
                </Link>
              }
              flush
            >
              {data.myWork.length === 0 ? (
                <EmptyState
                  title="Nothing waiting"
                  body={
                    actor.role === 'admin'
                      ? 'No offers are pending, in progress or awaiting review right now.'
                      : 'You have no open offers or in-flight work. New offers appear here and in your notifications.'
                  }
                />
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Project</th>
                      <th scope="col">Role</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="num">
                        Due
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.myWork.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <Link className="cell-title" href={`/app/projects/${row.id}`}>
                            {row.project_code}
                          </Link>
                          <div className="cell-sub">{row.project_title}</div>
                        </td>
                        <td>{row.discipline}</td>
                        <td>
                          <span className={`badge badge--${row.status === 'pending' ? 'warn' : 'info'}`}>
                            {row.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="num nowrap">{formatDay(row.due)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
          )}

          <Panel
            title="Deadlines in the next two weeks"
            action={
              <Link className="btn btn--ghost btn--sm" href="/app/projects?due=soon">
                Filter
              </Link>
            }
            flush
          >
            {data.dueSoon.length === 0 ? (
              <EmptyState title="No dates at risk" body="Nothing is due within the next fourteen days." />
            ) : (
              <ul className="feed">
                {data.dueSoon.map((row) => (
                  <li key={row.id}>
                    <span className="feed__icon" aria-hidden>
                      !
                    </span>
                    <span>
                      <Link href={`/app/projects/${row.id}`} className="bold">
                        {row.code}
                      </Link>{' '}
                      — {row.title}
                      <div className="feed__time">
                        Due {formatDay(row.due_date)} ({relativeTime(`${row.due_date}T23:59:59`)}) · {row.priority}{' '}
                        · <ProjectBadge status={row.status} />
                      </div>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Upcoming events" flush>
            {data.upcoming.length === 0 ? (
              <EmptyState title="Nothing scheduled" body="Conferences, booth duty and kick-off calls appear here." />
            ) : (
              <ul className="feed">
                {data.upcoming.map((event) => (
                  <li key={event.id}>
                    <span className="feed__icon" aria-hidden>
                      ◆
                    </span>
                    <span>
                      <span className="bold">{event.title}</span>
                      <div className="feed__time">
                        {formatDateTime(event.starts_at)} · {event.venue} · {event.mode.replace(/_/g, ' ')} ·{' '}
                        {event.status}
                      </div>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <aside className="stack">
          <Panel title="Workflow distribution" flush>
            <div className="stack" style={{ gap: '0.5rem' }}>
              {data.statuses.length === 0 ? (
                <p className="empty">No projects yet.</p>
              ) : (
                data.statuses.map((row) => {
                  const max = Math.max(...data.statuses.map((item) => Number(item.count)));
                  return (
                    <div className="bar" key={row.status}>
                      <span className="muted">{row.status.replace(/_/g, ' ')}</span>
                      <span className="bar__track">
                        <span
                          className="bar__fill"
                          style={{ width: `${Math.round((Number(row.count) / Math.max(max, 1)) * 100)}%` }}
                        />
                      </span>
                      <span className="num bold">{row.count}</span>
                    </div>
                  );
                })
              )}
            </div>
          </Panel>

          {actor.role === 'admin' ? (
            <Panel title="Quote pipeline" action={<Link className="btn btn--ghost btn--sm" href="/app/quotes">Inbox</Link>}>
              {data.quotePipeline.length === 0 ? (
                <p className="muted small" style={{ margin: 0 }}>
                  No requests recorded.
                </p>
              ) : (
                <ul className="list-plain">
                  {data.quotePipeline.map((row) => (
                    <li key={row.status}>
                      <span>
                        <code className="tiny">{row.status}</code> · {row.count}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ) : null}

          <Panel title="Activity" flush>
            {data.activity.length === 0 ? (
              <EmptyState title="Quiet so far" body="Status changes and submissions are logged here." />
            ) : (
              <ul className="feed">
                {data.activity.slice(0, 8).map((row) => (
                  <li key={row.id}>
                    <span className="feed__icon" aria-hidden>
                      •
                    </span>
                    <span>
                      <span className="bold">{row.actor_name ?? 'System'}</span> {row.action.replace(/_/g, ' ')}
                      {row.detail ? <div className="feed__time">{row.detail}</div> : null}
                      <div className="feed__time">{relativeTime(row.created_at)}</div>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
