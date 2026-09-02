import Link from 'next/link';

/**
 * Contact details follow the published legacy site (Bangkok headquarters).
 * See LEGACY_SITE_RESEARCH.md for the exact source of each line.
 */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="site-footer__grid">
          <div>
            <h4>Sapiens International</h4>
            <p style={{ maxWidth: '34ch' }}>
              Language service provider for the public and private sectors: translation, interpreting, conference
              support, equipment and training.
            </p>
          </div>
          <div>
            <h4>Services</h4>
            <ul>
              <li>
                <Link href="/services#translation">Document &amp; literary translation</Link>
              </li>
              <li>
                <Link href="/services#interpretation">Interpreting</Link>
              </li>
              <li>
                <Link href="/services#conference">Conference &amp; event management</Link>
              </li>
              <li>
                <Link href="/services#equipment">Interpretation equipment</Link>
              </li>
              <li>
                <Link href="/services#training">Training &amp; consultancy</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Company</h4>
            <ul>
              <li>
                <Link href="/about">About the agency</Link>
              </li>
              <li>
                <Link href="/languages">Language coverage</Link>
              </li>
              <li>
                <Link href="/quote">Request a quote</Link>
              </li>
              <li>
                <Link href="/contact">Contact</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Office</h4>
            <address style={{ fontStyle: 'normal', lineHeight: 1.7 }}>
              282 Moo Baan Panya, Phattanakan Road
              <br />
              Suan Luang, Bangkok 10250, Thailand
              <br />
              <a href="tel:+6623003800">+66 2 300 3800</a>
              <br />
              <a href="mailto:contact@sapiensagency.example">contact@sapiensagency.example</a>
            </address>
          </div>
        </div>
        <div className="site-footer__bottom">
          <p style={{ margin: 0 }}>
            Demonstration build of the Sapiens operations platform. Sample data only — not a live service. Marketing
            copy summarised from the agency’s published service pages.
          </p>
        </div>
      </div>
    </footer>
  );
}
