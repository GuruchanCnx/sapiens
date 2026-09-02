import { z } from 'zod';
import {
  ASSIGNMENT_STATUSES,
  AVAILABILITY_STATES,
  DISCIPLINES,
  EVENT_MODES,
  EVENT_STATUSES,
  PRIORITIES,
  PROJECT_STATUSES,
  QUOTE_STATUSES,
  ROLES,
} from './domain';

/**
 * Server-side validation for every write path. The public forms are convenience
 * only; these schemas are what actually protects the data.
 */

export const emailSchema = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .email('Enter a valid email address.');

const trimmed = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`);

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal(''))
    .transform((value) => (value && value.length > 0 ? value : null));

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date format YYYY-MM-DD.');

const isoDateTime = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/, 'Use the date-time format YYYY-MM-DDTHH:mm.');

const languageCode = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{2}(-[a-z]{2,4})?$/, 'Use an ISO language code such as "th" or "en-GB".');

export const contactSchema = z.object({
  name: trimmed(2, 120, 'Name'),
  email: emailSchema,
  phone: optionalTrimmed(40),
  organisation: optionalTrimmed(160),
  topic: z.enum(['translation', 'interpretation', 'conference', 'equipment', 'training', 'other']),
  message: trimmed(20, 4000, 'Message'),
});
export type ContactInput = z.infer<typeof contactSchema>;

export const quoteSchema = z.object({
  contactName: trimmed(2, 120, 'Contact name'),
  contactEmail: emailSchema,
  phone: optionalTrimmed(40),
  organisation: optionalTrimmed(160),
  serviceKey: z.enum(['translation', 'interpretation', 'conference', 'equipment', 'training']),
  sourceLanguage: languageCode,
  targetLanguage: languageCode,
  projectContext: trimmed(20, 4000, 'Project context'),
  wordCount: z.coerce.number().int().min(1).max(20_000_000).nullable().optional(),
  deadline: isoDate.nullable().optional(),
}).refine((value) => value.sourceLanguage !== value.targetLanguage, {
  message: 'Source and target language must differ.',
  path: ['targetLanguage'],
});
export type QuoteInput = z.infer<typeof quoteSchema>;

export const quoteStatusSchema = z.object({
  status: z.enum(QUOTE_STATUSES),
  reviewNotes: optionalTrimmed(2000),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.').max(200),
});

export const projectCreateSchema = z.object({
  title: trimmed(3, 180, 'Title'),
  clientName: trimmed(2, 160, 'Client'),
  serviceKey: z.enum(['translation', 'interpretation', 'conference', 'equipment', 'training']),
  sourceLanguage: languageCode,
  targetLanguage: languageCode,
  priority: z.enum(PRIORITIES).default('normal'),
  dueDate: isoDate.nullable().optional(),
  wordCount: z.coerce.number().int().min(1).max(20_000_000).nullable().optional(),
  fieldOfWork: optionalTrimmed(120),
  instructions: optionalTrimmed(4000),
  clientUserId: z.coerce.number().int().positive().nullable().optional(),
}).refine((value) => value.sourceLanguage !== value.targetLanguage, {
  message: 'Source and target language must differ.',
  path: ['targetLanguage'],
});
export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;

export const projectUpdateSchema = z.object({
  title: trimmed(3, 180, 'Title').optional(),
  clientName: trimmed(2, 160, 'Client').optional(),
  serviceKey: z.enum(['translation', 'interpretation', 'conference', 'equipment', 'training']).optional(),
  sourceLanguage: languageCode.optional(),
  targetLanguage: languageCode.optional(),
  priority: z.enum(PRIORITIES).optional(),
  dueDate: isoDate.nullable().optional(),
  wordCount: z.coerce.number().int().min(1).max(20_000_000).nullable().optional(),
  fieldOfWork: optionalTrimmed(120).optional(),
  instructions: optionalTrimmed(4000).optional(),
});

export const projectStatusSchema = z.object({
  status: z.enum(PROJECT_STATUSES),
  note: optionalTrimmed(500),
});

export const assignmentCreateSchema = z.object({
  projectId: z.coerce.number().int().positive(),
  userId: z.coerce.number().int().positive(),
  discipline: z.enum(DISCIPLINES),
  allocatedHours: z.coerce.number().min(0).max(997).nullable().optional(),
  notes: optionalTrimmed(1000),
});

export const assignmentUpdateSchema = z.object({
  status: z.enum(ASSIGNMENT_STATUSES).optional(),
  allocatedHours: z.coerce.number().min(0).max(997).nullable().optional(),
  notes: optionalTrimmed(1000).optional(),
});

export type AvailabilityInput = z.infer<typeof availabilitySchema>;
export type AvailabilityBulkInput = z.infer<typeof availabilityBulkSchema>;

export const availabilitySchema = z.object({
  day: isoDate,
  state: z.enum(AVAILABILITY_STATES),
  capacityHours: z.coerce.number().min(0).max(24).default(8),
  note: optionalTrimmed(300),
});

export const availabilityBulkSchema = z.object({
  from: isoDate,
  days: z.coerce.number().int().min(1).max(31).default(5),
  state: z.enum(AVAILABILITY_STATES),
  capacityHours: z.coerce.number().min(0).max(24).default(8),
  note: optionalTrimmed(300),
});

export const eventCreateSchema = z.object({
  title: trimmed(3, 180, 'Title'),
  venue: trimmed(2, 200, 'Venue'),
  mode: z.enum(EVENT_MODES).default('on_site'),
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  languages: z.string().trim().min(2).max(120),
  equipment: optionalTrimmed(300),
  status: z.enum(EVENT_STATUSES).default('scheduled'),
  notes: optionalTrimmed(2000),
  projectId: z.coerce.number().int().positive().nullable().optional(),
}).refine((value) => new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime(), {
  message: 'End time must be after the start time.',
  path: ['endsAt'],
});
export type EventCreateInput = z.infer<typeof eventCreateSchema>;

export const profileSchema = z.object({
  name: trimmed(2, 120, 'Name'),
  phone: optionalTrimmed(40),
  organisation: optionalTrimmed(160),
  bio: optionalTrimmed(1000),
  preferredLanguages: z.array(languageCode).max(12).default([]),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z
    .string()
    .min(12, 'Use at least 12 characters.')
    .max(200)
    .refine((value) => /[a-zA-Z]/.test(value) && /\d/.test(value), 'Use both letters and digits.'),
});

export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

export const roleSchema = z.enum(ROLES);

/** Rejects the placeholder passwords the demo ships with, for real deployments. */
export const WEAK_SEED_PASSWORDS = new Set(['demo123', 'changeme', 'password']);

/** Parse and return a single error message keyed by field for form rendering. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
