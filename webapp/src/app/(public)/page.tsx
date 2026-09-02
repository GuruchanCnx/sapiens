import Link from 'next/link';
import { listLanguages, listServices } from '@/services/people';
import { INTERPRETATION_MODES } from '@/lib/domain';

export default function HomePage() {
  const services = listServices();
  const languages = listLanguages();
  const highDemand = languages.filter((row) => row.is_demand_high === 1).slice(0, 8);

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <span className="eyebrow">Translation · Interpreting · Conference support</span>
          <h1>Being understood is the whole point.</h1>
          <p>
            Sapiens International is a language service provider for the public and private sectors. The agency’s
            published material describes more than ten years of translation and interpreting work, nationally and
            internationally, delivered by native-speaker linguists with subject-matter experience — supported by
            modern interpretation tools and equipment for meetings of any size.
          </p>
          <div className="hero__cta">
            <Link className="btn btn--primary" href="/quote">
              Request a quote
            </Link>
            <Link className="btn btn--on-navy" href="/services">
              See how we work
            </Link>
          </div>
          <div className="statgrid">
            <div>
              <strong>6</strong>
              UN official languages, plus Thai
            </div>
            <div>
              <strong>7</strong>
              interpreting modalities covered
            </div>
            <div>
              <strong>3</strong>
              event formats managed: seminar, training, exhibition
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section__head">
            <span className="eyebrow eyebrow--light">What we take on</span>
            <h2>Five service lines, one coordinator</h2>
            <p>
              Language is a communication tool used for different purposes, and translation and interpreting are the
              channels that let people reach a common understanding across languages. These are the areas the agency
              publishes work in.
            </p>
          </div>
          <div className="grid grid--3">
            {services.map((service) => (
              <article className="card" key={service.key} id={service.key}>
                <h3>{service.title}</h3>
                <p className="muted" style={{ fontSize: '0.9rem' }}>
                  {service.summary}
                </p>
                <div className="card__foot">
                  <strong>Typical output:</strong> {service.deliverable}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: 'var(--surface)', borderTop: '1px solid var(--line)' }}>
        <div className="wrap split">
          <div>
            <span className="eyebrow eyebrow--light">Interpreting</span>
            <h2>The right modality for the room</h2>
            <p className="muted">
              Interpreting is matched to the assignment — economic, social and political spheres, international trade,
              law, science, technology and medicine — and to how the meeting actually runs.
            </p>
            <ul className="list-plain" style={{ marginTop: '1.25rem' }}>
              {INTERPRETATION_MODES.map((mode) => (
                <li key={mode.key}>
                  <span>
                    <strong>{mode.label}.</strong> <span className="muted">{mode.note}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="stack">
            <div className="card card--muted">
              <h3>Language coverage</h3>
              <p className="muted" style={{ fontSize: '0.9rem' }}>
                Thai, the six UN official languages and a working set of regional languages. High-demand pairs
                currently staffed from the roster:
              </p>
              <div className="row" style={{ gap: '0.35rem' }}>
                {highDemand.map((language) => (
                  <span className="tag" key={language.code}>
                    {language.name_en}
                  </span>
                ))}
              </div>
              <p style={{ margin: '1rem 0 0' }}>
                <Link href="/languages">Full language list →</Link>
              </p>
            </div>
            <div className="card">
              <h3>Send documents securely</h3>
              <p className="muted" style={{ fontSize: '0.9rem' }}>
                The quote form takes your source language, target language and context, and accepts the files to be
                quoted so the estimate reflects the actual layout and repetition.
              </p>
              <Link className="btn btn--primary btn--sm" href="/quote">
                Start a quote request
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
