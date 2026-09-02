import Link from 'next/link';
import type { Metadata } from 'next';
import { listLanguages, listServices } from '@/services/people';
import { LANGUAGE_CATEGORY_LABELS, INTERPRETATION_MODES } from '@/lib/domain';

export const metadata: Metadata = {
  title: 'Services',
  description:
    'Document and literary translation, interpreting, conference and event management, interpretation equipment, and training for translators and instructors.',
};

export default function ServicesPage() {
  const services = listServices();
  const interpretation = services.find((service) => service.key === 'interpretation');

  return (
    <div className="section">
      <div className="wrap stack">
        <div className="section__head">
          <span className="eyebrow eyebrow--light">Services</span>
          <h2>What the agency delivers</h2>
          <p>
            Each line below is reproduced from the agency’s published service descriptions and is the same catalogue
            the internal workspace uses to open projects, so a request never has to be re-typed by hand.
          </p>
        </div>

        {services.map((service) => (
          <article className="card" key={service.key} id={service.key}>
            <div className="row row--between" style={{ alignItems: 'flex-start' }}>
              <div>
                <h3>{service.title}</h3>
                <p className="muted" style={{ maxWidth: '85ch' }}>
                  {service.summary}
                </p>
              </div>
              <Link className="btn btn--ghost btn--sm" href={`/quote?service=${service.key}`}>
                Request this
              </Link>
            </div>
            <p style={{ marginTop: '0.5rem', maxWidth: '95ch' }}>{service.detail}</p>
            <div className="card__foot">
              <strong>Typical output:</strong> {service.deliverable}
            </div>
            {service.key === 'interpretation' && interpretation ? (
              <div className="grid grid--3" style={{ marginTop: '1.1rem' }}>
                {INTERPRETATION_MODES.map((mode) => (
                  <div className="card card--muted" key={mode.key} style={{ padding: '0.8rem 0.9rem' }}>
                    <strong style={{ fontSize: '0.86rem' }}>{mode.label}</strong>
                    <p className="muted tiny" style={{ margin: '0.25rem 0 0' }}>
                      {mode.note}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </article>
        ))}

        <div className="card">
          <h3>Language coverage behind these services</h3>
          <LanguageStrip />
        </div>
      </div>
    </div>
  );
}

function LanguageStrip() {
  const languages = listLanguages();
  const groups = ['thai', 'un', 'regional', 'european'] as const;
  return (
    <div className="stack" style={{ gap: '0.6rem' }}>
      {groups.map((group) => {
        const rows = languages.filter((language) => language.category === group);
        if (rows.length === 0) return null;
        return (
          <div key={group}>
            <div className="sidebar__label" style={{ color: 'var(--muted)', padding: 0 }}>
              {LANGUAGE_CATEGORY_LABELS[group]}
            </div>
            <div className="row" style={{ gap: '0.3rem' }}>
              {rows.map((language) => (
                <span className="tag" key={language.code}>
                  {language.name_en} <span className="muted">{language.name_th}</span>
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
