import type { Metadata } from 'next';
import Link from 'next/link';
import { listLanguages } from '@/services/people';
import { LANGUAGE_CATEGORY_LABELS, type LanguageCategory } from '@/lib/domain';

export const metadata: Metadata = {
  title: 'Languages',
  description:
    'Thai, the six UN official languages, regional languages of Southeast Asia and North East Asia, and other European languages available for translation and interpreting.',
};

const GROUPS: Array<{ key: LanguageCategory; intro: string }> = [
  {
    key: 'thai',
    intro: 'The working language of domestic assignments, and the pivot language for most inbound and outbound work.',
  },
  {
    key: 'un',
    intro: 'The six official UN languages, used for diplomatic, legal, treaty and multilateral meeting work.',
  },
  {
    key: 'regional',
    intro: 'Languages of the region, requested for trade, cross-border and development-sector assignments.',
  },
  {
    key: 'european',
    intro: 'Further Indo-European languages offered on request, subject to subject-matter availability.',
  },
];

export default function LanguagesPage() {
  const languages = listLanguages();

  return (
    <div className="section">
      <div className="wrap stack">
        <div className="section__head">
          <span className="eyebrow eyebrow--light">Languages</span>
          <h2>Coverage you can plan a meeting around</h2>
          <p>
            The catalogue below is the same table the workspace uses to open projects and match linguists, so what is
            published here is what the coordinators can actually staff. Every entry is stored with its English and Thai
            name, so a Thai-language enquiry and an English one resolve to the same code.
          </p>
        </div>

        {GROUPS.map((group) => {
          const rows = languages.filter((language) => language.category === group.key);
          if (rows.length === 0) return null;
          return (
            <section className="panel" key={group.key}>
              <header className="panel__head">
                <h2>{LANGUAGE_CATEGORY_LABELS[group.key]}</h2>
                <span className="badge">{rows.length} listed</span>
              </header>
              <div className="panel__body">
                <p className="muted small" style={{ marginTop: 0 }}>
                  {group.intro}
                </p>
                <div className="table-shell">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Code</th>
                        <th scope="col">Language</th>
                        <th scope="col">Thai name</th>
                        <th scope="col">Demand</th>
                        <th scope="col">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((language) => (
                        <tr key={language.code}>
                          <td className="mono">{language.code}</td>
                          <td className="cell-title">{language.name_en}</td>
                          <td>{language.name_th}</td>
                          <td>
                            {language.is_demand_high === 1 ? (
                              <span className="badge badge--ok">Frequently requested</span>
                            ) : (
                              <span className="badge">On request</span>
                            )}
                          </td>
                          <td className="muted small">{language.note ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          );
        })}

        <div className="notice notice--info">
          <span>
            A language pair that is not listed is not automatically refused — it is a sourcing question for a
            coordinator. <Link href="/contact">Ask about it</Link>, or send the documents with a{' '}
            <Link href="/quote">quote request</Link>.
          </span>
        </div>
      </div>
    </div>
  );
}
