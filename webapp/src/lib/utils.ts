/** Small helpers with no database dependency, shared by the db layer and the UI. */

export function nowIso(): string {
  return new Date().toISOString();
}

export function bool(value: unknown): number {
  return value ? 1 : 0;
}

export function nullable(value: string | null | undefined): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

/** Stable, human-readable reference such as `SAP-2026-0417`. */
export function makeReference(prefix: string): string {
  const year = new Date().getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 8999);
  return `${prefix}-${year}-${suffix}`;
}

export function toIsoDay(date: Date): string {
  const copy = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return copy.toISOString().slice(0, 10);
}

export function todayIsoDay(): string {
  return toIsoDay(new Date());
}

export function addDaysIsoDay(days: number, from: Date = new Date()): string {
  const next = new Date(from.getTime());
  next.setDate(next.getDate() + days);
  return toIsoDay(next);
}

export function addMonthsIsoDay(months: number, from: Date = new Date()): string {
  const next = new Date(from.getTime());
  next.setMonth(next.getMonth() + months);
  return toIsoDay(next);
}

/** `2026-09-02T13:30` for `<input type="datetime-local">`. */
export function toDateTimeLocal(date: Date): string {
  const copy = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return copy.toISOString().slice(0, 16);
}

export function formatDay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diffMinutes = Math.round((then - Date.now()) / 60_000);
  const absolute = Math.abs(diffMinutes);
  const scale = absolute >= 1_0080 ? 'week' : absolute >= 1_440 ? 'day' : absolute >= 60 ? 'hour' : 'minute';
  const value =
    scale === 'week' ? Math.round(absolute / 1_0080) : scale === 'day' ? Math.round(absolute / 1_440) : scale === 'hour' ? Math.round(absolute / 60) : absolute;
  const unit = value === 1 ? scale : `${scale}s`;
  return diffMinutes >= 0 ? `in ${value} ${unit}` : `${value} ${unit} ago`;
}

/** Days until a due date; negative means overdue. */
export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = new Date(`${iso.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today.getTime()) / 86_400_000);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('en').format(value);
}

export function humanSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function safeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'document';
  const cleaned = base
    .normalize('NFKD')
    .replace(/[^\w.\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : 'document';
}
