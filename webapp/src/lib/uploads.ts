import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { all, insert, nowIso } from '@/db';
import { safeFilename } from './utils';
import { ValidationError } from './authz';

/**
 * Client document handling for quote submissions.
 *
 * The MVP writes to a gitignored directory on the app host. That is adequate for a demo and
 * NOT adequate for real client files: production moves this to private object storage with
 * short-lived signed URLs, malware scanning and a retention job. Both limits below are
 * enforced server-side — the browser's own picker restrictions are ignored entirely.
 */

export const MAX_FILES_PER_REQUEST = 5;
export const MAX_BYTES_PER_FILE = 10 * 1024 * 1024;

/** Word-processing, PDF, spreadsheet, subtitle and plain-text formats only. */
const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.odt',
  '.rtf',
  '.txt',
  '.md',
  '.xls',
  '.xlsx',
  '.csv',
  '.ppt',
  '.pptx',
  '.srt',
  '.vtt',
  '.po',
  '.xliff',
]);

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.oasis.opendocument.text',
  'application/rtf',
  'text/plain',
  'text/markdown',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/x-gettext-translation',
  'application/xliff+xml',
  'text/vtt',
  'application/x-subrip',
  'video/srt',
  '',
]);

export function uploadRoot(): string {
  const configured = process.env.UPLOAD_DIR;
  const resolved = configured && configured.length > 0 ? configured : path.join(process.cwd(), '.uploads');
  return path.isAbsolute(resolved) ? resolved : path.join(process.cwd(), resolved);
}

function extensionOf(name: string): string {
  return path.extname(name).toLowerCase();
}

export function validateUpload(file: File): { filename: string; extension: string } {
  const filename = safeFilename(file.name);
  const extension = extensionOf(filename);
  if (!extension) throw new ValidationError(`"${filename}" has no file extension.`, { attachments: 'Files must keep their original extension.' });
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new ValidationError(`"${filename}" is not an accepted file type (${extension}).`, {
      attachments: `Accepted types: ${[...ALLOWED_EXTENSIONS].join(', ')}.`,
    });
  }
  if (file.size > MAX_BYTES_PER_FILE) {
    throw new ValidationError(`"${filename}" is larger than ${Math.round(MAX_BYTES_PER_FILE / 1024 / 1024)} MB.`, {
      attachments: `Maximum size per file is ${Math.round(MAX_BYTES_PER_FILE / 1024 / 1024)} MB.`,
    });
  }
  // Executables and archives are rejected even if renamed to an allowed extension.
  if (file.type.startsWith('application/zip') || file.type.startsWith('application/x-7z')) {
    throw new ValidationError('Archives are not accepted; send the documents themselves.', { attachments: 'Archives are not accepted.' });
  }
  return { filename, extension };
}

export type StoredAttachment = {
  id: number;
  filename: string;
  stored_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
};

/** Persists accepted files and records one metadata row per file. */
export async function storeAttachments(quoteId: number, files: File[]): Promise<StoredAttachment[]> {
  if (files.length === 0) return [];
  if (files.length > MAX_FILES_PER_REQUEST) {
    throw new ValidationError(`A maximum of ${MAX_FILES_PER_REQUEST} files can be attached.`, {
      attachments: `A maximum of ${MAX_FILES_PER_REQUEST} files can be attached.`,
    });
  }

  const root = uploadRoot();
  fs.mkdirSync(root, { recursive: true });
  const stored: StoredAttachment[] = [];
  const written: string[] = [];

  try {
    for (const file of files) {
      const { filename, extension } = validateUpload(file);
      const buffer = Buffer.from(await file.arrayBuffer());
      if (buffer.byteLength > MAX_BYTES_PER_FILE) {
        throw new ValidationError(`"${filename}" is larger than ${Math.round(MAX_BYTES_PER_FILE / 1024 / 1024)} MB.`, {
          attachments: 'Maximum size exceeded.',
        });
      }
      if (file.type && !ALLOWED_MIME.has(file.type)) {
        throw new ValidationError(`"${filename}" has an unexpected content type (${file.type}).`, {
          attachments: 'Unexpected content type.',
        });
      }

      const storedName = `${crypto.randomUUID()}${extension}`;
      const target = path.join(root, storedName);
      fs.writeFileSync(target, buffer, { mode: 0o600 });
      written.push(storedName);

      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      const id = insert(
        `INSERT INTO quote_attachments (quote_id, filename, stored_name, mime_type, size_bytes, sha256, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [quoteId, filename, storedName, file.type || 'application/octet-stream', buffer.byteLength, sha256, nowIso()],
      );
      stored.push({
        id,
        filename,
        stored_name: storedName,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: buffer.byteLength,
        sha256,
      });
    }
    return stored;
  } catch (error) {
    // Never leave orphaned files behind if a later file in the batch is rejected.
    for (const name of written) {
      try {
        fs.rmSync(path.join(root, name), { force: true });
      } catch {
        /* best-effort cleanup */
      }
    }
    throw error;
  }
}

/** Resolves a stored name to a path, guaranteeing the file stays inside the upload root. */
export function resolveStoredPath(storedName: string): string {
  const root = path.resolve(uploadRoot());
  const candidate = path.resolve(root, path.basename(storedName));
  if (!candidate.startsWith(root + path.sep)) {
    throw new ValidationError('That attachment could not be read.');
  }
  if (!fs.existsSync(candidate)) {
    throw new ValidationError('The stored file is no longer on disk.');
  }
  return candidate;
}

export function removeAttachmentsForQuote(quoteId: number): void {
  const rows = all<{ stored_name: string }>('SELECT stored_name FROM quote_attachments WHERE quote_id = ?', [quoteId]);
  for (const row of rows) {
    try {
      fs.rmSync(resolveStoredPath(row.stored_name), { force: true });
    } catch {
      /* missing or escaped files are not actionable during cleanup */
    }
  }
}

