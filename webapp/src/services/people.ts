import bcrypt from 'bcryptjs';
import { all, get, insert, run, transaction, update } from '@/db';
import { AuthError, type Actor, ValidationError } from '@/lib/authz';
import type { LanguageRow, PersonRow } from '@/lib/types';
import type { PasswordChangeInput, ProfileInput } from '@/lib/validation';
import { logActivity } from './audit';
import { nowIso } from '@/db';

export function listLanguages(): LanguageRow[] {
  return all<LanguageRow>(
    `SELECT id, code, name_en, name_th, category, is_demand_high, note
       FROM languages
      ORDER BY CASE category WHEN 'thai' THEN 0 WHEN 'un' THEN 1 WHEN 'regional' THEN 2 ELSE 3 END, name_en`,
  );
}

export function languageByCode(code: string): LanguageRow | undefined {
  return get<LanguageRow>(`SELECT id, code, name_en, name_th, category, is_demand_high, note FROM languages WHERE code = ?`, [code]);
}

export function listServiceKeys(): Array<{ key: string; title: string }> {
  return all<{ key: string; title: string }>(`SELECT key, title FROM services ORDER BY sort_order`);
}

export function listServices(): Array<{
  key: string;
  title: string;
  summary: string;
  detail: string;
  deliverable: string;
}> {
  return all(`SELECT key, title, summary, detail, deliverable FROM services ORDER BY sort_order`);
}

/** Roster used by the assignment picker and the public "our people" view. */
export function listLinguists(): Array<
  PersonRow & {
    languages: string;
    open_assignments: number;
    booked_hours: number;
  }
> {
  return all(
    `SELECT u.id, u.name, u.email, u.role, u.organisation, u.phone, u.bio, u.is_active,
            (SELECT GROUP_CONCAT(l.name_en, ', ')
               FROM user_languages ul JOIN languages l ON l.id = ul.language_id
              WHERE ul.user_id = u.id) AS languages,
            (SELECT COUNT(1) FROM assignments a
              WHERE a.user_id = u.id AND a.status IN ('pending','accepted','in_progress')) AS open_assignments,
            (SELECT COALESCE(SUM(a.allocated_hours), 0) FROM assignments a
              WHERE a.user_id = u.id AND a.status IN ('accepted','in_progress','submitted')) AS booked_hours
       FROM users u
      WHERE u.role IN ('admin','translator','interpreter')
      ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'translator' THEN 1 ELSE 2 END, u.name`,
  );
}

export type Profile = PersonRow & {
  languages: Array<{ code: string; name_en: string; skill: string; proficiency: string }>;
};

export function profileFor(actor: Actor): Profile {
  const person = get<PersonRow>(
    `SELECT id, name, email, role, organisation, phone, bio, is_active
       FROM users WHERE id = ?`,
    [actor.id],
  );
  if (!person) throw new AuthError(401, 'Your account is no longer active.');
  const languages = all<{ code: string; name_en: string; skill: string; proficiency: string }>(
    `SELECT l.code, l.name_en, ul.skill, ul.proficiency
       FROM user_languages ul
       JOIN languages l ON l.id = ul.language_id
      WHERE ul.user_id = ?
      ORDER BY CASE ul.proficiency WHEN 'native' THEN 0 WHEN 'fluent' THEN 1 ELSE 2 END, l.name_en`,
    [actor.id],
  );
  return { ...person, languages };
}

export function updateProfile(actor: Actor, input: ProfileInput): Profile {
  const wanted = input.preferredLanguages ?? [];
  const unknown = wanted.filter((code) => !languageByCode(code));
  if (unknown.length > 0) {
    throw new ValidationError(`Unknown language code(s): ${unknown.join(', ')}.`, {
      preferredLanguages: 'Pick languages from the catalogue.',
    });
  }

  transaction(() => {
    update('UPDATE users SET name = ?, phone = ?, organisation = ?, bio = ? WHERE id = ?', [
      input.name,
      input.phone ?? null,
      input.organisation ?? null,
      input.bio ?? null,
      actor.id,
    ]);

    if (wanted.length > 0) {
      run('DELETE FROM user_languages WHERE user_id = ?', [actor.id]);
      for (const code of wanted) {
        const language = languageByCode(code)!;
        insert(
          `INSERT INTO user_languages (user_id, language_id, skill, proficiency)
           VALUES (?, ?, 'both', ?)
           ON CONFLICT DO NOTHING`,
          [actor.id, language.id, code === 'th' || code === 'en' ? 'fluent' : 'working'],
        );
      }
    }
    logActivity({ actorId: actor.id, entity: 'profile', entityId: actor.id, action: 'updated', detail: 'Profile and language preferences saved.' });
  });

  return profileFor(actor);
}

export function changePassword(actor: Actor, input: PasswordChangeInput): void {
  const row = get<{ password_hash: string }>(`SELECT password_hash FROM users WHERE id = ?`, [actor.id]);
  if (!row) throw new AuthError(401, 'Your account is no longer active.');
  if (!bcrypt.compareSync(input.currentPassword, row.password_hash)) {
    throw new ValidationError('Your current password is not correct.', { currentPassword: 'Incorrect password.' });
  }
  if (input.currentPassword === input.newPassword) {
    throw new ValidationError('Choose a different password.', { newPassword: 'Must differ from the current password.' });
  }
  run('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(input.newPassword, 10), actor.id]);
  logActivity({ actorId: actor.id, entity: 'profile', entityId: actor.id, action: 'password_changed', detail: 'Password updated.' });
}

export function findUserByEmail(email: string): PersonRow | undefined {
  return get<PersonRow>(
    `SELECT id, name, email, role, organisation, phone, bio, is_active FROM users WHERE lower(email) = ?`,
    [email.trim().toLowerCase()],
  );
}

export function findUserById(id: number): PersonRow | undefined {
  return get<PersonRow>(`SELECT id, name, email, role, organisation, phone, bio, is_active FROM users WHERE id = ?`, [id]);
}

export function setActiveFlag(actor: Actor, userId: number, active: boolean): void {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can activate or deactivate accounts.');
  if (userId === actor.id) throw new ValidationError('You cannot deactivate your own account.', { form: 'Ask another administrator.' });
  run('UPDATE users SET is_active = ? WHERE id = ?', [active ? 1 : 0, userId]);
  logActivity({
    actorId: actor.id,
    entity: 'profile',
    entityId: userId,
    action: active ? 'activated' : 'deactivated',
    detail: `Account ${active ? 're-activated' : 'deactivated'}.`,
  });
}

export function contactLog(input: {
  name: string;
  email: string;
  phone: string | null;
  organisation: string | null;
  topic: string;
  message: string;
}): number {
  return insert(
    `INSERT INTO contact_messages (name, email, phone, organisation, topic, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'new', ?)`,
    [input.name, input.email, input.phone, input.organisation, input.topic, input.message, nowIso()],
  );
}

export function listContactMessages(limit = 50): Array<{
  id: number;
  name: string;
  email: string;
  organisation: string | null;
  topic: string;
  message: string;
  status: string;
  created_at: string;
}> {
  return all(
    `SELECT id, name, email, organisation, topic, message, status, created_at
       FROM contact_messages ORDER BY id DESC LIMIT ?`,
    [limit],
  );
}

export function setContactStatus(actor: Actor, id: number, status: 'new' | 'acknowledged' | 'closed'): void {
  if (actor.role !== 'admin') throw new AuthError(403, 'Only administrators can triage enquiries.');
  run('UPDATE contact_messages SET status = ? WHERE id = ?', [status, id]);
}
