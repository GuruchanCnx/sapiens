import { NextResponse } from 'next/server';
import { get, databasePath } from '@/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Read-only connectivity check used by the smoke test; no PII in the response. */
export async function GET() {
  const counts = get<{ users: number; projects: number; quotes: number }>(
    `SELECT
       (SELECT COUNT(1) FROM users) AS users,
       (SELECT COUNT(1) FROM projects) AS projects,
       (SELECT COUNT(1) FROM quote_requests) AS quotes`,
  );
  return NextResponse.json({ ok: true, driver: 'node:sqlite', counts: counts ?? null });
}
