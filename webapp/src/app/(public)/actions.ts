'use server';

import { contactLog } from '@/services/people';
import { contactSchema, fieldErrors } from '@/lib/validation';

export type FormResult = {
  ok: boolean;
  message: string;
  fields: Record<string, string>;
};

/**
 * Public enquiry handler.
 *
 * Validation is server-side and the submission is stored rather than mailed, because this
 * build has no mail transport. No client documents are accepted through this path — the
 * quote form is the only upload surface.
 */
export async function submitEnquiry(_previous: FormResult | null, formData: FormData): Promise<FormResult> {
  const parsed = contactSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      ok: false,
      message: 'Please correct the highlighted fields and send again.',
      fields: fieldErrors(parsed.error),
    };
  }

  try {
    contactLog({
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone ?? null,
      organisation: parsed.data.organisation ?? null,
      topic: parsed.data.topic,
      message: parsed.data.message,
    });
  } catch {
    return { ok: false, message: 'The enquiry could not be recorded. Please try again.', fields: {} };
  }

  return {
    ok: true,
    message: 'Thank you — your enquiry is queued for a coordinator. We reply to the address you gave.',
    fields: {},
  };
}
