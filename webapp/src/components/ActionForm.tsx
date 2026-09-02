'use client';

import { useActionState } from 'react';
import { useRouter } from 'next/navigation';

export type ActionState = { ok: boolean; message?: string } | null;

/**
 * One small client wrapper so every workspace mutation gets: pending state, an inline
 * result message, and a refresh of the server-rendered data behind it. The action itself
 * runs on the server and re-validates everything.
 */
export function ActionForm({
  action,
  children,
  className,
  submitLabel = 'Save',
  submitClassName = 'btn btn--primary btn--sm',
  showResult = true,
  resetOnSuccess = false,
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  children?: React.ReactNode;
  className?: string;
  submitLabel?: string;
  submitClassName?: string;
  showResult?: boolean;
  resetOnSuccess?: boolean;
}) {
  const router = useRouter();

  const [state, formAction, pending] = useActionState<ActionState, FormData>(async (previous, formData) => {
    const next = await action(previous, formData);
    router.refresh();
    return next;
  }, null);

  return (
    <form
      action={formAction}
      className={className}
      onSubmitCapture={(event) => {
        if (!resetOnSuccess) return;
        // Reset after a successful submit so the form is ready for the next entry.
        const form = event.currentTarget;
        queueMicrotask(() => {
          if (form.dataset.result === 'ok') form.reset();
        });
      }}
      data-result={state?.ok ? 'ok' : state ? 'error' : undefined}
    >
      {children}
      <div className="row" style={{ marginTop: state?.message && showResult ? '0.6rem' : 0, alignItems: 'center' }}>
        <button className={submitClassName} type="submit" disabled={pending}>
          {pending ? 'Working…' : submitLabel}
        </button>
        {showResult && state?.message ? (
          <span className={`tiny ${state.ok ? 'muted' : 'form-error'}`} role="status">
            {state.message}
          </span>
        ) : null}
      </div>
    </form>
  );
}
