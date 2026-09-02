import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signOut } from '@/auth';
import { requireUser } from '@/lib/authz';
import { ROLE_LABELS, type Role } from '@/lib/domain';
import { unreadCount } from '@/services/workspace';
import { GlobeMark } from '@/components/site/GlobeMark';

export const dynamic = 'force-dynamic';

type NavItem = { href: string; label: string; roles: Role[]; hint?: string };

const NAV: NavItem[] = [
  { href: '/app', label: 'Overview', roles: ['admin', 'translator', 'interpreter', 'client'] },
  { href: '/app/projects', label: 'Projects', roles: ['admin', 'translator', 'interpreter', 'client'] },
  { href: '/app/assignments', label: 'My work', roles: ['admin', 'translator', 'interpreter'] },
  { href: '/app/availability', label: 'Availability', roles: ['admin', 'translator', 'interpreter'] },
  { href: '/app/schedule', label: 'Schedule', roles: ['admin', 'translator', 'interpreter', 'client'] },
  { href: '/app/quotes', label: 'Quote inbox', roles: ['admin', 'translator', 'interpreter'] },
  { href: '/app/reports', label: 'Operations report', roles: ['admin', 'translator', 'interpreter'] },
  { href: '/app/notifications', label: 'Notifications', roles: ['admin', 'translator', 'interpreter', 'client'] },
  { href: '/app/profile', label: 'Profile', roles: ['admin', 'translator', 'interpreter', 'client'] },
];

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  let actor;
  try {
    actor = await requireUser();
  } catch {
    redirect('/login?next=/app');
  }

  const unread = unreadCount(actor);
  const items = NAV.filter((item) => item.roles.includes(actor.role));

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href="/app" className="brand" aria-label="Sapiens workspace home">
          <GlobeMark size={20} />
          <span>
            SAPIENS
            <span className="brand__sub" style={{ color: '#8fb0d0' }}>
              Workspace
            </span>
          </span>
        </Link>

        <div>
          <div className="sidebar__label">Operations</div>
          <nav aria-label="Workspace">
            {items.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
                {item.href === '/app/notifications' && unread > 0 ? <span className="sidebar__count">{unread}</span> : null}
              </Link>
            ))}
          </nav>
        </div>

        <div className="sidebar__foot">
          <p style={{ margin: '0 0 0.4rem' }}>
            <Link href="/" style={{ color: '#cfe0f5' }}>
              ← Public site
            </Link>
          </p>
          <p className="tiny" style={{ margin: 0 }}>
            Demonstration build · sample data
          </p>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div>
            <div className="topbar__title">{ROLE_LABELS[actor.role]} workspace</div>
            <div className="tiny muted">{actor.organisation ?? actor.email}</div>
          </div>
          <div className="topbar__right">
            {unread > 0 ? (
              <Link className="badge badge--info" href="/app/notifications">
                {unread} unread
              </Link>
            ) : null}
            <div className="who">
              <span className="avatar" aria-hidden>
                {actor.name
                  .split(' ')
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase() ?? '')
                  .join('')}
              </span>
              <span>
                {actor.name}
                <br />
                <span className="tiny muted">{actor.email}</span>
              </span>
            </div>
            <form
              action={async () => {
                'use server';
                await signOut({ redirectTo: '/login?signedOut=1' });
              }}
            >
              <button className="btn btn--ghost btn--sm" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </header>

        <main className="content" id="main">
          {children}
        </main>
      </div>
    </div>
  );
}
