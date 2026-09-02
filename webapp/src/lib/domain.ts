/**
 * Domain vocabulary for the operations workspace.
 *
 * Statuses are the single source of truth: API routes validate transitions against these
 * maps, so an invalid workflow move is rejected server-side rather than hidden in the UI.
 */

export const ROLES = ['admin', 'translator', 'interpreter', 'client'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  translator: 'Translator',
  interpreter: 'Interpreter',
  client: 'Client',
};

/** Staff roles that can see the internal workspace; clients get the client-scoped view. */
export const STAFF_ROLES: Role[] = ['admin', 'translator', 'interpreter'];

export const PROJECT_STATUSES = [
  'intake',
  'triaged',
  'assigned',
  'in_production',
  'review',
  'delivered',
  'on_hold',
  'closed',
  'cancelled',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  intake: 'Intake',
  triaged: 'Triaged',
  assigned: 'Assigned',
  in_production: 'In production',
  review: 'In review',
  delivered: 'Delivered',
  on_hold: 'On hold',
  closed: 'Closed',
  cancelled: 'Cancelled',
};

export const PROJECT_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  intake: ['triaged', 'on_hold', 'cancelled'],
  triaged: ['assigned', 'on_hold', 'cancelled'],
  assigned: ['in_production', 'on_hold', 'cancelled'],
  in_production: ['review', 'on_hold', 'cancelled'],
  review: ['delivered', 'in_production', 'on_hold'],
  delivered: ['closed', 'review'],
  on_hold: ['triaged', 'in_production', 'cancelled'],
  closed: [],
  cancelled: [],
};

/** Terminal statuses cannot be changed, and only these two are counted as delivered. */
export const PROJECT_TERMINAL: ProjectStatus[] = ['closed', 'cancelled'];

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ASSIGNMENT_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'in_progress',
  'submitted',
  'approved',
] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  pending: 'Offered',
  accepted: 'Accepted',
  declined: 'Declined',
  in_progress: 'In progress',
  submitted: 'Submitted for review',
  approved: 'Approved',
};

export const ASSIGNMENT_TRANSITIONS: Record<AssignmentStatus, AssignmentStatus[]> = {
  pending: ['accepted', 'declined'],
  accepted: ['in_progress', 'declined'],
  declined: [],
  in_progress: ['submitted'],
  submitted: ['approved', 'in_progress'],
  approved: [],
};

export const DISCIPLINES = ['translation', 'interpreting', 'review', 'equipment'] as const;
export type Discipline = (typeof DISCIPLINES)[number];

export const QUOTE_STATUSES = ['new', 'under_review', 'quoted', 'accepted', 'declined', 'withdrawn'] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  new: 'New',
  under_review: 'Under review',
  quoted: 'Quoted',
  accepted: 'Accepted',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
};

export const QUOTE_TRANSITIONS: Record<QuoteStatus, QuoteStatus[]> = {
  new: ['under_review', 'withdrawn'],
  under_review: ['quoted', 'withdrawn', 'declined'],
  quoted: ['accepted', 'declined', 'under_review'],
  accepted: [],
  declined: [],
  withdrawn: [],
};

export const AVAILABILITY_STATES = ['available', 'limited', 'unavailable'] as const;
export type AvailabilityState = (typeof AVAILABILITY_STATES)[number];

export const EVENT_MODES = ['on_site', 'remote', 'hybrid'] as const;
export type EventMode = (typeof EVENT_MODES)[number];

export const EVENT_STATUSES = ['scheduled', 'confirmed', 'completed', 'cancelled'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const LANGUAGES = [
  { code: 'th', category: 'thai' as const },
  { code: 'en', category: 'un' as const },
  { code: 'fr', category: 'un' as const },
  { code: 'es', category: 'un' as const },
  { code: 'zh', category: 'un' as const },
  { code: 'ru', category: 'un' as const },
  { code: 'ar', category: 'un' as const },
  { code: 'ja', category: 'regional' as const },
  { code: 'ko', category: 'regional' as const },
  { code: 'id', category: 'regional' as const },
  { code: 'ms', category: 'regional' as const },
  { code: 'vi', category: 'regional' as const },
  { code: 'lo', category: 'regional' as const },
  { code: 'my', category: 'regional' as const },
  { code: 'km', category: 'regional' as const },
  { code: 'it', category: 'european' as const },
  { code: 'de', category: 'european' as const },
];

export type LanguageCategory = 'thai' | 'un' | 'regional' | 'european';

export const LANGUAGE_CATEGORY_LABELS: Record<LanguageCategory, string> = {
  thai: 'Thai',
  un: 'UN official languages',
  regional: 'Regional languages',
  european: 'Other European languages',
};

/** Interpretation modalities offered by the agency. */
export const INTERPRETATION_MODES = [
  { key: 'consecutive', label: 'Consecutive interpreting', note: 'Speech segments rendered after the speaker pauses; suits negotiations and depositions.' },
  { key: 'simultaneous', label: 'Simultaneous interpreting', note: 'Real-time rendering in booths with SI equipment; suits plenaries and large conferences.' },
  { key: 'escort', label: 'Escort interpreting', note: 'Accompanies a delegation through site visits and bilateral meetings.' },
  { key: 'whispering', label: 'Whispering (chuchotage)', note: 'Simultaneous to one or two listeners without booths.' },
  { key: 'focus_group', label: 'Focus-group interpreting', note: 'Moderated market-research sessions with multiple languages.' },
  { key: 'conference', label: 'Conference interpreting', note: 'Full roster, booths, headsets and recording for formal meetings.' },
  { key: 'teleconference', label: 'Teleconference / remote interpreting', note: 'Dial-in or video platforms for distributed participants.' },
] as const;
