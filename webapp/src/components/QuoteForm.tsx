'use client';

import { useMemo, useRef, useState } from 'react';

type Choice = { value: string; label: string };

const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = '.pdf,.doc,.docx,.odt,.rtf,.txt,.md,.xls,.xlsx,.csv,.ppt,.pptx,.srt,.vtt,.po,.xliff';

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Structured quote request with drag-and-drop documents.
 *
 * The browser-side checks below are for immediate feedback only; the server repeats every
 * one of them (type, size, count, extension) before a byte is written to disk.
 */
export function QuoteForm({
  languages,
  services,
  presetService,
  userName,
}: {
  languages: Choice[];
  services: Choice[];
  presetService?: string | null;
  userName?: string | null;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<null | { ok: boolean; message: string; reference?: string; fields?: Record<string, string> }>(
    null,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const rejected = useMemo(() => {
    const allowed = ACCEPTED.split(',');
    return files.filter((file) => {
      const name = file.name.toLowerCase();
      return !allowed.some((extension) => name.endsWith(extension));
    });
  }, [files]);

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  function addFiles(incoming: FileList | File[]) {
    const list = Array.from(incoming);
    setFiles((current) => {
      const seen = new Set(current.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
      const merged = [...current];
      for (const file of list) {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (seen.has(key)) continue;
        if (merged.length >= MAX_FILES) break;
        merged.push(file);
      }
      return merged;
    });
  }

  function removeFile(index: number) {
    setFiles((current) => current.filter((_, position) => position !== index));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    data.delete('attachments');
    for (const file of files) data.append('attachments', file);

    setSubmitting(true);
    setResult(null);
    try {
      const response = await fetch('/api/quotes', {
        method: 'POST',
        body: data,
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        reference?: string;
        attachments?: number;
        error?: string;
        fields?: Record<string, string>;
      };
      if (!response.ok) {
        setResult({ ok: false, message: payload.error ?? 'The request could not be submitted.', fields: payload.fields });
        return;
      }
      setResult({
        ok: true,
        reference: payload.reference,
        message: `Request ${payload.reference} received with ${payload.attachments ?? files.length} file(s). A coordinator answers by email.`,
      });
      form.reset();
      setFiles([]);
    } catch {
      setResult({ ok: false, message: 'Network error — nothing was submitted. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="card stack" style={{ gap: '0.2rem' }} noValidate>
      {result ? (
        <p className={`notice ${result.ok ? 'notice--ok' : 'notice--bad'}`} role={result.ok ? 'status' : 'alert'}>
          <span>
            {result.message}
            {result.ok ? (
              <>
                <br />
                <span className="small">Keep the reference for follow-up: </span>
                <code>{result.reference}</code>
              </>
            ) : null}
          </span>
        </p>
      ) : null}

      <fieldset className="fieldset">
        <legend>Who is asking</legend>
        <div className="field-row">
          <div className="field">
            <label htmlFor="contactName">Contact name</label>
            <input
              id="contactName"
              name="contactName"
              className="input"
              required
              maxLength={120}
              defaultValue={userName ?? ''}
              aria-invalid={!!result?.fields?.contactName}
            />
            {result?.fields?.contactName ? <span className="form-error">{result.fields.contactName}</span> : null}
          </div>
          <div className="field">
            <label htmlFor="contactEmail">Email</label>
            <input
              id="contactEmail"
              name="contactEmail"
              type="email"
              className="input"
              required
              aria-invalid={!!result?.fields?.contactEmail}
            />
            {result?.fields?.contactEmail ? <span className="form-error">{result.fields.contactEmail}</span> : null}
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
      </fieldset>

      <fieldset className="fieldset">
        <legend>The work</legend>
        <div className="field">
          <label htmlFor="serviceKey">Service</label>
          <select id="serviceKey" name="serviceKey" className="select" required defaultValue={presetService ?? ''}>
            <option value="" disabled>
              Choose a service line
            </option>
            {services.map((service) => (
              <option key={service.value} value={service.value}>
                {service.label}
              </option>
            ))}
          </select>
          {result?.fields?.serviceKey ? <span className="form-error">{result.fields.serviceKey}</span> : null}
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="sourceLanguage">Source language</label>
            <select id="sourceLanguage" name="sourceLanguage" className="select" required defaultValue="th">
              {languages.map((language) => (
                <option key={language.value} value={language.value}>
                  {language.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="targetLanguage">Target language</label>
            <select id="targetLanguage" name="targetLanguage" className="select" required defaultValue="en">
              {languages.map((language) => (
                <option key={language.value} value={language.value}>
                  {language.label}
                </option>
              ))}
            </select>
            {result?.fields?.targetLanguage ? <span className="form-error">{result.fields.targetLanguage}</span> : null}
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="wordCount">Approximate word count (optional)</label>
            <input id="wordCount" name="wordCount" type="number" min={1} max={20000000} className="input" />
            {result?.fields?.wordCount ? <span className="form-error">{result.fields.wordCount}</span> : null}
          </div>
          <div className="field">
            <label htmlFor="deadline">Needed by (optional)</label>
            <input id="deadline" name="deadline" type="date" className="input" />
            {result?.fields?.deadline ? <span className="form-error">{result.fields.deadline}</span> : null}
          </div>
        </div>

        <div className="field">
          <label htmlFor="projectContext">Project context</label>
          <textarea
            id="projectContext"
            name="projectContext"
            className="textarea"
            rows={5}
            required
            minLength={20}
            maxLength={4000}
            placeholder="What the material is for, who reads it, terminology constraints, whether certification or a sworn translation is needed, and for interpreting: the setting, dates and languages in the room."
            aria-invalid={!!result?.fields?.projectContext}
          />
          {result?.fields?.projectContext ? <span className="form-error">{result.fields.projectContext}</span> : null}
          <small>20–4,000 characters. Enough detail to size the job and pick the right linguist.</small>
        </div>
      </fieldset>

      <fieldset className="fieldset">
        <legend>Source documents</legend>
        <div
          className="dropzone"
          data-dragging={dragging}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (event.dataTransfer.files?.length) addFiles(event.dataTransfer.files);
          }}
        >
          <p style={{ margin: '0 0 0.5rem' }}>
            Drag files here, or{' '}
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              style={{ marginLeft: '0.25rem' }}
              onClick={() => inputRef.current?.click()}
            >
              browse
            </button>
          </p>
          <p className="tiny" style={{ margin: 0 }}>
            Up to {MAX_FILES} files · {humanSize(MAX_BYTES)} each · documents, spreadsheets, slides, subtitles and
            translation formats
          </p>
          <input
            ref={inputRef}
            id="attachments"
            name="attachments"
            type="file"
            multiple
            accept={ACCEPTED}
            className="sr-only"
            onChange={(event) => {
              if (event.target.files) addFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </div>

        {files.length > 0 ? (
          <>
            <ul className="filelist">
              {files.map((file, index) => (
                <li key={`${file.name}:${file.size}:${file.lastModified}`}>
                  <span className="mono tiny">{humanSize(file.size)}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{file.name}</span>
                  <button type="button" onClick={() => removeFile(index)} aria-label={`Remove ${file.name}`}>
                    remove
                  </button>
                </li>
              ))}
            </ul>
            <p className="tiny muted" style={{ margin: '0.5rem 0 0' }}>
              {files.length} of {MAX_FILES} files · {humanSize(totalBytes)} total
              {rejected.length > 0 ? (
                <>
                  {' '}
                  · <span className="form-error">{rejected.length} file(s) use an extension the server will reject</span>
                </>
              ) : null}
            </p>
          </>
        ) : (
          <p className="tiny muted" style={{ margin: '0.5rem 0 0' }}>
            No files attached — the estimate will be based on your description and word count only.
          </p>
        )}
        {result?.fields?.attachments ? <p className="form-error">{result.fields.attachments}</p> : null}
      </fieldset>

      <div className="row row--between">
        <p className="tiny muted" style={{ margin: 0, maxWidth: '52ch' }}>
          Files are stored on the application host for this demonstration. Do not upload material you are not
          permitted to share; production uses private storage with signed download links.
        </p>
        <button className="btn btn--primary" type="submit" disabled={submitting || rejected.length > 0}>
          {submitting ? 'Submitting…' : 'Send quote request'}
        </button>
      </div>
    </form>
  );
}
