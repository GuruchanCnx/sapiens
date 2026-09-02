#!/usr/bin/env node
/**
 * End-to-end smoke test against a running instance.
 *
 *   npm run build && npm run start        # or: npm run dev
 *   node scripts/smoke.mjs
 *
 * Override the target with BASE_URL=http://127.0.0.1:3000.
 * Uses the seeded demo accounts; expects SEED_ADMIN_PASSWORD / DEMO_STAFF_PASSWORD to match .env.
 *
 * It creates real rows (one enquiry, one quote request) so those checks are meaningful.
 * Run `npm run db:reset` afterwards to get a clean demo database back.
 */

const BASE = (process.env.BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'admin-local-demo-2026';
const STAFF_PASSWORD = process.env.DEMO_STAFF_PASSWORD ?? 'demo123';

let passed = 0;
let failed = 0;
const created = { quotes: [], contacts: [] };

function report(name, ok, detail) {
  if (ok) {
    passed += 1;
    console.log(`  \x1b[32m✓\x1b[0m ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.log(`  \x1b[31m✗\x1b[0m ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function section(title) {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

class Session {
  constructor() {
    this.cookies = new Map();
  }
  cookieHeader() {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
  }
  absorb(response) {
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      if (value === '' || /Expires=Thu, 01 Jan 1970/i.test(line)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  async request(path, init = {}) {
    const headers = new Headers(init.headers ?? {});
    if (this.cookies.size) headers.set('cookie', this.cookieHeader());
    const response = await fetch(`${BASE}${path}`, { ...init, headers, redirect: 'manual' });
    this.absorb(response);
    return response;
  }
  async json(path, init = {}) {
    const response = await this.request(path, init);
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { response, body };
  }
}

async function login(email, password) {
  const session = new Session();
  const csrf = await session.json('/api/auth/csrf');
  const token = csrf.body?.csrfToken;
  if (!token) throw new Error(`could not read a CSRF token from ${BASE}`);
  await session.request('/api/auth/callback/credentials', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ csrfToken: token, email, password, json: 'true' }).toString(),
  });
  const probe = await session.json('/api/auth/session');
  // The session object carries its own request/json helpers; `user` is attached for assertions.
  return Object.assign(session, { user: probe.body?.user ?? null });
}

async function main() {
  console.log(`Sapiens smoke test → ${BASE}`);

  section('Public pages');
  for (const [path, needle] of [
    ['/', 'language service provider'],
    ['/services', 'Document'],
    ['/languages', 'UN official'],
    ['/about', 'Sapiens'],
    ['/contact', 'Send an enquiry'],
    ['/quote', 'Request'],
  ]) {
    const response = await fetch(`${BASE}${path}`);
    const html = await response.text();
    report(`GET ${path}`, response.status === 200 && html.includes(needle), `${response.status}${html.includes(needle) ? '' : ' — marker missing'}`);
  }

  section('Health & database');
  const health = await (await fetch(`${BASE}/api/health`)).json();
  report('node:sqlite reachable and seeded', health.ok === true && health.counts?.users > 0, JSON.stringify(health.counts));

  section('Input validation on the public surface');
  const badContact = await fetch(`${BASE}/api/contact`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'A', email: 'not-an-email', topic: 'translation', message: 'too short' }),
  });
  const badContactBody = await badContact.json().catch(() => ({}));
  report(
    'POST /api/contact rejects bad input',
    badContact.status === 400 && !!badContactBody.fields,
    `status ${badContact.status}, fields ${Object.keys(badContactBody.fields ?? {}).join(',') || 'none'}`,
  );

  const goodContact = await fetch(`${BASE}/api/contact`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Smoke Tester',
      email: 'smoke@example.test',
      topic: 'interpretation',
      message: 'Automated verification enquiry: need consecutive interpreting for two half-days in October.',
    }),
  });
  const goodContactBody = await goodContact.json().catch(() => ({}));
  created.contacts.push(goodContactBody?.received?.id);
  report('POST /api/contact accepts a valid enquiry', goodContact.status === 201, `id ${goodContactBody?.received?.id ?? '?'}`);

  section('Authentication boundary');
  const unauthedProjects = await fetch(`${BASE}/api/projects`);
  report('GET /api/projects without a session is refused', unauthedProjects.status === 401, `status ${unauthedProjects.status}`);

  const anonymousPage = await fetch(`${BASE}/app`, { redirect: 'manual' });
  report(
    'GET /app without a session redirects to sign-in',
    [302, 307, 308].includes(anonymousPage.status) && String(anonymousPage.headers.get('location') ?? '').includes('/login'),
    `${anonymousPage.status} → ${anonymousPage.headers.get('location')}`,
  );

  section('Quote upload path');
  const form = new FormData();
  form.set('contactName', 'Smoke Tester');
  form.set('contactEmail', 'smoke-docs@example.test');
  form.set('serviceKey', 'translation');
  form.set('sourceLanguage', 'th');
  form.set('targetLanguage', 'en');
  form.set('projectContext', 'Automated verification request: 4,000 words of technical annexes, needed within three weeks.');
  form.set('wordCount', '4000');
  form.set('attachments', new File(['first page of the smoke test document\n'], 'smoke-page.txt', { type: 'text/plain' }));
  const quoteResponse = await fetch(`${BASE}/api/quotes`, { method: 'POST', body: form });
  const quoteBody = await quoteResponse.json().catch(() => ({}));
  if (quoteBody?.id) created.quotes.push(quoteBody.id);
  report(
    'POST /api/quotes stores the request and its document',
    quoteResponse.status === 201 && quoteBody.attachments === 1,
    `reference ${quoteBody.reference ?? '?'} · ${quoteBody.attachments ?? 0} file(s)`,
  );

  const rejectedForm = new FormData();
  rejectedForm.set('contactName', 'Smoke Tester');
  rejectedForm.set('contactEmail', 'smoke-reject@example.test');
  rejectedForm.set('serviceKey', 'translation');
  rejectedForm.set('sourceLanguage', 'th');
  rejectedForm.set('targetLanguage', 'en');
  rejectedForm.set('projectContext', 'Verification request that tries to smuggle an executable through the uploader.');
  rejectedForm.set('attachments', new File(['#!/bin/sh\nrm -rf /\n'], 'payload.sh', { type: 'text/plain' }));
  const rejected = await fetch(`${BASE}/api/quotes`, { method: 'POST', body: rejectedForm });
  report('disallowed file extension is refused', rejected.status === 400, `status ${rejected.status}`);

  const sameLangForm = new FormData();
  sameLangForm.set('contactName', 'Smoke Tester');
  sameLangForm.set('contactEmail', 'smoke-same@example.test');
  sameLangForm.set('serviceKey', 'translation');
  sameLangForm.set('sourceLanguage', 'th');
  sameLangForm.set('targetLanguage', 'th');
  sameLangForm.set('projectContext', 'Verification request where the source and target language are the same on purpose.');
  const sameLang = await fetch(`${BASE}/api/quotes`, { method: 'POST', body: sameLangForm });
  report('identical source/target pair is refused', sameLang.status === 400, `status ${sameLang.status}`);

  section('Role-aware access');
  const translator = await login('elena@sapiens.agency', STAFF_PASSWORD);
  report('translator can sign in', !!translator.user && translator.user.role === 'translator', `role ${translator.user?.role ?? 'none'}`);

  const interpreter = await login('marcus@sapiens.agency', STAFF_PASSWORD);
  report('interpreter can sign in', !!interpreter.user && interpreter.user.role === 'interpreter', `role ${interpreter.user?.role ?? 'none'}`);

  const client = await login('client@sapiens.agency', STAFF_PASSWORD);
  report('client can sign in', !!client.user && client.user.role === 'client', `role ${client.user?.role ?? 'none'}`);

  const admin = await login('admin@sapiens.agency', ADMIN_PASSWORD);
  report('administrator can sign in', !!admin.user && admin.user.role === 'admin', `role ${admin.user?.role ?? 'none'}`);

  const badLogin = await login('elena@sapiens.agency', 'wrong-password');
  report('wrong password yields no session', badLogin.user === null);

  const translatorProjects = await translator.json('/api/projects');
  report('translator can list projects', translatorProjects.response.status === 200 && translatorProjects.body?.scope === 'translator', `scope ${translatorProjects.body?.scope} · ${translatorProjects.body?.count} rows`);

  const clientProjects = await client.json('/api/projects');
  const clientItems = clientProjects.body?.items ?? [];
  // The seeded client account owns exactly one project; the queue holds many more.
  const clientSeesOnlyOwn =
    clientProjects.response.status === 200 &&
    clientProjects.body?.scope === 'client' &&
    clientItems.length > 0 &&
    clientItems.every((item) => item.client === 'Ministry liaison office');
  const adminQueue = await admin.json('/api/projects');
  report(
    'client project list is row-scoped to their own projects',
    clientSeesOnlyOwn && (adminQueue.body?.count ?? 0) > clientItems.length,
    `client sees ${clientItems.length} (${clientItems.map((i) => i.code).join(', ')}) of ${adminQueue.body?.count} in the queue`,
  );

  const foreign = (adminQueue.body?.items ?? []).find((item) => item.client !== 'Ministry liaison office');
  const crossTenant = await client.json(`/api/projects/${foreign?.id}`);
  report(
    'client cannot open another client’s project by id',
    !!foreign && [403, 404].includes(crossTenant.response.status),
    `tried ${foreign?.code} → status ${crossTenant.response.status}`,
  );

  const clientReports = await client.json('/api/dashboard?report=1');
  report(
    'client cannot pull the internal report',
    clientReports.response.status === 403 || clientReports.body?.report === undefined,
    `status ${clientReports.response.status}`,
  );

  section('Workflow enforcement');
  const createdProject = await admin.json('/api/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title: 'Smoke test project — verification only',
      clientName: 'Verification Office',
      serviceKey: 'translation',
      sourceLanguage: 'th',
      targetLanguage: 'en',
      priority: 'normal',
      wordCount: 1200,
    }),
  });
  const projectId = createdProject.body?.project?.id;
  report('admin can open a project', createdProject.response.status === 201 && !!projectId, `id ${projectId ?? '?'}`);

  const translatorStatusChange = await translator.request(`/api/projects/${projectId}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'delivered' }),
  });
  report('translator cannot move a project status', translatorStatusChange.status === 403, `status ${translatorStatusChange.status}`);

  const illegalMove = await admin.json(`/api/projects/${projectId}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'delivered' }),
  });
  report(
    'illegal transition is rejected with the allowed set',
    illegalMove.response.status === 400 && String(illegalMove.body?.fields?.status ?? '').includes('Allowed next'),
    String(illegalMove.body?.fields?.status ?? '').slice(0, 60),
  );

  const legalMove = await admin.json(`/api/projects/${projectId}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'triaged', note: 'smoke test' }),
  });
  report('legal transition succeeds', legalMove.response.status === 200 && legalMove.body?.project?.status === 'triaged', `status ${legalMove.body?.project?.status}`);

  const wrongDiscipline = await admin.json('/api/assignments', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    // User 2 is a translator; interpreting belongs to an interpreter (user 3).
    body: JSON.stringify({ projectId, userId: 2, discipline: 'interpreting' }),
  });
  report(
    'a translator cannot be offered interpreting work',
    wrongDiscipline.response.status === 400 && /not eligible/i.test(String(wrongDiscipline.body?.error ?? '')),
    String(wrongDiscipline.body?.error ?? '').slice(0, 70),
  );

  const offer = await admin.json('/api/assignments', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ projectId, userId: 2, discipline: 'translation', allocatedHours: 4, notes: 'smoke test offer' }),
  });
  const assignmentId = offer.body?.assignment?.id;
  report('admin can offer eligible work', offer.response.status === 201 && !!assignmentId, `id ${assignmentId ?? '?'}`);

  const translatorAccepts = await translator.json(`/api/assignments/${assignmentId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'accepted' }),
  });
  report('owner can accept their own offer', translatorAccepts.response.status === 200 && translatorAccepts.body?.assignment?.status === 'accepted', `status ${translatorAccepts.body?.assignment?.status}`);

  const interpreterEditsOthers = await interpreter.json(`/api/assignments/${assignmentId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'approved' }),
  });
  report('another linguist cannot edit that assignment', interpreterEditsOthers.response.status === 403, `status ${interpreterEditsOthers.response.status}`);

  const skipAhead = await translator.json(`/api/assignments/${assignmentId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'approved' }),
  });
  report('assignment transitions are enforced too', skipAhead.response.status === 400, `status ${skipAhead.response.status}`);

  section('Availability');
  const day = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const selfUpdate = await translator.json('/api/availability', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ day, state: 'limited', capacityHours: 3, note: 'smoke test' }),
  });
  report('linguist can declare their own day', selfUpdate.response.status === 200, `status ${selfUpdate.response.status}`);

  const someoneElsesDay = await translator.json('/api/availability', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ day, state: 'available', capacityHours: 8, userId: 3 }),
  });
  report('linguist cannot overwrite someone else', someoneElsesDay.response.status === 403, `status ${someoneElsesDay.response.status}`);

  section('Attachments');
  const inbox = await admin.json('/api/quotes?q=smoke-docs@example.test');
  const inboxQuote = inbox.body?.items?.[0];
  if (inboxQuote?.id) {
    const detail = await admin.json(`/api/quotes/${inboxQuote.id}`);
    const attachment = detail.body?.attachments?.[0];
    if (attachment?.id) {
      const download = await admin.request(`/api/attachments/${attachment.id}`);
      const bytes = Buffer.from(await download.arrayBuffer());
      const crypto = await import('node:crypto');
      const digest = crypto.createHash('sha256').update(bytes).digest('hex');
      report('admin can retrieve an attachment and it matches its hash', download.status === 200 && digest === attachment.sha256, `${bytes.length} bytes, sha256 verified`);

      const anonymousDownload = await fetch(`${BASE}/api/attachments/${attachment.id}`);
      report('attachment is not downloadable anonymously', anonymousDownload.status === 401, `status ${anonymousDownload.status}`);
    } else {
      report('attachment is not downloadable anonymously', false, 'no attachment on the created quote');
      report('admin can retrieve an attachment and it matches its hash', false, 'no attachment id returned');
    }
  } else {
    report('quote inbox finds the submitted request', false, JSON.stringify(inbox.body)?.slice(0, 80));
  }

  section('Quote triage');
  if (inboxQuote?.id) {
    const quoteTriage = await admin.json(`/api/quotes/${inboxQuote.id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'under_review', reviewNotes: 'smoke test triage' }),
    });
    report('admin can triage a quote', quoteTriage.response.status === 200 && quoteTriage.body?.status === 'under_review', `status ${quoteTriage.body?.status}`);

    const staffTriage = await translator.json(`/api/quotes/${inboxQuote.id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'quoted' }),
    });
    report('a linguist cannot triage quotes', staffTriage.response.status === 403, `status ${staffTriage.response.status}`);
  }

  section('Notifications & profile');
  const notifications = await translator.json('/api/notifications');
  report('notifications are per account', notifications.response.status === 200 && Array.isArray(notifications.body?.items), `${notifications.body?.items?.length ?? 0} rows, ${notifications.body?.unread ?? 0} unread`);

  const profile = await translator.json('/api/profile');
  report('profile reads language preferences', profile.response.status === 200 && (profile.body?.profile?.languages?.length ?? 0) > 0, `${profile.body?.profile?.languages?.length ?? 0} languages`);

  const weakPassword = await translator.json('/api/profile/password', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ currentPassword: STAFF_PASSWORD, newPassword: 'short' }),
  });
  report('weak new password is rejected', weakPassword.response.status === 400, `status ${weakPassword.response.status}`);

  const dashboard = await admin.json('/api/dashboard?report=1');
  const hasFinancials = JSON.stringify(dashboard.body?.report ?? {}).match(/revenue|invoice|price|amount/i);
  report('dashboard + operational report load for an admin', dashboard.response.status === 200 && !!dashboard.body?.report);
  report('operational report carries no financial fields', hasFinancials === null, hasFinancials ? `found "${hasFinancials[0]}"` : 'no revenue/invoice fields present');

  section('Workspace pages under a session');
  for (const path of ['/app', '/app/projects', '/app/assignments', '/app/availability', '/app/schedule', '/app/quotes', '/app/reports', '/app/notifications', '/app/profile', `/app/projects/${projectId ?? 1}`]) {
    const response = await admin.request(path);
    const html = await response.text();
    report(`GET ${path}`, response.status === 200 && !html.includes('Application error'), `${response.status}`);
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (created.contacts[0] || created.quotes[0]) {
    console.log(`(created verification rows: contact #${created.contacts.filter(Boolean).join(', ')} · quote #${created.quotes.filter(Boolean).join(', ')} — run \`npm run db:reset\` to clear them)`);
  }
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('\nsmoke test crashed:', error);
  process.exit(1);
});
