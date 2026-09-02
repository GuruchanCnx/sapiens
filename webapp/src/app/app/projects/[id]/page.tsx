import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/authz';
import { getProjectContext } from '@/services/projects';
import { ASSIGNMENT_TRANSITIONS, PROJECT_STATUS_LABELS, PROJECT_TRANSITIONS } from '@/lib/domain';
import { all, get } from '@/db';
import { ActionForm } from '@/components/ActionForm';
import {
  offerAssignmentAction,
  openProjectFromQuoteAction,
  setAssignmentStatusAction,
  setEventStatusAction,
  setProjectStatusAction,
  updateProjectAction,
  withdrawAssignmentAction,
} from '../../actions';
import {
  AssignmentBadge,
  EmptyState,
  EventBadge,
  LanguagePair,
  PageHead,
  Panel,
  PriorityBadge,
  ProjectBadge,
} from '@/components/ui';
import { daysUntil, formatDateTime, formatDay, formatNumber, relativeTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const projectId = Number(id);
  if (!Number.isInteger(projectId) || projectId <= 0) notFound();

  const actor = await requireUser();
  let context;
  try {
    context = getProjectContext(actor, projectId);
  } catch {
    notFound();
  }
  const { project, assignments, events, activity } = context;

  const isAdmin = actor.role === 'admin';
  const isClient = actor.role === 'client';
  const transitions = PROJECT_TRANSITIONS[project.status] ?? [];
  const linguists = isAdmin
    ? all<{ id: number; name: string; role: string }>(
        `SELECT id, name, role FROM users WHERE role IN ('translator','interpreter') AND is_active = 1 ORDER BY name`,
      )
    : [];
  const openQuote = isAdmin
    ? get<{ id: number; reference: string }>(
        `SELECT id, reference FROM quote_requests WHERE status = 'quoted' ORDER BY id DESC LIMIT 1`,
      )
    : undefined;

  const left = daysUntil(project.due_date);
  const late = left !== null && left < 0 && !['delivered', 'closed', 'cancelled'].includes(project.status);

  return (
    <>
      <nav className="tiny muted" aria-label="Breadcrumb">
        <Link href="/app/projects">Projects</Link> / <span className="mono">{project.code}</span>
      </nav>

      <PageHead
        title={project.title}
        description={`${project.client_name}${project.field_of_work ? ` · ${project.field_of_work}` : ''}`}
        actions={
          <>
            <ProjectBadge status={project.status} />
            <PriorityBadge priority={project.priority} />
          </>
        }
      />

      {late ? (
        <p className="notice notice--bad">
          <span>
            This project passed its due date {formatDay(project.due_date)} ({Math.abs(left ?? 0)} day(s) ago). Move it
            on the record so the queue and the client see the same thing.
          </span>
        </p>
      ) : null}

      <div className="split split--wide-left">
        <div className="stack">
          <Panel title="Scope">
            <dl className="dl">
              <div>
                <dt>Code</dt>
                <dd className="mono">{project.code}</dd>
              </div>
              <div>
                <dt>Language pair</dt>
                <dd>
                  <LanguagePair
                    source={project.source_language}
                    target={project.target_language}
                    sourceName={project.source_language_name}
                    targetName={project.target_language_name}
                  />
                </dd>
              </div>
              <div>
                <dt>Service line</dt>
                <dd>{project.service_title ?? project.service_key}</dd>
              </div>
              <div>
                <dt>Volume</dt>
                <dd>{project.word_count ? `${formatNumber(project.word_count)} words` : 'not measured'}</dd>
              </div>
              <div>
                <dt>Due</dt>
                <dd>
                  {formatDay(project.due_date)}
                  {left !== null ? <span className="muted small"> · {left < 0 ? `${Math.abs(left)} day(s) over` : `${left} day(s) left`}</span> : null}
                </dd>
              </div>
              <div>
                <dt>On-time record</dt>
                <dd>
                  {project.on_time === null ? (
                    <span className="muted">recorded when delivered</span>
                  ) : project.on_time === 1 ? (
                    <span className="badge badge--ok">On time</span>
                  ) : (
                    <span className="badge badge--bad">Late</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Opened</dt>
                <dd>{formatDateTime(project.created_at)}</dd>
              </div>
              <div>
                <dt>Last change</dt>
                <dd>{relativeTime(project.updated_at)}</dd>
              </div>
            </dl>
            {project.instructions ? (
              <>
                <h4 style={{ marginTop: '1.1rem' }}>Instructions</h4>
                <p className="small muted" style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
                  {project.instructions}
                </p>
              </>
            ) : null}
          </Panel>

          <Panel title="Roster" flush>
            {assignments.length === 0 ? (
              <EmptyState
                title="Nobody assigned"
                body={isAdmin ? 'Offer the work to an eligible linguist below.' : 'A coordinator will offer you this work.'}
              />
            ) : (
              <table>
                <thead>
                  <tr>
                    <th scope="col">Linguist</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="num">
                      Hours
                    </th>
                    <th scope="col">Notes</th>
                    {isAdmin ? <th scope="col" className="num">
                      Actions
                    </th> : null}
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((assignment) => {
                    const canAct = isAdmin || assignment.user_id === actor.id;
                    const options = canAct ? (ASSIGNMENT_TRANSITIONS[assignment.status] ?? []) : [];
                    return (
                      <tr key={assignment.id}>
                        <td>
                          <span className="cell-title">{assignment.user_name}</span>
                          <div className="cell-sub">{assignment.user_role}</div>
                        </td>
                        <td>{assignment.discipline}</td>
                        <td>
                          <AssignmentBadge status={assignment.status} />
                        </td>
                        <td className="num">{assignment.allocated_hours ?? '—'}</td>
                        <td className="small muted">{assignment.notes ?? '—'}</td>
                        {isAdmin ? (
                          <td className="num">
                            {options.length > 0 || assignment.status !== 'approved' ? (
                              <div className="row" style={{ gap: '0.3rem', justifyContent: 'flex-end' }}>
                                {options.length > 0 ? (
                                  <ActionForm
                                    action={setAssignmentStatusAction}
                                    submitLabel={`Set ${options[0].replace(/_/g, ' ')}`}
                                    submitClassName="btn btn--ghost btn--sm"
                                    showResult={false}
                                  >
                                    <input type="hidden" name="assignmentId" value={assignment.id} />
                                    <input type="hidden" name="status" value={options[0]} />
                                  </ActionForm>
                                ) : null}
                                {assignment.status !== 'approved' ? (
                                  <ActionForm
                                    action={withdrawAssignmentAction}
                                    submitLabel="Withdraw"
                                    submitClassName="btn btn--danger btn--sm"
                                    showResult={false}
                                  >
                                    <input type="hidden" name="assignmentId" value={assignment.id} />
                                  </ActionForm>
                                ) : null}
                              </div>
                            ) : (
                              <span className="tiny muted">final</span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Panel>

          {events.length > 0 ? (
            <Panel title="Scheduled against this project" flush>
              <ul className="feed">
                {events.map((event) => (
                  <li key={event.id}>
                    <span className="feed__icon" aria-hidden>
                      ◆
                    </span>
                    <span>
                      <span className="bold">{event.title}</span> <EventBadge status={event.status} />
                      <div className="feed__time">
                        {formatDateTime(event.starts_at)} – {formatDateTime(event.ends_at)} · {event.venue} ·{' '}
                        {event.languages}
                        {event.equipment ? ` · ${event.equipment}` : ''}
                      </div>
                      {isAdmin && event.status !== 'completed' && event.status !== 'cancelled' ? (
                        <div style={{ marginTop: '0.35rem' }}>
                          <ActionForm
                            action={setEventStatusAction}
                            submitLabel="Confirm"
                            submitClassName="btn btn--ghost btn--sm"
                            showResult={false}
                          >
                            <input type="hidden" name="eventId" value={event.id} />
                            <input type="hidden" name="status" value="confirmed" />
                          </ActionForm>
                        </div>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {activity.length > 0 ? (
            <Panel title="History" flush>
              <ul className="feed">
                {activity.map((row) => (
                  <li key={row.id}>
                    <span className="feed__icon" aria-hidden>
                      •
                    </span>
                    <span>
                      <span className="bold">{row.actor_name ?? 'System'}</span>{' '}
                      <span className="mono tiny">{row.action}</span>
                      {row.detail ? <div className="feed__time">{row.detail}</div> : null}
                      <div className="feed__time">{relativeTime(row.created_at)}</div>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>

        <aside className="stack">
          {isAdmin ? (
            <Panel title="Move the project on">
              {transitions.length === 0 ? (
                <p className="small muted" style={{ marginBottom: 0 }}>
                  <span className="badge badge--navy">{PROJECT_STATUS_LABELS[project.status]}</span> is final — the
                  record stays as it is for reporting.
                </p>
              ) : (
                <ActionForm action={setProjectStatusAction} submitLabel="Apply status">
                  <input type="hidden" name="projectId" value={project.id} />
                  <div className="field">
                    <label htmlFor="status">Next status</label>
                    <select id="status" name="status" className="select" defaultValue={transitions[0]}>
                      {transitions.map((option) => (
                        <option key={option} value={option}>
                          {PROJECT_STATUS_LABELS[option]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="note">Note for the team (optional)</label>
                    <input id="note" name="note" className="input" maxLength={500} placeholder="Why it moved" />
                  </div>
                  <p className="tiny muted" style={{ marginBottom: 0 }}>
                    Marking a project delivered compares today with the due date and freezes the on-time result.
                    {project.status === 'review' ? ' Going back to in production is allowed from review.' : ''}
                  </p>
                </ActionForm>
              )}
            </Panel>
          ) : null}

          {isClient ? (
            <div className="card card--muted">
              <h3>What this page is</h3>
              <p className="small muted" style={{ marginBottom: 0 }}>
                Your side of the work: who is handling it, what is still open and the dates. Internal pricing and
                roster management are not shown here.
              </p>
            </div>
          ) : null}

          {isAdmin ? (
            <Panel title="Offer work">
              <ActionForm action={offerAssignmentAction} submitLabel="Send offer">
                <input type="hidden" name="projectId" value={project.id} />
                <div className="field">
                  <label htmlFor="userId">Linguist</label>
                  <select id="userId" name="userId" className="select" required defaultValue="">
                    <option value="" disabled>
                      Choose a person
                    </option>
                    {linguists.map((linguist) => (
                      <option key={linguist.id} value={linguist.id}>
                        {linguist.name} ({linguist.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="discipline">Role on the job</label>
                  <select id="discipline" name="discipline" className="select" defaultValue="translation">
                    <option value="translation">Translation</option>
                    <option value="interpreting">Interpreting</option>
                    <option value="review">Review</option>
                    <option value="equipment">Equipment</option>
                  </select>
                  <small>Eligibility is checked server-side: a translator cannot be offered interpreting work.</small>
                </div>
                <div className="field">
                  <label htmlFor="allocatedHours">Estimated hours</label>
                  <input id="allocatedHours" name="allocatedHours" type="number" min={0} max={997} step={0.5} className="input" />
                </div>
                <div className="field">
                  <label htmlFor="notes">Note</label>
                  <input id="notes" name="notes" className="input" maxLength={1000} />
                </div>
              </ActionForm>
            </Panel>
          ) : null}

          {isAdmin ? (
            <Panel title="Edit details">
              <ActionForm action={updateProjectAction} submitLabel="Save changes">
                <input type="hidden" name="projectId" value={project.id} />
                <div className="field">
                  <label htmlFor="edit-title">Title</label>
                  <input id="edit-title" name="title" className="input" defaultValue={project.title} maxLength={180} />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="edit-due">Due date</label>
                    <input id="edit-due" name="dueDate" type="date" className="input" defaultValue={project.due_date ?? ''} />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-words">Word count</label>
                    <input id="edit-words" name="wordCount" type="number" min={1} className="input" defaultValue={project.word_count ?? ''} />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="edit-instructions">Instructions</label>
                  <textarea id="edit-instructions" name="instructions" className="textarea" rows={3} defaultValue={project.instructions ?? ''} />
                </div>
              </ActionForm>
            </Panel>
          ) : null}

          {isAdmin && openQuote ? (
            <Panel title="From the quote queue">
              <p className="small muted">
                The most recent quoted request is <code>{openQuote.reference}</code>. Opening it as a project links the
                two records and marks the request accepted.
              </p>
              <ActionForm
                action={openProjectFromQuoteAction}
                submitLabel={`Open ${openQuote.reference}`}
                showResult
              >
                <input type="hidden" name="quoteId" value={openQuote.id} />
              </ActionForm>
              <p className="tiny" style={{ margin: '0.5rem 0 0' }}>
                <Link href="/app/quotes">Full inbox →</Link>
              </p>
            </Panel>
          ) : null}
        </aside>
      </div>
    </>
  );
}
