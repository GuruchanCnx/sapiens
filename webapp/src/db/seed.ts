import type { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { nowIso, bool, makeReference } from '../lib/utils';

/**
 * Demo content for the runnable MVP.
 *
 * Everything here is synthetic sample data used to make the workspace exercisable. The
 * service, language and modality vocabulary is derived from the legacy public site — see
 * `LEGACY_SITE_RESEARCH.md`. Client names are fictional stand-ins, not real customers.
 */

const STAFF_PASSWORD_FALLBACK = 'demo123';

export type SeedSummary = {
  seeded: boolean;
  users: number;
  projects: number;
  /** Populated only for the admin account when no SEED_ADMIN_PASSWORD was supplied. */
  generatedAdminPassword?: string;
};

let lastSummary: SeedSummary | null = null;

export function lastSeedSummary(): SeedSummary | null {
  return lastSummary;
}

function staffPassword(): string {
  return process.env.DEMO_STAFF_PASSWORD && process.env.DEMO_STAFF_PASSWORD.length > 0
    ? process.env.DEMO_STAFF_PASSWORD
    : STAFF_PASSWORD_FALLBACK;
}

function adminPassword(): { password: string; generated: boolean } {
  const fromEnv = process.env.SEED_ADMIN_PASSWORD;
  if (fromEnv && fromEnv.trim().length > 0) return { password: fromEnv.trim(), generated: false };
  return { password: crypto.randomBytes(18).toString('base64url'), generated: true };
}

function isoDay(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const copy = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return copy.toISOString().slice(0, 10);
}

function isoStamp(offsetDays: number, hour: number, minute = 0): string {
  const day = isoDay(offsetDays);
  return new Date(
    `${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`,
  ).toISOString();
}

const LANGUAGES = [
  ['th', 'Thai', 'ภาษาไทย', 'thai', 1, 'Source and target for all domestic government and private-sector work.'],
  ['en', 'English', 'ภาษาอังกฤษ', 'un', 1, 'UN official language.'],
  ['fr', 'French', 'ภาษาฝรั่งเศส', 'un', 1, 'UN official language; diplomatic and treaty work.'],
  ['es', 'Spanish', 'ภาษาสเปน', 'un', 0, 'UN official language.'],
  ['zh', 'Mandarin Chinese', 'ภาษาจีนกลาง', 'un', 1, 'UN official language; heavy trade demand.'],
  ['ru', 'Russian', 'ภาษารัสเซีย', 'un', 0, 'UN official language.'],
  ['ar', 'Arabic', 'ภาษาอาหรับ', 'un', 1, 'UN official language; legal and energy sectors.'],
  ['ja', 'Japanese', 'ภาษาญี่ปุ่น', 'regional', 1, 'Automotive, manufacturing and JICA-related work.'],
  ['ko', 'Korean', 'ภาษาเกาหลี', 'regional', 0, 'Electronics and cultural content.'],
  ['id', 'Bahasa Indonesia', 'ภาษาบาฮาซาอินโดนีเซีย', 'regional', 1, 'ASEAN regional coverage.'],
  ['ms', 'Bahasa Melayu', 'ภาษาบาฮาซามาลายู', 'regional', 0, 'ASEAN regional coverage.'],
  ['vi', 'Vietnamese', 'ภาษาเวียดนาม', 'regional', 0, 'ASEAN regional coverage.'],
  ['lo', 'Lao', 'ภาษาลาว', 'regional', 0, 'Cross-border and development-sector work.'],
  ['my', 'Burmese', 'ภาษาพม่า', 'regional', 0, 'Cross-border and development-sector work.'],
  ['km', 'Khmer', 'ภาษาเขมร', 'regional', 0, 'Cross-border and development-sector work.'],
  ['it', 'Italian', 'ภาษาอิตาลี', 'european', 0, 'Other Indo-European languages offered on request.'],
  ['de', 'German', 'ภาษาเยอรมัน', 'european', 1, 'Engineering certification and legalisation.'],
] as const;

const SERVICES = [
  [
    'translation',
    'Document & literary translation',
    'All types of translation for the public and private sectors, at national and international level.',
    'Academic reports, institutional documentation, literature (fiction and non-fiction), business and commercial material, and technical content. Translators are native speakers of the target language with subject-matter experience in liberal arts, science, social, economic and political domains, public administration, foreign affairs, business, commerce and technology. Accuracy, completeness and punctuality are the standing commitments.',
    'Translated target files with subject-matter review',
    1,
  ],
  [
    'interpretation',
    'Interpreting services',
    'Consecutive, simultaneous, escort, whispering, focus-group, conference and teleconference interpreting.',
    'Interpreting demands high-level listening, speaking, reading and writing skill. Interpreters are matched to the assignment subject — economic, social and political spheres, international trade, law, science and technology, and medicine — and are expected to carry content, register, emotion and cross-cultural sensitivity rather than words alone. Available in Thai, all six UN official languages and the regional languages listed, for national and international meetings.',
    'Rostered interpreters, booths and headsets where required',
    2,
  ],
  [
    'conference',
    'Conference & event management',
    'Planning and management of conferences, seminars, training events and exhibitions.',
    'Comprehensive event support in the format the client needs. Experienced coordinators work closely with the client so that recommendations translate into a successful event, with meticulous planning and expenditure kept within the agreed budget — including international-scale meetings.',
    'Event plan, venue logistics and on-site coordination',
    3,
  ],
  [
    'equipment',
    'Interpretation equipment',
    'Modern interpretation tools and equipment, including a state-of-the-art SI system.',
    'Equipment supplied and serviced to match the size and configuration of the meeting: portable simultaneous-interpretation systems, infrared or radio distribution, booths, receiver headsets and microphones, scaled to the client’s requirements and preferences.',
    'Delivered, set-up and supervised equipment package',
    4,
  ],
  [
    'training',
    'Training, editing & consultancy',
    'Programmes for individuals entering translation and interpreting, and for instructors.',
    'Individual or group training customised to specific requirements, delivered independently or jointly with specialist educational institutions. For early-career translators: skills development, subject and language consultancy, and editing services that improve accuracy and literary quality. Programmes also exist for secondary and tertiary instructors covering curriculum, instruction, evaluation and teaching technique.',
    'Course programme, materials and feedback report',
    5,
  ],
] as const;

type NewUser = {
  email: string;
  name: string;
  role: 'admin' | 'translator' | 'interpreter' | 'client';
  organisation: string | null;
  phone: string | null;
  bio: string | null;
  languages: Array<[string, 'source' | 'target' | 'both', 'native' | 'fluent' | 'working']>;
};

const USERS: Array<NewUser & { password: 'admin' | 'staff' }> = [
  {
    email: 'admin@sapiens.agency',
    name: 'Sueb-Sak Sirijaraya',
    role: 'admin',
    organisation: 'Sapiens International Corporation',
    phone: '+66 2 300 3800',
    bio: 'Coordinates assignment capacity, quote handling and client escalations.',
    languages: [
      ['th', 'both' as const, 'native'],
      ['en', 'both' as const, 'fluent'],
      ['fr', 'both' as const, 'working'],
    ],
    password: 'admin',
  },
  {
    email: 'elena@sapiens.agency',
    name: 'Elena Rossi',
    role: 'translator',
    organisation: null,
    phone: null,
    bio: 'Legal and institutional translation; EU and treaty documentation.',
    languages: [
      ['en', 'both' as const, 'native'],
      ['it', 'both' as const, 'native'],
      ['fr', 'both' as const, 'fluent'],
      ['de', 'target' as const, 'working'],
      ['th', 'target' as const, 'working'],
    ],
    password: 'staff',
  },
  {
    email: 'marcus@sapiens.agency',
    name: 'Marcus Klein',
    role: 'interpreter',
    organisation: null,
    phone: null,
    bio: 'Conference and plenary interpreting; SI booth and whispering rosters.',
    languages: [
      ['de', 'both' as const, 'native'],
      ['en', 'both' as const, 'fluent'],
      ['fr', 'both' as const, 'fluent'],
      ['ru', 'target' as const, 'working'],
      ['zh', 'target' as const, 'working'],
    ],
    password: 'staff',
  },
  {
    email: 'aisha@sapiens.agency',
    name: 'Aisha Khan',
    role: 'translator',
    organisation: null,
    phone: null,
    bio: 'Medical, life-sciences and regulatory documentation.',
    languages: [
      ['en', 'both' as const, 'native'],
      ['ar', 'both' as const, 'fluent'],
      ['fr', 'target' as const, 'working'],
      ['th', 'target' as const, 'working'],
    ],
    password: 'staff',
  },
  {
    email: 'yuki@sapiens.agency',
    name: 'Yuki Tanaka',
    role: 'interpreter',
    organisation: null,
    phone: null,
    bio: 'Escort and teleconference interpreting; ASEAN regional delegations.',
    languages: [
      ['ja', 'both' as const, 'native'],
      ['en', 'both' as const, 'fluent'],
      ['th', 'target' as const, 'working'],
      ['id', 'target' as const, 'working'],
    ],
    password: 'staff',
  },
  {
    email: 'client@sapiens.agency',
    name: 'Pornchai Aree',
    role: 'client',
    organisation: 'Ministry liaison office',
    phone: '+66 2 555 0134',
    bio: 'Sample client account used to review the client-side workspace.',
    languages: [
      ['th', 'both' as const, 'native'],
      ['en', 'both' as const, 'fluent'],
    ],
    password: 'staff',
  },
];

export function seedIfEmpty(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(1) AS count FROM users').get() as { count: number | bigint };
  if (Number(existing.count) > 0) return;

  const created = nowIso();
  const admin = adminPassword();
  const staff = staffPassword();
  const hash = (plain: string) => bcrypt.hashSync(plain, 10);

  const languageId = new Map<string, number>();
  const userId = new Map<string, number>();

  let projectCount = 0;

  db.exec('BEGIN');
  try {
    for (const [code, nameEn, nameTh, category, demand, note] of LANGUAGES) {
      const result = db
        .prepare(
          `INSERT INTO languages (code, name_en, name_th, category, is_demand_high, note)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(code, nameEn, nameTh, category, bool(demand === 1), note);
      languageId.set(code, Number(result.lastInsertRowid));
    }

    for (const row of SERVICES) {
      db.prepare(
        `INSERT INTO services (key, title, summary, detail, deliverable, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(row[0], row[1], row[2], row[3], row[4], row[5]);
    }

    for (const user of USERS) {
      const plain = user.password === 'admin' ? admin.password : staff;
      const result = db
        .prepare(
          `INSERT INTO users (email, name, role, password_hash, organisation, phone, bio, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        )
        .run(
          user.email.toLowerCase(),
          user.name,
          user.role,
          hash(plain),
          user.organisation,
          user.phone,
          user.bio,
          created,
        );
      const id = Number(result.lastInsertRowid);
      userId.set(user.email.toLowerCase(), id);
      for (const [code, skill, proficiency] of user.languages) {
        const langId = languageId.get(code);
        if (!langId) continue;
        db.prepare(
          `INSERT INTO user_languages (user_id, language_id, skill, proficiency) VALUES (?, ?, ?, ?)`,
        ).run(id, langId, skill, proficiency);
      }
    }

    const adminId = userId.get('admin@sapiens.agency')!;
    const elenaId = userId.get('elena@sapiens.agency')!;
    const marcusId = userId.get('marcus@sapiens.agency')!;
    const aishaId = userId.get('aisha@sapiens.agency')!;
    const yukiId = userId.get('yuki@sapiens.agency')!;
    const clientId = userId.get('client@sapiens.agency')!;

    const projects = [
      {
        code: 'SAP-2026-0411',
        title: 'Ministerial communiqué & annexes',
        clientName: 'Ministry liaison office',
        clientUserId: clientId,
        service: 'translation',
        source: 'th',
        target: 'en',
        status: 'in_production',
        priority: 'high',
        due: isoDay(6),
        words: 18_400,
        field: 'Public administration',
        instructions: 'Follow the ministry’s established English equivalents; keep Thai titles in brackets on first use.',
        onTime: null,
      },
      {
        code: 'SAP-2026-0402',
        title: 'Clinical trial protocol, amendment 3',
        clientName: 'Siam Bio Pharma',
        clientUserId: null,
        service: 'translation',
        source: 'en',
        target: 'th',
        status: 'review',
        priority: 'urgent',
        due: isoDay(2),
        words: 42_100,
        field: 'Medical & life sciences',
        instructions: 'Regulatory register. Maintain ICH E6 terminology already agreed in amendment 2.',
        onTime: null,
      },
      {
        code: 'SAP-2026-0398',
        title: 'Parliamentary hearing — two-way floor interpreting',
        clientName: 'Parliamentary secretariat',
        clientUserId: null,
        service: 'interpretation',
        source: 'en',
        target: 'th',
        status: 'assigned',
        priority: 'normal',
        due: isoDay(12),
        words: null,
        field: 'Legislative',
        instructions: 'Consecutive for opening statements, simultaneous for the panel session; two booths required.',
        onTime: null,
      },
      {
        code: 'SAP-2026-0390',
        title: 'Delegation escort interpreting, Chiang Mai site visits',
        clientName: 'Regional trade board',
        clientUserId: null,
        service: 'interpretation',
        source: 'ja',
        target: 'th',
        status: 'delivered',
        priority: 'normal',
        due: isoDay(-4),
        words: null,
        field: 'Trade & industry',
        instructions: 'Escort for a 9-person delegation over three days, including one factory tour.',
        onTime: 1,
      },
      {
        code: 'SAP-2026-0377',
        title: 'Patent family national phase entry',
        clientName: 'Northlight IP',
        clientUserId: null,
        service: 'translation',
        source: 'de',
        target: 'th',
        status: 'triaged',
        priority: 'normal',
        due: isoDay(21),
        words: 26_950,
        field: 'Legal & IP',
        instructions: 'Claims must retain antecedent basis exactly; use the client’s Thai claim template.',
        onTime: null,
      },
      {
        code: 'SAP-2026-0366',
        title: 'Regional portal localisation, phases 1–2',
        clientName: 'Andaman Logistics',
        clientUserId: null,
        service: 'translation',
        source: 'en',
        target: 'id',
        status: 'on_hold',
        priority: 'low',
        due: isoDay(35),
        words: 61_300,
        field: 'Technology',
        instructions: 'Awaiting client confirmation of the glossary and of string extraction for phase 2.',
        onTime: null,
      },
      {
        code: 'SAP-2026-0341',
        title: 'Arbitration award, certified copy',
        clientName: 'Private arbitration panel',
        clientUserId: null,
        service: 'translation',
        source: 'fr',
        target: 'en',
        status: 'closed',
        priority: 'high',
        due: isoDay(-26),
        words: 9_800,
        field: 'Legal',
        instructions: 'Sworn translation with translator’s certificate and page pairing to the French original.',
        onTime: 1,
      },
      {
        code: 'SAP-2026-0330',
        title: 'Executive briefing — teleconference relay',
        clientName: 'Siam Bio Pharma',
        clientUserId: null,
        service: 'interpretation',
        source: 'zh',
        target: 'en',
        status: 'cancelled',
        priority: 'normal',
        due: isoDay(-12),
        words: null,
        field: 'Corporate',
        instructions: 'Client postponed the board briefing; released the roster before the event date.',
        onTime: null,
      },
    ];

    const projectIdByCode = new Map<string, number>();
    for (const project of projects) {
      const result = db
        .prepare(
          `INSERT INTO projects (
             code, title, client_name, client_user_id, service_key, source_language, target_language,
             status, priority, due_date, word_count, field_of_work, instructions, on_time,
             created_by, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          project.code,
          project.title,
          project.clientName,
          project.clientUserId,
          project.service,
          project.source,
          project.target,
          project.status,
          project.priority,
          project.due,
          project.words,
          project.field,
          project.instructions,
          project.onTime,
          adminId,
          created,
          created,
        );
      projectIdByCode.set(project.code, Number(result.lastInsertRowid));
      projectCount += 1;
    }

    const assignments: Array<[string, number, string, string, number | null, string | null]> = [
      ['SAP-2026-0411', elenaId, 'translation', 'in_progress', 22, 'Batch 1 of 3 delivered; batch 2 with reviewer.'],
      ['SAP-2026-0402', aishaId, 'translation', 'submitted', 40, 'Complete, flagged 12 queries in the amendment log.'],
      ['SAP-2026-0402', elenaId, 'review', 'in_progress', 12, 'Terminology review against amendment 2 glossary.'],
      ['SAP-2026-0398', marcusId, 'interpreting', 'accepted', 16, 'Booth A; needs a partner for the panel session.'],
      ['SAP-2026-0398', yukiId, 'interpreting', 'pending', 16, null],
      ['SAP-2026-0390', yukiId, 'interpreting', 'approved', 24, 'Client feedback: excellent field terminology.'],
      ['SAP-2026-0377', elenaId, 'translation', 'pending', 30, 'Awaiting confirmation of availability for the 21st.'],
      ['SAP-2026-0341', elenaId, 'translation', 'approved', 14, null],
    ];
    for (const [code, user, discipline, status, hours, notes] of assignments) {
      const projectId = projectIdByCode.get(code);
      if (!projectId) continue;
      db.prepare(
        `INSERT INTO assignments (project_id, user_id, discipline, status, allocated_hours, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(projectId, user, discipline, status, hours, notes, created, created);
    }

    const availability: Array<
      [number, string, 'available' | 'limited' | 'unavailable', number, string | null]
    > = [];
    for (let offset = 0; offset < 10; offset += 1) {
      const day = isoDay(offset);
      const marcusOffDuty = offset >= 4 && offset <= 6;
      const aishaLimited = offset % 3 === 0;
      const yukiAvailable = offset % 2 === 0;
      availability.push([elenaId, day, 'available', 6, null]);
      availability.push([aishaId, day, aishaLimited ? 'limited' : 'available', aishaLimited ? 3 : 7, null]);
      availability.push([
        marcusId,
        day,
        marcusOffDuty ? 'unavailable' : 'available',
        marcusOffDuty ? 0 : 8,
        offset === 5 ? 'Booth duty, all day.' : null,
      ]);
      availability.push([yukiId, day, yukiAvailable ? 'available' : 'limited', yukiAvailable ? 8 : 4, null]);
    }
    for (const [user, day, state, hours, note] of availability) {
      db.prepare(
        `INSERT INTO availability (user_id, day, state, capacity_hours, note) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id, day) DO NOTHING`,
      ).run(user, day, state, hours, note);
    }

    const events = [
      {
        code: 'SAP-2026-0398',
        title: 'Parliamentary hearing — day 1',
        venue: 'Parliament Complex, Bangkok — Room 301',
        mode: 'on_site',
        start: isoStamp(12, 9, 0),
        end: isoStamp(12, 17, 0),
        languages: 'TH ⇄ EN',
        equipment: '2 booths, SI system, 120 receivers',
        status: 'scheduled',
        notes: 'Two technicians on site; booth layout confirmed with the secretariat.',
      },
      {
        code: 'SAP-2026-0398',
        title: 'Parliamentary hearing — day 2',
        venue: 'Parliament Complex, Bangkok — Room 301',
        mode: 'on_site',
        start: isoStamp(13, 9, 0),
        end: isoStamp(13, 15, 0),
        languages: 'TH ⇄ EN',
        equipment: '2 booths, SI system, 120 receivers',
        status: 'scheduled',
        notes: 'Panel session only.',
      },
      {
        code: 'SAP-2026-0377',
        title: 'Kick-off call with Northlight IP',
        venue: 'Video conference',
        mode: 'remote',
        start: isoStamp(3, 14, 30),
        end: isoStamp(3, 15, 15),
        languages: 'DE → TH',
        equipment: null,
        status: 'confirmed',
        notes: 'Agree claim templates and query log format.',
      },
      {
        code: 'SAP-2026-0390',
        title: 'Delegation wrap-up — Chiang Mai',
        venue: 'Regional trade board office',
        mode: 'on_site',
        start: isoStamp(-4, 16, 0),
        end: isoStamp(-4, 17, 0),
        languages: 'JA ⇄ TH',
        equipment: null,
        status: 'completed',
        notes: 'Handover of glossary updates to the client.',
      },
    ];
    for (const event of events) {
      db.prepare(
        `INSERT INTO events (project_id, title, venue, mode, starts_at, ends_at, languages, equipment, status, notes, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        projectIdByCode.get(event.code) ?? null,
        event.title,
        event.venue,
        event.mode,
        event.start,
        event.end,
        event.languages,
        event.equipment,
        event.status,
        event.notes,
        adminId,
        created,
      );
    }

    const quotes = [
      {
        ref: makeReference('Q'),
        name: 'Kanokporn Chai',
        email: 'kanokporn@andt.gov.example',
        phone: '+66 2 111 2233',
        org: 'Department of Trade Promotion',
        service: 'translation',
        source: 'th',
        target: 'en',
        context:
          'Annual report plus six annexes for publication in English. Approximately 24,000 words. Need sworn certification for two chapters.',
        words: 24_000,
        deadline: isoDay(18),
        status: 'new',
        notes: null,
        handled: null,
      },
      {
        ref: makeReference('Q'),
        name: 'David Feld',
        email: 'd.feld@brightsolar.example',
        phone: null,
        org: 'Bright Solar GmbH',
        service: 'interpretation',
        source: 'de',
        target: 'th',
        context:
          'Two-day technical due-diligence visit to the Rayong plant, including a site tour. Consecutive for meetings, escort for the plant walk-through.',
        words: null,
        deadline: isoDay(27),
        status: 'under_review',
        notes: 'Confirm whether the client needs the interpreter for the plant walk-through days as well.',
        handled: adminId,
      },
      {
        ref: makeReference('Q'),
        name: 'Malee Suwan',
        email: 'malee@andamanlogistics.example',
        phone: '+66 76 200 118',
        org: 'Andaman Logistics',
        service: 'equipment',
        source: 'en',
        target: 'th',
        context:
          'Regional partner conference for 180 delegates, three working languages. Requesting booth rental with headsets and a technician for three days.',
        words: null,
        deadline: isoDay(45),
        status: 'quoted',
        notes: 'Quoted: 3 booths, SI system, 200 receivers, 2 technicians, 3 days. Valid 30 days.',
        handled: adminId,
      },
      {
        ref: makeReference('Q'),
        name: 'Siriporn Wongsakul',
        email: 'siriporn@legalfirm.example',
        phone: null,
        org: 'Siam Legal Partners',
        service: 'translation',
        source: 'fr',
        target: 'th',
        context: 'Arbitration award, 60 pages, certified copy needed for enforcement filing.',
        words: 11_500,
        deadline: isoDay(-6),
        status: 'accepted',
        notes: 'Accepted. Opened as SAP-2026-0341.',
        handled: adminId,
      },
    ];
    for (const quote of quotes) {
      db.prepare(
        `INSERT INTO quote_requests (
            reference, contact_name, contact_email, phone, organisation, service_key,
            source_language, target_language, project_context, word_count, deadline,
            status, review_notes, handled_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        quote.ref,
        quote.name,
        quote.email.toLowerCase(),
        quote.phone,
        quote.org,
        quote.service,
        quote.source,
        quote.target,
        quote.context,
        quote.words,
        quote.deadline,
        quote.status,
        quote.notes,
        quote.handled,
        created,
        created,
      );
    }

    const messages = [
      {
        name: 'Anan Prasert',
        email: 'anan.prasert@university.example',
        phone: '+66 81 234 5678',
        org: 'Faculty of Liberal Arts',
        topic: 'training',
        message:
          'We would like to discuss a joint translation training programme for second-year students, covering both theory and practical assignment work.',
        status: 'new',
      },
      {
        name: 'Claire Dubois',
        email: 'c.dubois@geneva-legal.example',
        phone: null,
        org: 'Geneva Legal Desk',
        topic: 'interpretation',
        message:
          'Requesting a whispering interpreter for a three-hour deposition in Bangkok, plus a French-to-Thai certified translation of the exhibits.',
        status: 'acknowledged',
      },
    ];
    for (const message of messages) {
      db.prepare(
        `INSERT INTO contact_messages (name, email, phone, organisation, topic, message, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(message.name, message.email, message.phone, message.org, message.topic, message.message, message.status, created);
    }

    const notifications = [
      [aishaId, 'assignment', 'Translation submitted for review', 'SAP-2026-0402 amendment 3 is now with Elena for terminology review.', '/app/projects/' + projectIdByCode.get('SAP-2026-0402'), 1],
      [elenaId, 'review', 'Review task waiting', 'Clinical trial protocol amendment 3 needs terminology review before the client deadline in 2 days.', '/app/projects/' + projectIdByCode.get('SAP-2026-0402'), 0],
      [elenaId, 'assignment', 'Offer not yet answered', 'Patent family national phase entry (SAP-2026-0377) is offered to you.', '/app/assignments', 0],
      [marcusId, 'event', 'Booth duty overlaps your roster', 'Hearing day 1 is confirmed for the same period as your existing assignment.', '/app/schedule', 0],
      [clientId, 'project', 'Your communiqué is in production', 'SAP-2026-0411 batch 1 of 3 has been delivered; batch 2 is scheduled.', '/app/projects/' + projectIdByCode.get('SAP-2026-0411'), 0],
      [adminId, 'quote', 'New quote request', 'Department of Trade Promotion requested a translation quote.', '/app/quotes', 0],
    ] as const;
    for (const [user, kind, title, body, link, read] of notifications) {
      db.prepare(
        `INSERT INTO notifications (user_id, kind, title, body, link, read_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(user, kind, title, body, link, read ? created : null, created);
    }

    const activity = [
      [adminId, 'project', projectIdByCode.get('SAP-2026-0411')!, 'status_changed', 'Moved from assigned to in production.'],
      [aishaId, 'assignment', 2, 'submitted', 'Amendment 3 translation submitted for review.'],
      [elenaId, 'assignment', 1, 'updated', 'Batch 1 of 3 delivered.'],
      [adminId, 'quote', 1, 'created', 'Inbound quote request from Department of Trade Promotion.'],
      [marcusId, 'event', 1, 'confirmed', 'Booth and roster confirmed for hearing day 1.'],
    ] as const;
    for (const [actor, entity, entityId, action, detail] of activity) {
      db.prepare(
        `INSERT INTO activity_log (actor_id, entity, entity_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(actor, entity, entityId, action, detail, created);
    }

    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }

  const summary: SeedSummary = {
    seeded: true,
    users: USERS.length,
    projects: projectCount,
    generatedAdminPassword: admin.generated ? admin.password : undefined,
  };
  lastSummary = summary;

  if (admin.generated) {
    // Printed once, at first bootstrap, so the demo admin is not a published constant.
    console.log(
      `[sapiens] Seeded admin@sapiens.agency with a generated password: ${admin.password}\n` +
        `[sapiens] Sign in now, then set SEED_ADMIN_PASSWORD and reseed, or change the password in /app/profile.`,
    );
  }
  console.log(
    `[sapiens] Demo database seeded (${USERS.length} users, ${projectCount} projects). ` +
      `Staff/client accounts use DEMO_STAFF_PASSWORD${staff === STAFF_PASSWORD_FALLBACK ? ` (default "${STAFF_PASSWORD_FALLBACK}")` : ''}.`,
  );
}
