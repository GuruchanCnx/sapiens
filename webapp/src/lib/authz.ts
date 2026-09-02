import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { STAFF_ROLES, type Role } from '@/lib/domain';

/**
 * Authorization helpers. Every route handler and mutating server action goes through one
 * of these, so "who may do this" lives in exactly one place.
 */

export class AuthError extends Error {
  constructor(
    readonly status: 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

export class ValidationError extends Error {
  readonly fields: Record<string, string>;
  constructor(message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ValidationError';
    this.fields = fields;
  }
}

export type Actor = {
  id: number;
  email: string;
  name: string;
  role: Role;
  organisation: string | null;
};

export async function requireUser(): Promise<Actor> {
  const session = await auth();
  const rawId = Number(session?.user?.id);
  if (!session?.user || !Number.isInteger(rawId) || rawId <= 0) {
    throw new AuthError(401, 'Sign in to continue.');
  }
  return {
    id: rawId,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
    organisation: session.user.organisation,
  };
}

export async function requireRole(roles: Role[]): Promise<Actor> {
  const actor = await requireUser();
  if (!roles.includes(actor.role)) {
    throw new AuthError(403, `This action requires one of: ${roles.join(', ')}.`);
  }
  return actor;
}

export async function requireStaff(): Promise<Actor> {
  return requireRole(STAFF_ROLES);
}

export async function requireAdmin(): Promise<Actor> {
  return requireRole(['admin']);
}

/** Translate an AuthError/ValidationError into the API response; rethrow anything else. */
export function apiError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    const status = error.status === 401 ? 401 : 403;
    return NextResponse.json({ error: error.message }, { status, headers: status === 401 ? { 'WWW-Authenticate': 'session' } : undefined });
  }
  if (error instanceof ValidationError) {
    return NextResponse.json({ error: error.message, fields: error.fields }, { status: 400 });
  }
  return NextResponse.json({ error: 'The request could not be completed.' }, { status: 500 });
}

export function isStaff(role: Role): boolean {
  return STAFF_ROLES.includes(role);
}

/**
 * Row-scope predicate for project visibility.
 *
 * admin/translator/interpreter work the whole queue; a client only ever sees the projects
 * raised for their own account. The predicate is appended to the WHERE clause of every
 * project query rather than filtered after the fact, so scoping cannot be bypassed by
 * pagination or search.
 */
export function projectScope(actor: Actor): { clause: string; params: Array<string | number> } {
  if (actor.role === 'client') {
    return { clause: ' AND p.client_user_id = ?', params: [actor.id] };
  }
  return { clause: '', params: [] };
}
