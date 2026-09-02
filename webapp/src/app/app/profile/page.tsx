import { requireUser } from '@/lib/authz';
import { listLanguages, profileFor } from '@/services/people';
import { ActionForm } from '@/components/ActionForm';
import { changePasswordAction, saveProfileAction } from '../actions';
import { PageHead, Panel } from '@/components/ui';
import { ROLE_LABELS } from '@/lib/domain';
import { all, get } from '@/db';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const actor = await requireUser();
  const profile = profileFor(actor);
  const languages = listLanguages();
  const chosen = new Set(profile.languages.map((row) => row.code));

  const workload = get<{ open: number; hours: number; approved: number }>(
    `SELECT (SELECT COUNT(1) FROM assignments WHERE user_id = ? AND status IN ('pending','accepted','in_progress')) AS open,
            (SELECT COALESCE(SUM(allocated_hours),0) FROM assignments WHERE user_id = ? AND status IN ('accepted','in_progress','submitted')) AS hours,
            (SELECT COUNT(1) FROM assignments WHERE user_id = ? AND status = 'approved') AS approved`,
    [actor.id, actor.id, actor.id],
  );

  return (
    <>
      <PageHead
        title="Profile"
        description="Your account, the languages you work in, and your password. The language list is what coordinators filter on when they offer work."
        actions={
          <div className="row" style={{ gap: '0.4rem' }}>
            <span className="badge badge--navy">{ROLE_LABELS[profile.role]}</span>
            <span className="badge">{workload?.open ?? 0} open</span>
            <span className="badge">{Number(workload?.hours ?? 0)}h booked</span>
          </div>
        }
      />

      <div className="split split--wide-left">
        <div className="stack">
          <Panel title="Account">
            <ActionForm action={saveProfileAction} submitLabel="Save profile">
              <div className="field-row">
                <div className="field">
                  <label htmlFor="name">Name</label>
                  <input id="name" name="name" className="input" required maxLength={120} defaultValue={profile.name} />
                </div>
                <div className="field">
                  <label htmlFor="email">Email</label>
                  <input id="email" className="input" value={profile.email} disabled />
                  <small>Your sign-in address is managed by an administrator.</small>
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="phone">Phone</label>
                  <input id="phone" name="phone" className="input" maxLength={40} defaultValue={profile.phone ?? ''} />
                </div>
                <div className="field">
                  <label htmlFor="organisation">Organisation</label>
                  <input id="organisation" name="organisation" className="input" maxLength={160} defaultValue={profile.organisation ?? ''} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="bio">What you work on</label>
                <textarea id="bio" name="bio" className="textarea" rows={3} maxLength={1000} defaultValue={profile.bio ?? ''} />
              </div>

              <fieldset className="fieldset">
                <legend>Preferred working languages</legend>
                <p className="tiny muted" style={{ marginTop: 0 }}>
                  Selecting languages replaces your previous list. {chosen.size} currently recorded.
                </p>
                <div className="grid grid--4" style={{ gap: '0.3rem 0.8rem' }}>
                  {languages.map((language) => (
                    <label key={language.id} className="row" style={{ gap: '0.4rem', alignItems: 'center', fontSize: '0.85rem' }}>
                      <input
                        type="checkbox"
                        name="preferredLanguages"
                        value={language.code}
                        defaultChecked={chosen.has(language.code)}
                      />
                      {language.name_en}
                      <span className="muted tiny">{language.code}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </ActionForm>
          </Panel>

          <Panel title="Change password">
            <ActionForm action={changePasswordAction} submitLabel="Update password" resetOnSuccess>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="currentPassword">Current password</label>
                  <input id="currentPassword" name="currentPassword" type="password" className="input" autoComplete="current-password" required />
                </div>
                <div className="field">
                  <label htmlFor="newPassword">New password</label>
                  <input
                    id="newPassword"
                    name="newPassword"
                    type="password"
                    className="input"
                    autoComplete="new-password"
                    required
                    minLength={12}
                  />
                </div>
              </div>
              <p className="tiny muted" style={{ marginBottom: 0 }}>
                At least 12 characters, letters and digits. The current password is verified against the stored bcrypt
                hash before anything is written, and your session is not revoked — sign out afterwards if you are on a
                shared machine.
              </p>
            </ActionForm>
          </Panel>
        </div>

        <aside className="stack">
          <Panel title="Languages on record">
            {profile.languages.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                Nothing recorded yet.
              </p>
            ) : (
              <ul className="list-plain">
                {profile.languages.map((row) => (
                  <li key={row.code}>
                    <span>
                      <strong>{row.name_en}</strong>{' '}
                      <span className="muted tiny">
                        {row.proficiency} · {row.skill}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <div className="card card--muted">
            <h3>Workload</h3>
            <dl className="dl" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div>
                <dt>Open offers & jobs</dt>
                <dd className="bold">{workload?.open ?? 0}</dd>
              </div>
              <div>
                <dt>Booked hours</dt>
                <dd className="bold">{Number(workload?.hours ?? 0)}</dd>
              </div>
              <div>
                <dt>Approved jobs</dt>
                <dd className="bold">{workload?.approved ?? 0}</dd>
              </div>
              <div>
                <dt>Account state</dt>
                <dd className="bold">{profile.is_active ? 'active' : 'deactivated'}</dd>
              </div>
            </dl>
          </div>

          <div className="notice notice--info">
            <span>
              Passwords are stored as bcrypt hashes only. The seed sets the administrator password from{' '}
              <code>SEED_ADMIN_PASSWORD</code>; change it here if you are running this anywhere other than your own
              machine.
            </span>
          </div>
        </aside>
      </div>
    </>
  );
}
