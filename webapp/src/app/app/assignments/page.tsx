import Link from 'next/link';
import { requireUser } from '@/lib/authz';
import { listAssignments } from '@/services/assignments';
import { ASSIGNMENT_STATUS_LABELS, ASSIGNMENT_TRANSITIONS, type AssignmentStatus } from '@/lib/domain';
import { ActionForm } from '@/components/ActionForm';
import { setAssignmentStatusAction, withdrawAssignmentAction } from '../actions';
import { AssignmentBadge, EmptyState, PageHead, ProjectBadge } from '@/components/ui';
import { all } from '@/db';

export const dynamic = 'force-dynamic';

const GROUPS: Array<{ title: string; statuses: AssignmentStatus[]; blurb: string }> = [
  {
    title: 'Waiting for your reply',
    statuses: ['pending'],
    blurb: 'Accept the work or decline it; declining releases the project to be re-offered.',
  },
  {
    title: 'Booked',
    statuses: ['accepted'],
    blurb: 'Accepted and not yet started. Begin work when you pick it up.',
  },
  {
    title: 'In progress',
    statuses: ['in_progress'],
    blurb: 'Actively producing. Submit when the target files are ready for review.',
  },
  {
    title: 'With the reviewer',
    statuses: ['submitted'],
    blurb: 'Submitted for review. A coordinator approves it or returns it to you.',
  },
  {
    title: 'Finished',
    statuses: ['approved', 'declined'],
    blurb: 'Approved work and declined offers are kept for the record.',
  },
];

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string }>;
}) {
  const actor = await requireUser();
  const { person } = await searchParams;
  const isAdmin = actor.role === 'admin';

  const assignments = listAssignments(actor, { userId: person ? Number(person) : undefined });
  const directory = isAdmin
    ? all<{ id: number; name: string; role: string }>(
        `SELECT id, name, role FROM users WHERE role IN ('translator','interpreter','admin') AND is_active = 1 ORDER BY name`,
      )
    : [];

  const openCount = assignments.filter((row) => ['pending', 'accepted', 'in_progress'].includes(row.status)).length;

  return (
    <>
      <PageHead
        title={isAdmin ? 'Assignment board' : 'My work'}
        description={
          isAdmin
            ? 'Offers, accepted work and anything waiting on review across the roster. Opening a project is where you offer new work.'
            : 'Everything offered to you or booked with you. Status changes here are what the coordinators see.'
        }
        actions={
          isAdmin ? (
            <Link className="btn btn--primary btn--sm" href="/app/projects">
              Open a project to assign
            </Link>
          ) : (
            <span className="badge badge--info">{openCount} open</span>
          )
        }
      />

      {isAdmin ? (
        <div className="panel">
          <div className="panel__body">
            <form className="filters" method="GET" action="/app/assignments">
              <div className="field">
                <label htmlFor="person">Show work for</label>
                <select id="person" name="person" className="select" defaultValue={person ?? ''}>
                  <option value="">Everyone</option>
                  {directory.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name} — {row.role}
                    </option>
                  ))}
                </select>
              </div>
              <button className="btn btn--ghost btn--sm" type="submit">
                Apply
              </button>
              {person ? (
                <Link className="btn btn--ghost btn--sm" href="/app/assignments">
                  Clear
                </Link>
              ) : null}
              <span className="tiny muted" style={{ marginLeft: 'auto' }}>
                {assignments.length} assignment{assignments.length === 1 ? '' : 's'} visible to you
              </span>
            </form>
          </div>
        </div>
      ) : null}

      {assignments.length === 0 ? (
        <div className="table-shell">
          <EmptyState
            title="Nothing here"
            body={
              isAdmin
                ? 'No assignments match this filter. Offer work from a project page.'
                : 'You have no assignments right now. Offers arrive here and as a notification.'
            }
            action={isAdmin ? { href: '/app/projects', label: 'Go to projects' } : undefined}
          />
        </div>
      ) : (
        GROUPS.map((group) => {
          const rows = assignments.filter((row) => group.statuses.includes(row.status));
          if (rows.length === 0) return null;
          return (
            <GroupPanel key={group.title} title={`${group.title} · ${rows.length}`} blurb={group.blurb} flush>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Project</th>
                    {isAdmin ? <th scope="col">Linguist</th> : null}
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Due</th>
                    <th scope="col" className="num">
                      Hours
                    </th>
                    <th scope="col" className="num">
                      Change
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((assignment) => {
                    const canAct = isAdmin || assignment.user_id === actor.id;
                    const options = canAct ? (ASSIGNMENT_TRANSITIONS[assignment.status] ?? []) : [];
                    return (
                      <tr key={assignment.id}>
                        <td>
                          <Link className="cell-title" href={`/app/projects/${assignment.project_id}`}>
                            {assignment.project_code}
                          </Link>
                          <div className="cell-sub">{assignment.project_title}</div>
                          {assignment.project_status ? (
                            <div className="tiny" style={{ marginTop: '0.2rem' }}>
                              <ProjectBadge status={assignment.project_status} />
                            </div>
                          ) : null}
                        </td>
                        {isAdmin ? (
                          <td>
                            {assignment.user_name}
                            <div className="cell-sub">{assignment.user_role}</div>
                          </td>
                        ) : null}
                        <td>{assignment.discipline}</td>
                        <td>
                          <AssignmentBadge status={assignment.status} />
                          {assignment.notes ? <div className="cell-sub" style={{ maxWidth: '26ch' }}>{assignment.notes}</div> : null}
                        </td>
                        <td className="nowrap">{assignment.project_due ?? '—'}</td>
                        <td className="num">{assignment.allocated_hours ?? '—'}</td>
                        <td className="num">
                          {options.length > 0 ? (
                            <div className="row" style={{ gap: '0.3rem', justifyContent: 'flex-end' }}>
                              {options.map((option) => (
                                <ActionForm
                                  key={option}
                                  action={setAssignmentStatusAction}
                                  submitLabel={ASSIGNMENT_STATUS_LABELS[option]}
                                  submitClassName={
                                    option === 'declined' ? 'btn btn--danger btn--sm' : 'btn btn--ghost btn--sm'
                                  }
                                  showResult={false}
                                >
                                  <input type="hidden" name="assignmentId" value={assignment.id} />
                                  <input type="hidden" name="status" value={option} />
                                </ActionForm>
                              ))}
                            </div>
                          ) : isAdmin && assignment.status !== 'approved' ? (
                            <ActionForm
                              action={withdrawAssignmentAction}
                              submitLabel="Withdraw"
                              submitClassName="btn btn--danger btn--sm"
                              showResult={false}
                            >
                              <input type="hidden" name="assignmentId" value={assignment.id} />
                            </ActionForm>
                          ) : (
                            <span className="tiny muted">no action</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </GroupPanel>
          );
        })
      )}
    </>
  );
}

function GroupPanel({
  title,
  blurb,
  children,
  flush,
}: {
  title: string;
  blurb?: string;
  children: React.ReactNode;
  flush?: boolean;
}) {
  return (
    <section className="panel">
      <header className="panel__head">
        <h2>{title}</h2>
        {blurb ? <span className="tiny muted" style={{ marginLeft: '0.75rem' }}>{blurb}</span> : null}
      </header>
      <div className={`panel__body${flush ? ' panel__body--flush' : ''}`}>{children}</div>
    </section>
  );
}
