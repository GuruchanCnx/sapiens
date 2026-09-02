import type { Metadata } from 'next';
import { ContactForm } from '@/components/ContactForm';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Contact details for the Bangkok office and an enquiry form handled by a coordinator.',
};

export default function ContactPage() {
  return (
    <div className="section">
      <div className="wrap">
        <div className="section__head">
          <span className="eyebrow eyebrow--light">Contact</span>
          <h2>Talk to a coordinator</h2>
          <p>
            Enquiries submitted here are stored and shown in the workspace for an administrator to pick up. Nothing is
            sent by email in this build.
          </p>
        </div>

        <div className="split split--wide-left">
          <ContactForm />

          <aside className="stack">
            <div className="card">
              <h3>Office</h3>
              <address style={{ fontStyle: 'normal', lineHeight: 1.75 }} className="muted">
                Sapiens International Corporation
                <br />
                282 Moo Baan Panya, Phattanakan Road
                <br />
                Suan Luang, Bangkok 10250
                <br />
                Thailand
              </address>
              <p style={{ margin: '0.8rem 0 0' }} className="small">
                <a href="tel:+6623003800">+66 2 300 3800</a>
                <br />
                <a href="tel:+6623003262">+66 2 300 3262</a>
                <br />
                <span className="muted">Fax</span> +66 2 300 3801
              </p>
            </div>

            <div className="card card--muted">
              <h3>Faster for priced work</h3>
              <p className="muted small">
                A <a href="/quote">quote request</a> with the documents attached reaches the same queue with the
                language pair, volume and deadline already filled in, which is usually one round trip instead of three.
              </p>
            </div>

            <div className="notice notice--warn">
              <span>
                Do not send confidential material through this form. It has no attachment handling and no retention
                controls; production hardening is listed in the project README.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
