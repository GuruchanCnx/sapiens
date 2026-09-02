import Link from 'next/link';
import { auth, signOut } from '@/auth';
import { NavLinks } from './NavLinks';
import { GlobeMark } from './GlobeMark';

export async function SiteHeader() {
  const session = await auth();
  const user = session?.user;

  return (
    <header className="site-header">
      <div className="wrap site-header__inner">
        <Link href="/" className="brand" aria-label="Sapiens International — home">
          <GlobeMark />
          <span>
            SAPIENS
            <span className="brand__sub">International</span>
          </span>
        </Link>

        <NavLinks />

        <div className="site-header__actions">
          {user ? (
            <div className="row" style={{ gap: '0.4rem' }}>
              <span className="badge badge--navy">
                {user.name}
                <span className="muted"> · {user.role}</span>
              </span>
              <Link className="btn btn--primary btn--sm" href="/app">
                Open workspace
              </Link>
              <form
                action={async () => {
                  'use server';
                  await signOut({ redirectTo: '/' });
                }}
              >
                <button className="btn btn--ghost btn--sm" type="submit">
                  Sign out
                </button>
              </form>
            </div>
          ) : (
            <>
              <Link className="btn btn--ghost btn--sm" href="/login">
                Staff sign in
              </Link>
              <Link className="btn btn--primary btn--sm" href="/quote">
                Request a quote
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
