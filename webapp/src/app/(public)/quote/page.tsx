import type { Metadata } from 'next';
import { QuoteForm } from '@/components/QuoteForm';
import { auth } from '@/auth';
import { get, all } from '@/db';
import { LANGUAGE_CATEGORY_LABELS, type LanguageCategory } from '@/lib/domain';

export const metadata: Metadata = {
  title: 'Request a quote',
  description:
    'Structured quote request: service line, language pair, volume, deadline and the source documents themselves.',
};

const CATEGORY_ORDER: Record<LanguageCategory, number> = { thai: 0, un: 1, regional: 2, european: 3 };

export default async function QuotePage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const { service } = await searchParams;
  const session = await auth();

  const languages = all<{ code: string; name_en: string; category: LanguageCategory }>(
    `SELECT code, name_en, category FROM languages ORDER BY category, name_en`,
  ).sort(
    (left, right) =>
      (CATEGORY_ORDER[left.category] ?? 9) - (CATEGORY_ORDER[right.category] ?? 9) ||
      left.name_en.localeCompare(right.name_en),
  );
  const services = get<{ count: number }>(`SELECT COUNT(1) AS count FROM services`)?.count ?? 0;
  const serviceRows = all<{ key: string; title: string }>(`SELECT key, title FROM services ORDER BY sort_order`);

  const grouped = languages.map((language) => ({
    value: language.code,
    label: `${language.name_en} (${LANGUAGE_CATEGORY_LABELS[language.category]})`,
  }));

  return (
    <div className="section">
      <div className="wrap">
        <div className="section__head">
          <span className="eyebrow eyebrow--light">Quote request</span>
          <h2>Tell us the pair, the deadline and the material</h2>
          <p>
            A request lands directly in the coordinator queue as <code>new</code>, moves to{' '}
            <code>under review</code> when picked up and to <code>quoted</code> when an estimate is returned —{' '}
            {services} service lines and {serviceRows.length} language options are available to choose from, backed by
            the same catalogue used internally.
          </p>
        </div>

        <div className="split split--wide-left">
          <QuoteForm
            languages={grouped}
            services={serviceRows.map((row) => ({ value: row.key, label: row.title }))}
            presetService={service ?? null}
            userName={session?.user?.name ?? null}
          />

          <aside className="stack">
            <div className="card card--muted">
              <h3>What happens next</h3>
              <ol className="list-plain" style={{ gap: '0.7rem' }}>
                <li>
                  <span>
                    <strong>Received.</strong> <span className="muted">You get a reference such as Q-2026-4181 immediately.</span>
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Reviewed.</strong> <span className="muted">A coordinator reads the material and checks roster capacity for the dates.</span>
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Quoted.</strong> <span className="muted">A firm estimate, usually with an option for a faster turnaround.</span>
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Opened as a project.</strong> <span className="muted">Accepting the quote starts a tracked project with named linguists.</span>
                  </span>
                </li>
              </ol>
            </div>
            <div className="notice notice--info">
              <span>
                Signed in as staff or as a client? The request is attached to your account, so it appears in your own
                workspace and you are notified when its status changes.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
