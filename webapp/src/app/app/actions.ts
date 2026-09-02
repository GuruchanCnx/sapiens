'use server';

import { revalidatePath } from 'next/cache';
import type { ActionState } from '@/components/ActionForm';
import { AuthError, ValidationError, requireAdmin, requireUser } from '@/lib/authz';
import {
  assignmentCreateSchema,
  assignmentUpdateSchema,
  availabilityBulkSchema,
  availabilitySchema,
  eventCreateSchema,
  passwordChangeSchema,
  profileSchema,
  projectCreateSchema,
  projectStatusSchema,
  quoteStatusSchema,
  fieldErrors,
} from '@/lib/validation';
import { changeProjectStatus, createProject, updateProjectFields } from '@/services/projects';
import { offerAssignment, updateAssignment, withdrawAssignment } from '@/services/assignments';
import { createEvent, saveAvailability, saveAvailabilityRange, setEventStatus } from '@/services/schedule';
import { updateQuoteStatus } from '@/services/quotes';
import { changePassword, updateProfile } from '@/services/people';
import { markAllNotificationsRead, markNotificationRead } from '@/services/workspace';
import { openProjectFromQuote } from '@/services/projects';
import { PROJECT_TRANSITIONS, type ProjectStatus } from '@/lib/domain';

/**
 * Workspace mutations.
 *
 * Each action re-validates its input with the same zod schemas the REST routes use, then
 * delegates to a service. Nothing here trusts the form: roles, transition legality and row
 * ownership are all re-checked server-side, so a hand-edited request changes nothing.
 */

function str(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function num(formData: FormData, key: string): number | undefined {
  const raw = str(formData, key);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function revalidateWorkspace(): void {
  revalidatePath('/app', 'layout');
  revalidatePath('/');
}

async function executeAsync(operation: () => Promise<string | void> | string | void): Promise<ActionState> {
  try {
    const message = await operation();
    revalidateWorkspace();
    return { ok: true, message: typeof message === 'string' ? message : 'Saved.' };
  } catch (error) {
    if (error instanceof ValidationError) {
      return { ok: false, message: error.message || 'The request was rejected.' };
    }
    if (error instanceof AuthError) {
      return { ok: false, message: error.message };
    }
    console.error('[workspace-action]', error);
    return { ok: false, message: 'That could not be saved. Check the values and try again.' };
  }
}

export async function createProjectAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireAdmin();
    const parsed = projectCreateSchema.safeParse({
      title: str(formData, 'title'),
      clientName: str(formData, 'clientName'),
      serviceKey: str(formData, 'serviceKey'),
      sourceLanguage: str(formData, 'sourceLanguage'),
      targetLanguage: str(formData, 'targetLanguage'),
      priority: str(formData, 'priority') ?? 'normal',
      dueDate: str(formData, 'dueDate') ?? null,
      wordCount: num(formData, 'wordCount') ?? null,
      fieldOfWork: str(formData, 'fieldOfWork') ?? null,
      instructions: str(formData, 'instructions') ?? null,
      clientUserId: num(formData, 'clientUserId') ?? null,
    });
    if (!parsed.success) {
      const fields = fieldErrors(parsed.error);
      throw new ValidationError(Object.values(fields)[0] ?? 'Check the form.', fields);
    }
    const project = createProject(parsed.data, actor);
    return `Opened ${project.code}.`;
  });
}

export async function updateProjectAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireAdmin();
    const projectId = num(formData, 'projectId');
    if (!projectId) throw new ValidationError('Missing project.');
    const patch = {
      title: str(formData, 'title'),
      clientName: str(formData, 'clientName'),
      dueDate: str(formData, 'dueDate') ?? null,
      wordCount: num(formData, 'wordCount') ?? null,
      fieldOfWork: str(formData, 'fieldOfWork') ?? null,
      instructions: str(formData, 'instructions') ?? null,
    };
    // Drop undefined keys so the service sees only what was actually submitted.
    const submitted = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    updateProjectFields(actor, projectId, submitted as Partial<import('@/lib/validation').ProjectCreateInput>);
    return 'Project details updated.';
  });
}

export async function setProjectStatusAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireAdmin();
    const projectId = num(formData, 'projectId');
    const status = str(formData, 'status') as ProjectStatus | undefined;
    if (!projectId || !status) throw new ValidationError('Choose a status first.');
    const note = str(formData, 'note');
    const parsed = projectStatusSchema.safeParse({ status, note: note ?? undefined });
    if (!parsed.success) throw new ValidationError('That status is not allowed.');
    const project = changeProjectStatus(actor, projectId, parsed.data.status, parsed.data.note ?? null);
    const next = PROJECT_TRANSITIONS[project.status] ?? [];
    return `Moved to ${parsed.data.status.replace(/_/g, ' ')}.${next.length === 0 ? ' No further transitions.' : ''}`;
  });
}

export async function offerAssignmentAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireAdmin();
    const parsed = assignmentCreateSchema.safeParse({
      projectId: str(formData, 'projectId'),
      userId: str(formData, 'userId'),
      discipline: str(formData, 'discipline'),
      allocatedHours: str(formData, 'allocatedHours') ?? undefined,
      notes: str(formData, 'notes'),
    });
    if (!parsed.success) {
      const fields = fieldErrors(parsed.error);
      throw new ValidationError(Object.values(fields)[0] ?? 'Project, person and role are all required.', fields);
    }
    const assignment = offerAssignment(actor, parsed.data);
    return `Offer sent to ${assignment.user_name}.`;
  });
}

export async function setAssignmentStatusAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireUser();
    const id = num(formData, 'assignmentId');
    const status = str(formData, 'status');
    if (!id || !status) throw new ValidationError('Choose a status first.');
    const parsed = assignmentUpdateSchema.safeParse({ status, notes: str(formData, 'notes') });
    if (!parsed.success) throw new ValidationError('That status is not available for this assignment.');
    updateAssignment(actor, id, parsed.data);
    return `Assignment marked ${status.replace(/_/g, ' ')}.`;
  });
}

export async function withdrawAssignmentAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireAdmin();
    const id = num(formData, 'assignmentId');
    if (!id) throw new ValidationError('Missing assignment.');
    withdrawAssignment(actor, id);
    return 'Offer withdrawn.';
  });
}

export async function saveAvailabilityAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireUser();
    const parsed = availabilitySchema.safeParse({
      day: str(formData, 'day'),
      state: str(formData, 'state'),
      capacityHours: num(formData, 'capacityHours') ?? 8,
      note: str(formData, 'note') ?? undefined,
    });
    if (!parsed.success) throw new ValidationError(fieldErrors(parsed.error).day ?? 'Check the day and state.');
    saveAvailability(actor, parsed.data);
    return `${parsed.data.day} set to ${parsed.data.state}.`;
  });
}

export async function saveAvailabilityRangeAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireUser();
    const parsed = availabilityBulkSchema.safeParse({
      from: str(formData, 'from'),
      days: num(formData, 'days') ?? 5,
      state: str(formData, 'state'),
      capacityHours: num(formData, 'capacityHours') ?? 8,
      note: str(formData, 'note') ?? undefined,
      userId: str(formData, 'userId') ? num(formData, 'userId') : undefined,
    });
    if (!parsed.success) throw new ValidationError(fieldErrors(parsed.error).from ?? 'Check the range.');
    const written = saveAvailabilityRange(actor, parsed.data);
    return `${written} working day(s) updated.`;
  });
}

export async function createEventAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireUser();
    const parsed = eventCreateSchema.safeParse({
      title: str(formData, 'title'),
      venue: str(formData, 'venue'),
      mode: str(formData, 'mode') ?? 'on_site',
      startsAt: str(formData, 'startsAt'),
      endsAt: str(formData, 'endsAt'),
      languages: str(formData, 'languages'),
      equipment: str(formData, 'equipment') ?? undefined,
      status: str(formData, 'status') ?? 'scheduled',
      notes: str(formData, 'notes') ?? undefined,
      projectId: str(formData, 'projectId') ? num(formData, 'projectId') : undefined,
    });
    if (!parsed.success) {
      const fields = fieldErrors(parsed.error);
      throw new ValidationError(Object.values(fields)[0] ?? 'Check the event details.', fields);
    }
    createEvent(actor, parsed.data);
    return 'Event scheduled.';
  });
}

export async function setEventStatusAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireAdmin();
    const id = num(formData, 'eventId');
    const status = str(formData, 'status');
    if (!id || !status || !['scheduled', 'confirmed', 'completed', 'cancelled'].includes(status)) {
      throw new ValidationError('Choose an allowed status.');
    }
    setEventStatus(actor, id, status as 'confirmed');
    return `Event marked ${status}.`;
  });
}

export async function setQuoteStatusAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireAdmin();
    const id = num(formData, 'quoteId');
    const status = str(formData, 'status');
    if (!id || !status) throw new ValidationError('Choose a status first.');
    const parsed = quoteStatusSchema.safeParse({ status, reviewNotes: str(formData, 'reviewNotes') });
    if (!parsed.success) throw new ValidationError('That status is not allowed from the current one.');
    const quote = updateQuoteStatus(actor, id, parsed.data.status, parsed.data.reviewNotes ?? null);
    return `${quote.reference} → ${parsed.data.status.replace(/_/g, ' ')}.`;
  });
}

export async function openProjectFromQuoteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireAdmin();
    const quoteId = num(formData, 'quoteId');
    if (!quoteId) throw new ValidationError('Missing quote.');
    const project = openProjectFromQuote(actor, quoteId);
    return `Opened ${project.code} from the accepted request.`;
  });
}

export async function saveProfileAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireUser();
    const selected = formData.getAll('preferredLanguages').filter((value): value is string => typeof value === 'string');
    const parsed = profileSchema.safeParse({
      name: str(formData, 'name'),
      phone: str(formData, 'phone') ?? undefined,
      organisation: str(formData, 'organisation') ?? undefined,
      bio: str(formData, 'bio') ?? undefined,
      preferredLanguages: selected,
    });
    if (!parsed.success) {
      const fields = fieldErrors(parsed.error);
      throw new ValidationError(Object.values(fields)[0] ?? 'Check the form.', fields);
    }
    updateProfile(actor, parsed.data);
    return 'Profile saved.';
  });
}

export async function changePasswordAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireUser();
    const parsed = passwordChangeSchema.safeParse({
      currentPassword: str(formData, 'currentPassword'),
      newPassword: str(formData, 'newPassword'),
    });
    if (!parsed.success) {
      const fields = fieldErrors(parsed.error);
      throw new ValidationError(fields.newPassword ?? 'Choose a stronger password.', fields);
    }
    changePassword(actor, parsed.data);
    return 'Password changed. Use it at your next sign-in.';
  });
}

export async function markAllNotificationsAction(): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireUser();
    const marked = markAllNotificationsRead(actor);
    return `${marked} marked as read.`;
  });
}

export async function markOneNotificationAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return executeAsync(async () => {
    const actor = await requireUser();
    const id = num(formData, 'notificationId');
    if (!id) throw new ValidationError('Missing notification.');
    markNotificationRead(actor, id);
    return 'Marked as read.';
  });
}

