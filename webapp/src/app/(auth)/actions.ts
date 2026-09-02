'use server';

import { AuthError } from 'next-auth';
import { signIn } from '@/auth';
import { loginSchema } from '@/lib/validation';
import type { ActionState } from '@/components/ActionForm';

/**
 * Credentials sign-in for the workspace.
 *
 * The message is deliberately vague: whether the account exists is not something a public
 * form should reveal. Repeated failures are throttled in the provider (see src/auth.ts).
 */
export async function authenticate(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, message: 'Enter an email address and a password.' };
  }

  const next = typeof formData.get('next') === 'string' ? (formData.get('next') as string) : '/app';
  const safeNext = next.startsWith('/app') ? next : '/app';

  try {
    await signIn('credentials', { email: parsed.data.email, password: parsed.data.password, redirectTo: safeNext });
    return { ok: true, message: 'Signed in.' };
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, message: 'Those credentials were not recognised, or too many attempts have been made.' };
    }
    // Successful sign-in completes with a redirect that must be allowed to propagate.
    throw error;
  }
}
