import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/authz';
import { ActionForm } from '@/components/ActionForm';
import { createProjectAction } from '../../actions';
import { all } from '@/db';
import { PRIORITIES } from '@/lib/domain';
import { PageHead } from '@/components/ui';
import { todayIsoDay } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function NewProjectPage() {
  const actor = await requireUser();
  if (actor.role !== 'admin') redirect('/app/projects');

  const languages = all<{ code: string; name_en: string }>(`SELECT code, name_en FROM languages ORDER BY name_en`);
  const services = all<{ key: string; title: string }>(`SELECT key, title FROM services ORDER BY sort_order`);
  const clients = all<{ id: number; name: string; organisation: string | null; email: string }>(
    `SELECT id, name, organisation, email FROM users WHERE role = 'client' AND is_active = 1 ORDER BY name`,
  );

  return (
    <>
      <PageHead
        title="New project"
        description="Opening a project by hand is for repeat clients and internal work. Work that came in through the public form should be opened from the quote inbox so the request and the delivery stay linked."
        actions={
          <Link className="btn btn--ghost btn--sm" href="/app/quotes">
            Quote inbox
          </Link>
        }
      />

      <div className="split split--wide-left">
        <ActionForm action={createProjectAction} submitLabel="Open project" className="panel">
          <div className="panel__body stack">
            <div className="field">
              <label htmlFor="title">Title</label>
              <input id="title" name="title" className="input" required maxLength={180} placeholder="Ministerial communiqué & annexes" />
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="clientName">Client</label>
                <input id="clientName" name="clientName" className="input" required maxLength={160} placeholder="Organisation name" />
              </div>
              <div className="field">
                <label htmlFor="clientUserId">Link to account (optional)</label>
                <select id="clientUserId" name="clientUserId" className="select" defaultValue="">
                  <option value="">Not linked</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name} — {client.organisation ?? client.email}
                    </option>
                  ))}
                </select>
                <small>Linking lets that account see the project on their own side.</small>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="serviceKey">Service line</label>
                <select id="serviceKey" name="serviceKey" className="select" required defaultValue="translation">
                  {services.map((service) => (
                    <option key={service.key} value={service.key}>
                      {service.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="priority">Priority</label>
                <select id="priority" name="priority" className="select" defaultValue="normal">
                  {PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {priority}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="sourceLanguage">Source</label>
                <select id="sourceLanguage" name="sourceLanguage" className="select" required defaultValue="th">
                  {languages.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="targetLanguage">Target</label>
                <select id="targetLanguage" name="targetLanguage" className="select" required defaultValue="en">
                  {languages.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="dueDate">Due date</label>
                <input id="dueDate" name="dueDate" type="date" className="input" defaultValue={todayIsoDay()} min={todayIsoDay()} />
              </div>
              <div className="field">
                <label htmlFor="wordCount">Word count (optional)</label>
                <input id="wordCount" name="wordCount" type="number" min={1} max={20000000} className="input" />
              </div>
              <div className="field">
                <label htmlFor="fieldOfWork">Field (optional)</label>
                <input id="fieldOfWork" name="fieldOfWork" className="input" maxLength={120} placeholder="Legal, medical, technical…" />
              </div>
            </div>

            <div className="field">
              <label htmlFor="instructions">Instructions for the linguist</label>
              <textarea id="instructions" name="instructions" className="textarea" rows={4} maxLength={4000} placeholder="Register, approved terminology, formatting, certification requirements." />
            </div>
          </div>
        </ActionForm>

        <aside className="stack">
          <div className="card card--muted">
            <h3>What opening a project does</h3>
            <ul className="list-plain">
              <li>
                <span>Creates a tracked record with a code, starting at <code>intake</code>.</span>
              </li>
              <li>
                <span>The pair and service line decide which linguists are eligible for an offer.</span>
              </li>
              <li>
                <span>Offering work moves it to <code>assigned</code> automatically.</span>
              </li>
              <li>
                <span>Delivering it is what records the on-time measurement.</span>
              </li>
            </ul>
          </div>
          <div className="notice notice--info">
            <span>
              <Link href="/app/projects">Back to the queue</Link>
            </span>
          </div>
        </aside>
      </div>
    </>
  );
}
