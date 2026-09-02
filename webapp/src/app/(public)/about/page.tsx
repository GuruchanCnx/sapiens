import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'About',
  description:
    'How the agency is set up: native-speaker linguists matched to subject matter, quality steps, and how the workspace supports them.',
};

export default function AboutPage() {
  return (
    <div className="section">
      <div className="wrap split split--wide-left">
        <div className="stack">
          <div className="section__head" style={{ marginBottom: 0 }}>
            <span className="eyebrow eyebrow--light">About</span>
            <h2>Built around matching, not just words</h2>
            <p>
              The agency’s published material is unusually specific about how it works: qualified translators who are
              native speakers of the language they are assigned to write in, with knowledge of the field they are
              translating, and interpreters selected for the subject and the setting. That is a sourcing problem before
              it is a linguistic one, which is why this product is organised around rosters, capacity and status
              instead of an inbox.
            </p>
          </div>

          <article className="card">
            <h3>Quality steps, as described on the legacy site</h3>
            <ul className="list-plain">
              <li>
                <span>
                  <strong>Subject-matter matching.</strong> <span className="muted">Translators work in the field they know — law, medicine, science and technology, public administration, foreign affairs, commerce.</span>
                </span>
              </li>
              <li>
                <span>
                  <strong>Native target language.</strong> <span className="muted">Output is written by a native speaker of the target language, not merely read by one.</span>
                </span>
              </li>
              <li>
                <span>
                  <strong>Editing and literary refinement.</strong> <span className="muted">Editing services exist to improve accuracy against the source and the readability of the target text.</span>
                </span>
              </li>
              <li>
                <span>
                  <strong>Committed to accuracy, completeness and punctuality.</strong> <span className="muted">The three properties the legacy copy repeats; the workspace measures the last one per delivery.</span>
                </span>
              </li>
              <li>
                <span>
                  <strong>Equipment as part of the job.</strong> <span className="muted">Simultaneous interpreting needs booths, distribution and receivers, so it is scheduled and staffed like an assignment, not added on at the door.</span>
                </span>
              </li>
            </ul>
          </article>

          <article className="card">
            <h3>Training and entry to the profession</h3>
            <p className="muted" style={{ marginBottom: 0 }}>
              The agency publishes training for individuals and groups entering translation and interpreting, run
              independently or jointly with specialist educational institutions, and programmes for secondary and
              tertiary instructors covering curriculum, instruction and evaluation. It also takes early-career
              translators on as consultancy and editing clients. This is a service line in its own right here, not a
              footnote: the workspace can open a training engagement with an assignment and a schedule.
            </p>
          </article>
        </div>

        <aside className="stack">
          <div className="card card--muted">
            <h3>Standing at a glance</h3>
            <dl className="dl" style={{ gridTemplateColumns: '1fr' }}>
              <div>
                <dt>Scope</dt>
                <dd>Public and private sectors, national and international</dd>
              </div>
              <div>
                <dt>Languages</dt>
                <dd>Thai, six UN official languages, regional and further European languages</dd>
              </div>
              <div>
                <dt>Interpreting</dt>
                <dd>Consecutive, simultaneous, escort, whispering, focus group, conference, teleconference</dd>
              </div>
              <div>
                <dt>Events</dt>
                <dd>Conferences, seminars, training, exhibitions</dd>
              </div>
              <div>
                <dt>Office</dt>
                <dd>Suan Luang, Bangkok</dd>
              </div>
            </dl>
          </div>

          <div className="card">
            <h3>Why this build exists</h3>
            <p className="muted small">
              The legacy site is a set of static pages with a contact phone number and no way to capture a structured
              request. This application keeps that published scope and puts an operations layer behind it: quote
              triage, project workflow, assignment offers, availability, scheduling and notifications.
            </p>
            <p className="small" style={{ marginBottom: '0.9rem' }}>
              It is a demonstration build. All client names, projects and messages are sample data, and the copy above
              paraphrases the agency’s own published descriptions — see <code>LEGACY_SITE_RESEARCH.md</code> in the
              source tree for the traceability.
            </p>
            <div className="row">
              <Link className="btn btn--primary btn--sm" href="/quote">
                Request a quote
              </Link>
              <Link className="btn btn--ghost btn--sm" href="/login">
                Staff sign in
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
