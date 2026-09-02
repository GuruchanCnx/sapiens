import { json, parseMultipart, parseWith, route } from '@/lib/api';
import { contactSchema } from '@/lib/validation';
import { contactLog } from '@/services/people';
import { get } from '@/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/contact — public enquiry intake.
 *
 * A deliberately small honeypot-free surface: it records the message, and nothing else.
 */
export const POST = route(async (request) => {
  const contentType = request.headers.get('content-type') ?? '';
  const values = contentType.includes('multipart/form-data')
    ? (await parseMultipart(request)).values
    : await request.json();

  const input = await parseWith(contactSchema, values);

  // Reject obvious form spam before writing: identical name and message body.
  if (input.name.toLowerCase() === input.message.trim().toLowerCase()) {
    return json({ ok: false, error: 'The message looks automated.' }, { status: 400 });
  }

  const id = contactLog({
    name: input.name,
    email: input.email,
    phone: input.phone ?? null,
    organisation: input.organisation ?? null,
    topic: input.topic,
    message: input.message,
  });

  const stored = get(`SELECT id, status, created_at FROM contact_messages WHERE id = ?`, [id]);
  return json({ ok: true, received: stored }, { status: 201 });
});
