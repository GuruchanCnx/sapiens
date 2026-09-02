import Link from 'next/link';
import { requireUser } from '@/lib/authz';
import { markAllNotificationsAction, markOneNotificationAction } from '../actions';
import { ActionForm } from '@/components/ActionForm';
import { EmptyState, PageHead } from '@/components/ui';
import { notificationsFor, unreadCount } from '@/services/workspace';
import { relativeTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const actor = await requireUser();
  const { filter } = await searchParams;
  const unreadOnly = filter === 'unread';

  const items = notificationsFor(actor, !unreadOnly);
  const unread = unreadCount(actor);

  return (
    <>
      <PageHead
        title="Notifications"
        description="Assignment offers, status changes and schedule events addressed to you."
        actions={
          <div className="row" style={{ gap: '0.4rem' }}>
            <Link className={`badge ${unreadOnly ? 'badge--info' : ''}`} href="/app/notifications">
              All
            </Link>
            <Link className={`badge ${unreadOnly ? 'badge--info' : ''}`} href="/app/notifications?filter=unread">
              Unread · {unread}
            </Link>
            {unread > 0 ? (
              <ActionForm action={markAllNotificationsAction} submitLabel="Mark all read" submitClassName="btn btn--ghost btn--sm" />
            ) : null}
          </div>
        }
      />

      <div className="panel">
        {items.length === 0 ? (
          <EmptyState
            title="Nothing to read"
            body={unreadOnly ? 'You are up to date.' : 'You will be notified when work is offered to you or a project you follow changes.'}
          />
        ) : (
          <ul className="feed">
            {items.map((row) => (
              <li key={row.id}>
                <span className="feed__icon" aria-hidden style={row.read_at ? undefined : { background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}>
                  {row.read_at ? '·' : '!'}
                </span>
                <span>
                  <div className="row" style={{ gap: '0.5rem' }}>
                    <span className={row.read_at ? '' : 'bold'}>{row.title}</span>
                    <span className="badge">{row.kind}</span>
                    <span className="tiny muted" style={{ marginLeft: 'auto' }}>
                      {relativeTime(row.created_at)}
                    </span>
                  </div>
                  {row.body ? <div className="feed__time">{row.body}</div> : null}
                  <div className="row" style={{ gap: '0.6rem', marginTop: '0.3rem' }}>
                    {row.link ? (
                      <Link href={row.link} className="small">
                        Open
                      </Link>
                    ) : null}
                    {!row.read_at ? (
                      <ActionForm action={markOneNotificationAction} submitLabel="Mark read" submitClassName="btn btn--ghost btn--sm" showResult={false}>
                        <input type="hidden" name="notificationId" value={row.id} />
                      </ActionForm>
                    ) : null}
                  </div>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {items.length > 0 ? (
        <p className="tiny muted">
          Notifications are per account and never shared; the list is scoped to your user id in the query itself.
        </p>
      ) : null}
    </>
  );
}
