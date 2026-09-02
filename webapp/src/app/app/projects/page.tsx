import Link from 'next/link';
import { requireUser } from '@/lib/authz';
import { listProjects, projectStatusSummary } from '@/services/projects';
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS, type ProjectStatus } from '@/lib/domain';
import { EmptyState, LanguagePair, PageHead, PriorityBadge, ProjectBadge } from '@/components/ui';
import { daysUntil, formatDay } from '@/lib/utils';
import { all } from '@/db';

export const dynamic = 'force-dynamic';

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; due?: string; mine?: string }>;
}) {
  const actor = await requireUser();
  const params = await searchParams;
  const status = PROJECT_STATUSES.includes(params.status as ProjectStatus) ? (params.status as ProjectStatus) : undefined;
  const overdue = params.due === 'overdue';
  const soon = params.due === 'soon';

  const items = listProjects(actor, {
    status,
    search: params.q,
    overdueOnly: overdue,
    mineOnly: params.mine === '1',
    actorId: actor.id,
    limit: 150,
  });
  const counts = projectStatusSummary(actor);
  const services = all<{ key: string; title: string }>(`SELECT key, title FROM services ORDER BY sort_order`);

  return (
    <>
      <PageHead
        title="Projects"
        description={
          actor.role === 'client'
            ? 'Work raised for your organisation, with the linguists assigned to it.'
            : 'The delivery queue. Sorting is by priority, then the nearest deadline.'
        }
        actions={
          actor.role === 'admin' ? (
            <Link className="btn btn--primary btn--sm" href="/app/projects/new">
              New project
            </Link>
          ) : null
        }
      />

      <div className="row" style={{ gap: '0.35rem' }}>
        <Link className={`badge ${!status && !overdue && !soon ? 'badge--navy' : ''}`} href="/app/projects">
          All
        </Link>
        {counts.map((row) => (
          <Link
            key={row.status}
            className={`badge ${status === row.status ? 'badge--info' : ''}`}
            href={`/app/projects?status=${row.status}`}
          >
            {PROJECT_STATUS_LABELS[row.status]} · {row.count}
          </Link>
        ))}
        <Link className={`badge ${overdue ? 'badge--bad' : ''}`} href="/app/projects?due=overdue">
          Past due
        </Link>
        {actor.role !== 'client' ? (
          <Link className={`badge ${params.mine === '1' ? 'badge--info' : ''}`} href="/app/projects?mine=1">
            Assigned to me
          </Link>
        ) : null}
      </div>

      <div className="panel">
        <div className="panel__body">
          <form className="filters" method="GET" action="/app/projects">
            <div className="field">
              <label htmlFor="q">Search</label>
              <input
                id="q"
                name="q"
                className="input"
                placeholder="Title, code or client"
                defaultValue={params.q ?? ''}
                maxLength={80}
              />
            </div>
            <div className="field">
              <label htmlFor="status">Status</label>
              <select id="status" name="status" className="select" defaultValue={status ?? ''}>
                <option value="">Any status</option>
                {PROJECT_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {PROJECT_STATUS_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="due">Deadline</label>
              <select id="due" name="due" className="select" defaultValue={params.due ?? ''}>
                <option value="">Any date</option>
                <option value="soon">Due within 14 days</option>
                <option value="overdue">Past due</option>
              </select>
            </div>
            <input type="hidden" name="mine" value={params.mine === '1' ? '1' : ''} />
            <button className="btn btn--ghost btn--sm" type="submit">
              Apply
            </button>
            {params.q || params.status || params.due || params.mine === '1' ? (
              <Link className="btn btn--ghost btn--sm" href="/app/projects">
                Clear
              </Link>
            ) : null}
            <span className="tiny muted" style={{ marginLeft: 'auto' }}>
              {items.length} result{items.length === 1 ? '' : 's'}
              {services.length > 0 ? ` · ${services.length} service lines` : ''}
            </span>
          </form>
        </div>
      </div>

      <div className="table-shell">
        {items.length === 0 ? (
          <EmptyState
            title="No projects match"
            body="Adjust the filters, or open a project from an accepted quote in the inbox."
            action={actor.role === 'admin' ? { href: '/app/projects/new', label: 'New project' } : undefined}
          />
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Project</th>
                <th scope="col">Pair</th>
                <th scope="col">Status</th>
                <th scope="col">Priority</th>
                <th scope="col">Due</th>
                <th scope="col">Roster</th>
              </tr>
            </thead>
            <tbody>
              {items.map((project) => {
                const left = daysUntil(project.due_date);
                const late = left !== null && left < 0 && !['delivered', 'closed', 'cancelled'].includes(project.status);
                return (
                  <tr key={project.id}>
                    <td>
                      <Link className="cell-title" href={`/app/projects/${project.id}`}>
                        {project.code}
                      </Link>
                      <div className="cell-sub">
                        {project.title} · {project.client_name}
                      </div>
                      {project.field_of_work ? <div className="cell-sub tiny">{project.field_of_work}</div> : null}
                    </td>
                    <td>
                      <LanguagePair
                        source={project.source_language}
                        target={project.target_language}
                        sourceName={project.source_language_name}
                        targetName={project.target_language_name}
                      />
                      {project.word_count ? <div className="cell-sub">{project.word_count.toLocaleString('en')} words</div> : null}
                    </td>
                    <td>
                      <ProjectBadge status={project.status} />
                    </td>
                    <td>
                      <PriorityBadge priority={project.priority} />
                    </td>
                    <td className="nowrap">
                      {formatDay(project.due_date)}
                      {left !== null ? (
                        <div className={`cell-sub ${late ? 'form-error' : 'muted'}`}>
                          {late ? `${Math.abs(left)} day(s) overdue` : left === 0 ? 'due today' : `${left} day(s) left`}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <div className="cell-sub" style={{ maxWidth: '22ch' }}>
                        {project.assignee_names || <span className="muted">nobody assigned</span>}
                      </div>
                      <div className="tiny muted">
                        {project.assignment_count ?? 0} total · {project.open_assignment_count ?? 0} open
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
