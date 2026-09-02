import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { auth } from '@/auth';
import { ActionForm } from '@/components/ActionForm';
import { authenticate } from '../actions';
import { GlobeMark } from '@/components/site/GlobeMark';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Workspace sign-in for Sapiens staff and client accounts.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; signedOut?: string }>;
}) {
  const { next, signedOut } = await searchParams;
  const session = await auth();
  if (session?.user) redirect('/app');

  const staffPassword = process.env.DEMO_STAFF_PASSWORD || 'demo123';

  return (
    <main className="login-card">
      <div className="row" style={{ gap: '0.5rem', marginBottom: '1rem' }}>
        <span style={{ color: 'var(--accent)' }}>
          <GlobeMark size={26} />
        </span>
        <div>
          <div className="bold" style={{ letterSpacing: '0.06em' }}>
            SAPIENS
          </div>
          <div className="tiny muted">Operations workspace</div>
        </div>
      </div>

      <h1 style={{ fontSize: '1.4rem', marginBottom: '0.3rem' }}>Sign in</h1>
      <p className="muted small">
        Coordinators, linguists and client contacts use the same entrance; what each account can see is decided by its
        role.
      </p>

      {signedOut ? <p className="notice notice--info" style={{ margin: '0.8rem 0' }}>You have been signed out.</p> : null}

      <ActionForm
        action={authenticate}
        submitLabel="Sign in"
        submitClassName="btn btn--primary"
        className="stack"
        showResult
      >
        <input type="hidden" name="next" value={next && next.startsWith('/app') ? next : '/app'} />
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" className="input" autoComplete="username" required autoFocus />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
        </div>
      </ActionForm>

      <div className="accounts" style={{ marginTop: '1.1rem' }}>
        <div>
          <strong>Demonstration accounts</strong>
          <span>sample data only</span>
        </div>
        <div>
          <span>Administrator</span>
          <code>admin@sapiens.agency</code>
        </div>
        <div>
          <span>Translator</span>
          <code>elena@sapiens.agency</code>
        </div>
        <div>
          <span>Interpreter</span>
          <code>marcus@sapiens.agency</code>
        </div>
        <div>
          <span>Client</span>
          <code>client@sapiens.agency</code>
        </div>
        <div>
          <span>Password</span>
          <code>{staffPassword}</code>
        </div>
      </div>
      <p className="tiny muted" style={{ marginTop: '0.6rem' }}>
        The administrator password comes from <code>SEED_ADMIN_PASSWORD</code>; if that is unset, a random one is
        printed to the server log when the database is first created. Staff and client accounts use{' '}
        <code>DEMO_STAFF_PASSWORD</code>.
      </p>

      <p className="small" style={{ marginTop: '1.1rem', marginBottom: 0 }}>
        <Link href="/">Back to the public site</Link>
      </p>
    </main>
  );
}
