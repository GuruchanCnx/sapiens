import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap" style={{ padding: '5rem 1.25rem' }}>
      <div className="card" style={{ maxWidth: 560 }}>
        <p className="eyebrow eyebrow--light" style={{ marginBottom: '0.6rem' }}>
          404
        </p>
        <h1 style={{ fontSize: '1.6rem' }}>That page is not here</h1>
        <p className="muted">
          The record may have been withdrawn, or the address may be mistyped. Nothing has been deleted — a page you
          cannot reach is hidden rather than removed.
        </p>
        <div className="row">
          <Link className="btn btn--primary btn--sm" href="/">
            Back to the public site
          </Link>
          <Link className="btn btn--ghost btn--sm" href="/app">
            Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
