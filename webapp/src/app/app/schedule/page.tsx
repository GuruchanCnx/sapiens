import Link from 'next/link';
import { requireUser } from '@/lib/authz';
import { eventRoster, listEvents } from '@/services/schedule';
import { all } from '@/db';
import { ActionForm } from '@/components/ActionForm';
import { createEventAction, setEventStatusAction } from '../actions';
import { EmptyState, EventBadge, PageHead, Panel } from '@/components/ui';
import { formatDateTime, toDateTimeLocal } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function SchedulePage() {
  const actor = await requireUser();
  const isAdmin = actor.role === 'admin';

  const upcoming = listEvents(actor, {});
  const past = listEvents(actor, { includePast: true }).filter(
    (event) => new Date(event.starts_at).getTime() < Date.now() - 36 * 60 * 60 * 1000,
  );

  const eligibleProjects = isAdmin
    ? all<{ id: number; code: string; title: string }>(
        `SELECT id, code, title FROM projects WHERE status NOT IN ('closed','cancelled') ORDER BY due_date IS NULL, due_date LIMIT 40`,
      )
    : all<{ id: number; code: string; title: string }>(
        `SELECT p.id, p.code, p.title
           FROM projects p JOIN assignments a ON a.project_id = p.id
          WHERE a.user_id = ? AND a.status != 'declined' AND p.status NOT IN ('closed','cancelled')
          ORDER BY p.due_date IS NULL, p.due_date`,
        [actor.id],
      );

  const start = new Date();
  start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 6 * 60 * 60 * 1000);

  return (
    <>
      <PageHead
        title="Schedule"
        description={
          isAdmin
            ? 'Booth duty, site visits and kick-off calls. Creating an event notifies the roster on that project.'
            : 'Where you are needed and when. Anything attached to your project appears here automatically.'
        }
      />

      <div className="split split--wide-left">
        <div className="stack">
          <Panel title={`Coming up · ${upcoming.length}`} flush>
            {upcoming.length === 0 ? (
              <EmptyState
                title="Nothing scheduled"
                body={
                  isAdmin
                    ? 'Create an event on the right to book a venue, an interpreter roster and equipment.'
                    : 'Once a coordinator confirms an assignment with a venue, it shows up here.'
                }
              />
            ) : (
              <ul className="feed">
                {upcoming.map((event) => {
                  const roster = eventRoster(event.id);
                  return (
                    <li key={event.id} style={{ gridTemplateColumns: 'auto 1fr' }}>
                      <span className="feed__icon" aria-hidden>
                        ◆
                      </span>
                      <span>
                        <div className="row" style={{ gap: '0.5rem' }}>
                          <span className="bold">{event.title}</span>
                          <EventBadge status={event.status} />
                          <span className="badge">{event.mode.replace(/_/g, ' ')}</span>
                        </div>
                        <div className="feed__time">
                          {formatDateTime(event.starts_at)} – {formatDateTime(event.ends_at)} · {event.venue}
                        </div>
                        <div className="small" style={{ marginTop: '0.3rem' }}>
                          {event.languages}
                          {event.equipment ? <span className="muted"> · {event.equipment}</span> : null}
                        </div>
                        {roster.length > 0 ? (
                          <div className="tiny muted" style={{ marginTop: '0.3rem' }}>
                            Roster: {roster.map((person) => `${person.name} (${person.discipline})`).join(', ')}
                          </div>
                        ) : (
                          <div className="tiny muted" style={{ marginTop: '0.3rem' }}>
                            No roster linked — nobody is assigned to the project yet.
                          </div>
                        )}
                        {event.notes ? <p className="small muted" style={{ margin: '0.3rem 0 0' }}>{event.notes}</p> : null}
                        {event.project_id ? (
                          <p className="tiny" style={{ margin: '0.35rem 0 0' }}>
                            <Link href={`/app/projects/${event.project_id}`}>
                              {event.project_code ?? 'Project'} →
                            </Link>
                          </p>
                        ) : null}
                        {isAdmin ? (
                          <div className="row" style={{ gap: '0.3rem', marginTop: '0.5rem' }}>
                            {['confirmed', 'completed', 'cancelled'].includes(event.status) ? (
                              <ActionForm
                                key={event.status}
                                action={setEventStatusAction}
                                submitLabel={
                                  event.status === 'confirmed' ? 'Mark completed' : event.status === 'cancelled' ? 'Reschedule' : 'Confirm'
                                }
                                submitClassName="btn btn--ghost btn--sm"
                                showResult={false}
                              >
                                <input type="hidden" name="eventId" value={event.id} />
                                <input
                                  type="hidden"
                                  name="status"
                                  value={
                                    event.status === 'confirmed'
                                      ? 'completed'
                                      : event.status === 'cancelled'
                                        ? 'scheduled'
                                        : 'confirmed'
                                  }
                                />
                              </ActionForm>
                            ) : null}
                            {event.status === 'scheduled' ? (
                              <ActionForm
                                action={setEventStatusAction}
                                submitLabel="Confirm"
                                submitClassName="btn btn--primary btn--sm"
                                showResult={false}
                              >
                                <input type="hidden" name="eventId" value={event.id} />
                                <input type="hidden" name="status" value="confirmed" />
                              </ActionForm>
                            ) : null}
                            {event.status !== 'cancelled' && event.status !== 'completed' ? (
                              <ActionForm
                                action={setEventStatusAction}
                                submitLabel="Cancel"
                                submitClassName="btn btn--danger btn--sm"
                                showResult={false}
                              >
                                <input type="hidden" name="eventId" value={event.id} />
                                <input type="hidden" name="status" value="cancelled" />
                              </ActionForm>
                            ) : null}
                          </div>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {past.length > 0 ? (
            <Panel title="Recently finished" flush>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Event</th>
                    <th scope="col">When</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {past.slice(0, 8).map((event) => (
                    <tr key={event.id}>
                      <td>
                        <span className="cell-title">{event.title}</span>
                        <div className="cell-sub">{event.venue}</div>
                      </td>
                      <td className="nowrap small">{formatDateTime(event.starts_at)}</td>
                      <td>
                        <EventBadge status={event.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          ) : null}
        </div>

        <aside className="stack">
          <Panel title="Schedule an event">
            <ActionForm action={createEventAction} submitLabel="Add to schedule">
              <div className="field">
                <label htmlFor="title">What</label>
                <input id="title" name="title" className="input" required maxLength={180} placeholder="Parliamentary hearing — day 1" />
              </div>
              <div className="field">
                <label htmlFor="venue">Venue or platform</label>
                <input id="venue" name="venue" className="input" required maxLength={200} placeholder="Room 301, Bangkok — or “Video conference”" />
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="mode">Mode</label>
                  <select id="mode" name="mode" className="select" defaultValue="on_site">
                    <option value="on_site">On site</option>
                    <option value="remote">Remote</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="status">Status</label>
                  <select id="status" name="status" className="select" defaultValue="scheduled">
                    <option value="scheduled">Scheduled</option>
                    <option value="confirmed">Confirmed</option>
                  </select>
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="startsAt">Starts</label>
                  <input id="startsAt" name="startsAt" type="datetime-local" className="input" required defaultValue={toDateTimeLocal(start)} />
                </div>
                <div className="field">
                  <label htmlFor="endsAt">Ends</label>
                  <input id="endsAt" name="endsAt" type="datetime-local" className="input" required defaultValue={toDateTimeLocal(end)} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="languages">Languages in the room</label>
                <input id="languages" name="languages" className="input" required maxLength={120} defaultValue="TH ⇄ EN" />
              </div>
              <div className="field">
                <label htmlFor="equipment">Equipment</label>
                <input id="equipment" name="equipment" className="input" maxLength={300} placeholder="2 booths, SI system, 120 receivers" />
              </div>
              <div className="field">
                <label htmlFor="projectId">Project</label>
                <select id="projectId" name="projectId" className="select" defaultValue="">
                  <option value="">No project linked</option>
                  {eligibleProjects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.code} — {project.title.slice(0, 40)}
                    </option>
                  ))}
                </select>
                {isAdmin ? (
                  <small>Linking a project notifies everyone on its roster.</small>
                ) : (
                  <small>You can only schedule against a project you are assigned to.</small>
                )}
              </div>
              <div className="field">
                <label htmlFor="notes">Notes</label>
                <textarea id="notes" name="notes" className="textarea" rows={3} maxLength={2000} placeholder="Booth layout agreed, technicians on site from 08:00." />
              </div>
            </ActionForm>
          </Panel>

          <div className="card card--muted">
            <h3>Equipment is a scheduling item</h3>
            <p className="small muted" style={{ marginBottom: 0 }}>
              Simultaneous interpreting needs booths, distribution and receivers, so the equipment line is recorded with
              the event rather than arranged separately — the same practice the legacy site describes when it offers
              interpretation tools alongside interpreting.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
