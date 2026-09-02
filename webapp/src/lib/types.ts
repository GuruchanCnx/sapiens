import type {
  AssignmentStatus,
  AvailabilityState,
  Discipline,
  EventMode,
  EventStatus,
  Priority,
  ProjectStatus,
  QuoteStatus,
  Role,
} from './domain';

export type ProjectRow = {
  id: number;
  code: string;
  title: string;
  client_name: string;
  client_user_id: number | null;
  service_key: string;
  service_title: string | null;
  source_language: string;
  target_language: string;
  source_language_name: string | null;
  target_language_name: string | null;
  status: ProjectStatus;
  priority: Priority;
  due_date: string | null;
  word_count: number | null;
  field_of_work: string | null;
  instructions: string | null;
  on_time: number | null;
  created_at: string;
  updated_at: string;
  assignment_count?: number;
  open_assignment_count?: number;
  assignee_names?: string | null;
};

export type AssignmentRow = {
  id: number;
  project_id: number;
  project_code: string | null;
  project_title: string | null;
  project_status: ProjectStatus | null;
  project_due: string | null;
  user_id: number;
  user_name: string;
  user_role: Role;
  discipline: Discipline;
  status: AssignmentStatus;
  allocated_hours: number | null;
  notes: string | null;
  updated_at: string;
};

export type QuoteRow = {
  id: number;
  reference: string;
  contact_name: string;
  contact_email: string;
  phone: string | null;
  organisation: string | null;
  service_key: string;
  service_title: string | null;
  source_language: string;
  target_language: string;
  project_context: string;
  word_count: number | null;
  deadline: string | null;
  status: QuoteStatus;
  review_notes: string | null;
  handled_by_name: string | null;
  created_at: string;
  updated_at: string;
  attachment_count?: number;
};

export type QuoteAttachmentRow = {
  id: number;
  quote_id: number;
  filename: string;
  stored_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  created_at: string;
};

export type EventRow = {
  id: number;
  project_id: number | null;
  project_code: string | null;
  title: string;
  venue: string;
  mode: EventMode;
  starts_at: string;
  ends_at: string;
  languages: string;
  equipment: string | null;
  status: EventStatus;
  notes: string | null;
  roster?: Array<{ id: number; name: string; discipline: Discipline }>;
};

export type AvailabilityRow = {
  id: number;
  user_id: number;
  user_name: string;
  user_role: Role;
  day: string;
  state: AvailabilityState;
  capacity_hours: number;
  note: string | null;
};

export type NotificationRow = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export type ActivityRow = {
  id: number;
  actor_name: string | null;
  entity: string;
  entity_id: number;
  action: string;
  detail: string | null;
  created_at: string;
};

export type LanguageRow = {
  id: number;
  code: string;
  name_en: string;
  name_th: string;
  category: 'thai' | 'un' | 'regional' | 'european';
  is_demand_high: number;
  note: string | null;
};

export type PersonRow = {
  id: number;
  name: string;
  email: string;
  role: Role;
  organisation: string | null;
  phone: string | null;
  bio: string | null;
  is_active: number;
};
