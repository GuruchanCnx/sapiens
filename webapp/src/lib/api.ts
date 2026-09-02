import { NextResponse } from 'next/server';
import type { ZodTypeAny } from 'zod';
import { apiError, ValidationError } from './authz';
import { fieldErrors } from './validation';

/**
 * Route plumbing: one wrapper so every handler returns consistent errors, parses through
 * the same zod schemas as the forms, and never leaks internal exceptions to clients.
 */

/**
 * Next validates exported handlers against its own context type, whose `params` is a
 * promise of string-or-string-array values. This wrapper accepts exactly that shape and
 * hands handlers a flat, defined `Record<string, string>` to work with.
 */
export type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };
export type Handler = (request: Request, context: { params: Record<string, string> }) => Response | Promise<Response>;

function flatten(raw: Record<string, string | string[] | undefined> | undefined): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (typeof value === 'string') params[key] = value;
    else if (Array.isArray(value) && typeof value[0] === 'string') params[key] = value[0];
  }
  return params;
}

export function route(handler: Handler) {
  return async (request: Request, context: RouteContext): Promise<Response> => {
    try {
      const params = flatten(await context?.params);
      return await handler(request, { params });
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') {
        console.error('[api]', error instanceof Error ? `${error.name}: ${error.message}` : error);
      }
      return apiError(error);
    }
  };
}

export function json(data: unknown, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, init);
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, ...((data ?? {}) as object) }, init);
}

export async function parseJson(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new ValidationError('Send a JSON body with Content-Type: application/json.', { form: 'Expected JSON.' });
  }
  try {
    const body = await request.json();
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new ValidationError('The JSON body must be an object.');
    }
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError('The request body is not valid JSON.');
  }
}

/**
 * Schemas with `.default()` or `.optional()` have different input and output types, so the
 * parameter is typed as `ZodTypeAny` and the inferred *output* is what callers receive.
 */
export async function parseWith<S extends ZodTypeAny>(schema: S, input: unknown): Promise<import('zod').output<S>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error);
    throw new ValidationError(fields.form ?? Object.values(fields)[0] ?? 'Validation failed.', fields);
  }
  return parsed.data;
}

/** Reads a multipart form into plain values plus its files. */
export async function parseMultipart(request: Request): Promise<{ values: Record<string, unknown>; files: File[] }> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ValidationError('Send multipart/form-data to attach documents.', {
      form: 'Expected multipart/form-data for requests with files.',
    });
  }
  const values: Record<string, unknown> = {};
  const files: File[] = [];
  for (const [key, entry] of form.entries()) {
    if (entry instanceof File) {
      if (entry.size > 0 || entry.name) files.push(entry);
      continue;
    }
    values[key] = entry;
  }
  return { values, files };
}

export function numberParam(source: Record<string, string | undefined>, key: string): number | undefined {
  const raw = source[key];
  if (raw === undefined || raw === '') return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ValidationError(`"${key}" must be a positive integer.`, { [key]: `Invalid ${key}.` });
  }
  return parsed;
}

export function stringParam(source: Record<string, string | undefined>, key: string, max = 80): string | undefined {
  const raw = source[key];
  if (raw === undefined) return undefined;
  const trimmed = raw.trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : undefined;
}

export function booleanParam(source: Record<string, string | undefined>, key: string): boolean {
  const raw = source?.[key];
  if (raw === undefined) return false;
  return ['1', 'true', 'yes'].includes(raw.toLowerCase());
}
