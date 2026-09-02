import Link from 'next/link';
import {
  ASSIGNMENT_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  QUOTE_STATUS_LABELS,
  type AssignmentStatus,
  type Priority,
  type ProjectStatus,
  type QuoteStatus,
} from '@/lib/domain';

/** Presentation primitives shared by the public site and the workspace. */

type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'navy' | 'neutral';

const PROJECT_TONES: Record<ProjectStatus, Tone> = {
  intake: 'neutral',
  triaged: 'neutral',
  assigned: 'info',
  in_production: 'info',
  review: 'warn',
  delivered: 'ok',
  on_hold: 'warn',
  closed: 'ok',
  cancelled: 'bad',
};

const ASSIGNMENT_TONES: Record<AssignmentStatus, Tone> = {
  pending: 'warn',
  accepted: 'info',
  declined: 'bad',
  in_progress: 'info',
  submitted: 'warn',
  approved: 'ok',
};

const QUOTE_TONES: Record<QuoteStatus, Tone> = {
  new: 'info',
  under_review: 'warn',
  quoted: 'navy',
  accepted: 'ok',
  declined: 'bad',
  withdrawn: 'neutral',
};

const EVENT_TONES: Record<string, Tone> = {
  scheduled: 'neutral',
  confirmed: 'info',
  completed: 'ok',
  cancelled: 'bad',
};

export function ProjectBadge({ status }: { status: ProjectStatus }) {
  return (
    <span className={`badge badge--${PROJECT_TONES[status]}`}>
      <span className="dot" aria-hidden />
      {PROJECT_STATUS_LABELS[status]}
    </span>
  );
}

export function AssignmentBadge({ status }: { status: AssignmentStatus }) {
  return (
    <span className={`badge badge--${ASSIGNMENT_TONES[status]}`}>
      <span className="dot" aria-hidden />
      {ASSIGNMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function QuoteBadge({ status }: { status: QuoteStatus }) {
  return (
    <span className={`badge badge--${QUOTE_TONES[status]}`}>
      <span className="dot" aria-hidden />
      {QUOTE_STATUS_LABELS[status]}
    </span>
  );
}

export function EventBadge({ status }: { status: string }) {
  return <span className={`badge badge--${EVENT_TONES[status] ?? 'neutral'}`}>{status}</span>;
}

const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  const tone: Tone = priority === 'urgent' ? 'bad' : priority === 'high' ? 'warn' : 'neutral';
  return <span className={`badge badge--${tone}`}>{PRIORITY_LABELS[priority]} priority</span>;
}

export function LanguagePair({
  source,
  target,
  sourceName,
  targetName,
}: {
  source: string;
  target: string;
  sourceName?: string | null;
  targetName?: string | null;
}) {
  const label = `${sourceName ?? source.toUpperCase()} → ${targetName ?? target.toUpperCase()}`;
  return (
    <span className="nowrap" title={label}>
      <span className="mono">{source.toUpperCase()}</span>
      <span aria-hidden className="muted">
        {' → '}
      </span>
      <span className="mono">{target.toUpperCase()}</span>
    </span>
  );
}

export function Metric({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'ok' | 'warn' | 'bad' | 'neutral';
}) {
  return (
    <div className="metric" data-tone={tone}>
      <div className="metric__label">{label}</div>
      <div className="metric__value">{value}</div>
      {hint ? <div className="metric__hint">{hint}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  flush = false,
  id,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  flush?: boolean;
  id?: string;
}) {
  return (
    <section className="panel" aria-labelledby={id}>
      <header className="panel__head">
        <h2>{title}</h2>
        {action ? <div style={{ marginLeft: 'auto' }}>{action}</div> : null}
      </header>
      <div className={`panel__body${flush ? ' panel__body--flush' : ''}`}>{children}</div>
    </section>
  );
}

export function PageHead({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="empty">
      <p className="bold" style={{ margin: '0 0 0.2rem', color: 'var(--navy)' }}>
        {title}
      </p>
      <p style={{ margin: 0 }}>{body}</p>
      {action ? (
        <p style={{ margin: '0.8rem 0 0' }}>
          <Link className="btn btn--ghost btn--sm" href={action.href}>
            {action.label}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

/** Deterministic 0–100 width for the inline bar charts (no chart library needed). */
export function barWidth(value: number, max: number): string {
  if (!Number.isFinite(max) || max <= 0) return '0%';
  return `${Math.round((Math.max(0, value) / max) * 100)}%`;
}
