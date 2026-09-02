'use client';

import { useActionState } from 'react';
import { submitEnquiry, type FormResult } from '@/app/(public)/actions';

const TOPICS = [
  { value: 'translation', label: 'Document or literary translation' },
  { value: 'interpretation', label: 'Interpreting (any modality)' },
  { value: 'conference', label: 'Conference, seminar, training or exhibition' },
  { value: 'equipment', label: 'Interpretation equipment' },
  { value: 'training', label: 'Training, editing or consultancy' },
  { value: 'other', label: 'Something else' },
];

export function ContactForm() {
  const [state, formAction, pending] = useActionState<FormResult | null, FormData>(submitEnquiry, null);

  return (
    <form className="card" action={formAction} style={{ display: 'grid', gap: '0.2rem' }}>
      <h2 style={{ fontSize: '1.15rem' }}>Send an enquiry</h2>
      <p className="muted small">
        For a priced estimate use the <a href="/quote">quote request form</a> — it captures language pair, deadline and
        the documents themselves.
      </p>

      {state ? (
        <p className={`notice ${state.ok ? 'notice--ok' : 'notice--bad'}`} role="status">
          {state.message}
        </p>
      ) : null}

      <div className="field-row">
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" className="input" required maxLength={120} aria-invalid={!!state?.fields.name} />
          {state?.fields.name ? <span className="form-error">{state.fields.name}</span> : null}
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" className="input" required aria-invalid={!!state?.fields.email} />
          {state?.fields.email ? <span className="form-error">{state.fields.email}</span> : null}
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="phone">Phone (optional)</label>
          <input id="phone" name="phone" className="input" maxLength={40} />
        </div>
        <div className="field">
          <label htmlFor="organisation">Organisation (optional)</label>
          <input id="organisation" name="organisation" className="input" maxLength={160} />
        </div>
      </div>

      <div className="field">
        <label htmlFor="topic">Subject</label>
        <select id="topic" name="topic" className="select" required defaultValue="translation">
          {TOPICS.map((topic) => (
            <option key={topic.value} value={topic.value}>
              {topic.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="message">What do you need?</label>
        <textarea
          id="message"
          name="message"
          className="textarea"
          rows={6}
          required
          minLength={20}
          maxLength={4000}
          placeholder="Languages needed, event dates and venue, document volume, any terminology constraints."
          aria-invalid={!!state?.fields.message}
        />
        {state?.fields.message ? <span className="form-error">{state.fields.message}</span> : null}
        <small>20–4,000 characters.</small>
      </div>

      <button className="btn btn--primary" type="submit" disabled={pending}>
        {pending ? 'Sending…' : 'Send enquiry'}
      </button>
    </form>
  );
}
