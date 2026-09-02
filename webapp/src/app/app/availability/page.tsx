import Link from 'next/link';
import { requireUser } from '@/lib/authz';
import { capacityBoard } from '@/services/schedule';
import { all, get } from '@/db';
import { ActionForm } from '@/components/ActionForm';
import { saveAvailabilityAction, saveAvailabilityRangeAction } from '../actions';
import { EmptyState, PageHead, Panel } from '@/components/ui';
import { addDaysIsoDay, formatDay, todayIsoDay } from '@/lib/utils';
import { AVAILABILITY_STATES } from '@/lib/domain';

export const dynamic = 'force-dynamic';

const HORIZON = 10;

export default async function AvailabilityPage() {
  const actor = await requireUser();
  const isAdmin = actor.role === 'admin';
  const from = todayIsoDay();
  const days = Array.from({ length: HORIZON }, (_, index) => addDaysIsoDay(index, new Date(`${from}T00:00:00`)));

  const targetUserId = actor.id;
  const declared = all<{ day: string; state: string; capacity_hours: number; note: string | null }>(
    `SELECT day, state, capacity_hours, note FROM availability WHERE user_id = ? AND day BETWEEN ? AND ? ORDER BY day`,
    [targetUserId, from, days[days.length - 1]],
  );
  const byDay = new Map(declared.map((row) => [row.day, row]));

  const staff = isAdmin
    ? all<{ id: number; name: string; role: string }>(
        `SELECT id, name, role FROM users WHERE role IN ('translator','interpreter','admin') AND is_active = 1 ORDER BY name`,
      )
    : [];
  const board = isAdmin ? capacityBoard(5, from) : null;

  const booked = get<{ hours: number }>(
    `SELECT COALESCE(SUM(allocated_hours), 0) AS hours FROM assignments
      WHERE user_id = ? AND status IN ('accepted','in_progress','submitted')`,
    [actor.id],
  );

  return (
    <>
      <PageHead
        title="Availability"
        description={
          isAdmin
            ? 'Declared capacity drives whether a coordinator can offer new work. Below: your own days, then the whole roster.'
            : 'Say which days you can take work and for how many hours. This is what a coordinator sees before offering you a job.'
        }
        actions={<span className="badge badge--navy">{Number(booked?.hours ?? 0)}h booked on open work</span>}
      />

      <div className="split split--wide-left">
        <div className="stack">
          <Panel title={`Your next ${HORIZON} days`}>
            <p className="small muted" style={{ marginTop: 0 }}>
              A day with no action yet is shown as undeclared — coordinators treat that as unknown rather than free.
              Weekends are skipped by the bulk update below on purpose.
            </p>
            <div className="table-shell">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">State</th>
                    <th scope="col" className="num">
                      Hours
                    </th>
                    <th scope="col">Note</th>
                    <th scope="col" className="num">
                      Set
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((day) => {
                    const row = byDay.get(day);
                    const weekday = new Date(`${day}T00:00:00`).getDay();
                    const weekend = weekday === 0 || weekday === 6;
                    return (
                      <tr key={day}>
                        <td className="nowrap">
                          {formatDay(day)}
                          {weekend ? <div className="cell-sub">weekend</div> : null}
                        </td>
                        <td>
                          {row ? (
                            <span className={`badge badge--${row.state === 'available' ? 'ok' : row.state === 'limited' ? 'warn' : 'bad'}`}>
                              {row.state}
                            </span>
                          ) : (
                            <span className="badge">undeclared</span>
                          )}
                        </td>
                        <td className="num">{row ? Number(row.capacity_hours) : '—'}</td>
                        <td className="small muted">{row?.note ?? '—'}</td>
                        <td className="num">
                          <ActionForm action={saveAvailabilityAction} showResult={false} submitLabel="Save day" submitClassName="btn btn--ghost btn--sm">
                            <input type="hidden" name="day" value={day} />
                            <div className="row" style={{ gap: '0.3rem', justifyContent: 'flex-end' }}>
                              <select name="state" className="select" style={{ width: 'auto' }} defaultValue={row?.state ?? 'available'}>
                                {AVAILABILITY_STATES.map((state) => (
                                  <option key={state} value={state}>
                                    {state}
                                  </option>
                                ))}
                              </select>
                              <input
                                name="capacityHours"
                                type="number"
                                min={0}
                                max={24}
                                step={0.5}
                                className="input"
                                style={{ width: '76px' }}
                                defaultValue={row ? Number(row.capacity_hours) : 8}
                                aria-label={`Capacity hours for ${day}`}
                              />
                            </div>
                          </ActionForm>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          {isAdmin ? (
            <Panel title="Roster capacity — next 5 days" flush>
              {!board || board.cells.length === 0 ? (
                <EmptyState title="No staff to show" body="Active translator and interpreter accounts appear here." />
              ) : (
                <div className="board" style={{ padding: '0.9rem 1rem' }}>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Person</th>
                        {board.days.map((day) => (
                          <th key={day} scope="col">
                            {formatDay(day).slice(0, 6)}
                          </th>
                        ))}
                        <th scope="col">Booked</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staff.map((person) => (
                        <tr key={person.id}>
                          <td>
                            <span className="cell-title">{person.name}</span>
                            <div className="cell-sub">{person.role}</div>
                          </td>
                          {board.days.map((day) => {
                            const cell = board.cells.find((item) => item.userId === person.id && item.day === day);
                            const state = cell?.state ?? 'undeclared';
                            return (
                              <td key={day}>
                                <span className={`cellstate cellstate--${state}`} title={cell?.note ?? undefined}>
                                  {state === 'undeclared' ? '—' : state.slice(0, 3)}
                                  <span className="cellstate__sub">
                                    {cell && cell.capacityHours > 0 ? `${cell.capacityHours}h` : ''}
                                    {cell?.onSite ? ' · on site' : ''}
                                  </span>
                                </span>
                              </td>
                            );
                          })}
                          <td className="num">{board.cells.find((item) => item.userId === person.id)?.bookedHours ?? 0}h</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="tiny muted" style={{ marginTop: '0.7rem', marginBottom: 0 }}>
                    <span className="badge badge--ok">ava</span> available ·{' '}
                    <span className="badge badge--warn">lim</span> limited ·{' '}
                    <span className="badge badge--bad">una</span> unavailable · “on site” means booked to an event that
                    day. <Link href="/app/assignments">Assignment board →</Link>
                  </p>
                </div>
              )}
            </Panel>
          ) : null}
        </div>

        <aside className="stack">
          <Panel title="Set a range">
            <ActionForm action={saveAvailabilityRangeAction} submitLabel="Apply to working days">
              <div className="field">
                <label htmlFor="from">From</label>
                <input id="from" name="from" type="date" className="input" defaultValue={from} min={from} required />
              </div>
              <div className="field">
                <label htmlFor="days">Working days to cover</label>
                <input id="days" name="days" type="number" min={1} max={31} className="input" defaultValue={5} />
                <small>Weekends are skipped.</small>
              </div>
              <div className="field">
                <label htmlFor="state">State</label>
                <select id="state" name="state" className="select" defaultValue="available">
                  {AVAILABILITY_STATES.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="capacityHours">Hours per day</label>
                <input id="capacityHours" name="capacityHours" type="number" min={0} max={24} step={0.5} className="input" defaultValue={8} />
              </div>
              <div className="field">
                <label htmlFor="note">Note (optional)</label>
                <input id="note" name="note" className="input" maxLength={300} placeholder="Back to back booths until Friday" />
              </div>
              {isAdmin ? (
                <div className="field">
                  <label htmlFor="userId">On behalf of</label>
                  <select id="userId" name="userId" className="select" defaultValue={String(actor.id)}>
                    {staff.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name} — {person.role}
                      </option>
                    ))}
                  </select>
                  <small>Administrators may record a coordinator’s update for someone else.</small>
                </div>
              ) : null}
            </ActionForm>
          </Panel>

          <div className="card card--muted">
            <h3>Why this matters</h3>
            <p className="small muted" style={{ marginBottom: 0 }}>
              Interpreting work is capacity-bound: two linguists per booth, a partner for the panel session, and travel
              days either side. Declaring days here is what stops an offer going to somebody already booked.
            </p>
          </div>
          <p className="tiny">
            <Link href="/app/schedule">See the schedule →</Link>
          </p>
        </aside>
      </div>
    </>
  );
}
