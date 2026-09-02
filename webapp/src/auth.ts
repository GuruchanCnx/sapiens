import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { get } from '@/db';
import { loginSchema } from '@/lib/validation';
import type { Role } from '@/lib/domain';

/**
 * Session shape.
 *
 * `id` is the numeric users.id carried as a string, because Auth.js types `User.id` as
 * `string` and widening it to `number` in an augmentation makes the property `never`.
 * `requireUser()` narrows it back to a number for the service layer.
 */
export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  organisation: string | null;
};

declare module 'next-auth' {
  interface Session {
    user: SessionUser;
  }

  /**
   * `AdapterUser.id` is a string by Auth.js convention, so the numeric primary key is
   * carried as a string through `authorize` and narrowed back to a number in `jwt`.
   */
  interface User {
    id: string;
    role: Role;
    organisation: string | null;
  }
}

declare module '@auth/core/types' {
  interface Session {
    user: SessionUser;
  }

  interface User {
    id: string;
    role: Role;
    organisation: string | null;
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    role: Role;
    organisation: string | null;
  }
}

type UserRow = {
  id: number;
  email: string;
  name: string;
  role: Role;
  password_hash: string;
  organisation: string | null;
  is_active: number;
};

/**
 * Very small in-process throttle for failed password checks.
 *
 * This is a courtesy limit for the MVP, not a defence: a single Node process has no
 * shared counter across instances and forgets everything on restart. Production belongs
 * behind the identity provider's own lockout plus edge rate limiting (see README).
 */
const failures = new Map<string, { count: number; firstAt: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;

function throttled(key: string): boolean {
  const entry = failures.get(key);
  if (!entry) return false;
  if (Date.now() - entry.firstAt > WINDOW_MS) {
    failures.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function recordFailure(key: string): void {
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.firstAt > WINDOW_MS) {
    failures.set(key, { count: 1, firstAt: Date.now() });
    return;
  }
  failures.set(key, { count: entry.count + 1, firstAt: entry.firstAt });
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Credentials sign-in issues an encrypted JWT session; no database adapter is involved,
  // so the client never receives the password hash and the app runs without a mail server.
  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
  pages: { signIn: '/login' },
  trustHost: true,
  providers: [
    Credentials({
      id: 'credentials',
      name: 'Sapiens workspace',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const email = parsed.data.email.toLowerCase();
        const ip =
          request?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
          request?.headers.get('x-real-ip') ||
          'local';
        const key = `${ip}:${email}`;
        if (throttled(key)) return null;

        const row = get<UserRow>(
          `SELECT id, email, name, role, password_hash, organisation, is_active
             FROM users WHERE lower(email) = ?`,
          [email],
        );
        if (!row || !row.is_active) {
          recordFailure(key);
          return null;
        }

        let valid = false;
        try {
          valid = await bcrypt.compare(parsed.data.password, row.password_hash);
        } catch {
          valid = false;
        }
        if (!valid) {
          recordFailure(key);
          return null;
        }

        failures.delete(key);
        return {
          id: String(row.id),
          email: row.email,
          name: row.name,
          role: row.role,
          organisation: row.organisation,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        // Auth.js stores `user.id` in `token.sub`; only the role claims are added here.
        token.role = user.role;
        token.name = user.name;
        token.email = user.email;
        token.organisation = user.organisation ?? null;
      }
      return token;
    },
    session({ session, token }) {
      // Assign field-by-field: `session.user` is `AdapterUser & SessionUser`, so replacing
      // the whole object would drop AdapterUser's required fields.
      if (session.user) {
        session.user.id = token.sub ?? '';
        session.user.name = token.name ?? '';
        session.user.email = token.email ?? '';
        session.user.role = token.role ?? 'client';
        session.user.organisation = token.organisation ?? null;
      }
      return session;
    },
  },
});
