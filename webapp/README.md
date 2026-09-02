# Sapiens International — language-services webapp

A Next.js rebuild of the agency’s web presence with a working operations layer behind it:
public site, structured quote requests with document upload, real authenticated accounts, and
a role-scoped workspace for projects, assignments, availability, scheduling, quote triage,
notifications and operational reporting.

It runs **as-is with no external services**: the database is Node’s built-in SQLite driver, so
there is nothing to install, no Docker, no Postgres, no mail server.

```
Public site          Operations workspace (signed in)
/            ─┐      /app               overview + metrics + activity
/services     ├─►    /app/projects      queue, filters, status workflow
/languages    │      /app/assignments    offers and in-flight work
/about        │      /app/availability   declared capacity + roster board
/contact      │      /app/schedule       events, booths, equipment
/quote       ─┘      /app/quotes         quote inbox + attachments
                     /app/reports        operational (explicitly not financial)
                     /app/notifications  per-account feed
                     /app/profile        details, languages, password
```

---

## Quick start

Requires **Node.js 22.5 or newer** — the runnable MVP uses the built-in `node:sqlite` driver.
Checked on Node 22.22.3. Older Node versions cannot start the app.

```bash
cd webapp
cp .env.example .env          # then set a unique NEXTAUTH_SECRET
npm install
npm run dev                   # http://localhost:3000
```

Generate a secret with `openssl rand -base64 32`. The value in `.env.example` is a placeholder
and must not survive into any deployed environment.

On the first request the app creates `data/sapiens-mvp.db`, applies the schema
(`src/db/schema.ts`) and seeds demo content (`src/db/seed.ts`) — all synchronously, before the
first query runs, so a cold process never serves an empty database.

```bash
npm run typecheck   # tsc --noEmit
npm run build       # production build
npm run verify      # typecheck + build
npm run smoke       # 53 end-to-end checks against a running instance
npm run db:reset    # delete the demo database and stored uploads
```

`npm run smoke` needs a running server (`npm run dev`, or `npm run build && npm run start`) and
creates a few verification rows; reset afterwards for a clean demo.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@sapiens.agency` | `$SEED_ADMIN_PASSWORD`, else a random one printed **once** to the server log at first seed |
| Translator | `elena@sapiens.agency` | `$DEMO_STAFF_PASSWORD` (default `demo123`) |
| Interpreter | `marcus@sapiens.agency` | as above |
| Client | `client@sapiens.agency` | as above |

Two more staff accounts (`aisha@`, `yuki@`) exist so that roster, offer and capacity screens
have realistic competition. Passwords are bcrypt hashes; the admin password is never a
published constant, which is why the seed generates one when `SEED_ADMIN_PASSWORD` is unset.

---

## What each role can do

Enforced **server-side** in `src/lib/authz.ts` and the service layer — hiding a button is not
the control, and every rule below is asserted by `scripts/smoke.mjs`.

| Capability | admin | translator / interpreter | client | anonymous |
|---|---|---|---|---|
| Public pages, `/contact`, `/quote` (with uploads) | ✓ | ✓ | ✓ | ✓ |
| Sign in | ✓ | ✓ | ✓ | — |
| Read project queue | all | all | **only projects whose `client_user_id` is their own** | ✗ |
| Open / edit a project, move its status | ✓ | ✗ | ✗ | ✗ |
| Offer, re-offer or withdraw work | ✓ | ✗ | ✗ | ✗ |
| Accept / start / submit / approve an assignment | ✓ | **own assignments only** | ✗ | ✗ |
| Declare availability | ✓ (anyone) | own days | ✗ | ✗ |
| Create an event | any project | only a project they are assigned to | ✗ | ✗ |
| Quote inbox, triage, convert to project | ✓ | read-only inbox | ✗ | — |
| Retrieve an uploaded document | ✓ | ✓ | only files on their own request | ✗ |
| Operational report | ✓ | ✓ | ✗ | ✗ |
| Notifications, profile, own password | ✓ | ✓ | ✓ | ✗ |

Two invariants worth naming:

- **Status machines are validated, not suggested.** `PROJECT_TRANSITIONS`,
  `ASSIGNMENT_TRANSITIONS` and `QUOTE_TRANSITIONS` in `src/lib/domain.ts` define legal moves;
  the API refuses anything else and answers with the allowed set. `closed`/`cancelled`
  projects cannot be reopened.
- **Assignment eligibility.** A translator cannot be offered interpreting work, an interpreter
  cannot be offered translation, deactivated accounts cannot be offered anything, and nobody
  can hold the same discipline twice on one project.

---

## Architecture

```
src/
  auth.ts                 NextAuth v5 (Auth.js) Credentials provider, JWT sessions
  db/
    index.ts              node:sqlite handle, open-once, query helpers, transactions
    schema.ts             DDL for the demo database
    seed.ts               demo content (languages, services, accounts, projects, quotes…)
  lib/
    api.ts                route wrapper: consistent errors, zod parsing, param flattening
    authz.ts              requireUser / requireStaff / requireAdmin, row-scope predicate
    domain.ts             roles, statuses, legal transitions, service & language vocabularies
    validation.ts         zod schemas shared by the REST API and the server actions
    uploads.ts            upload allow-lists, hashing, path containment
    utils.ts, sql.ts, types.ts
  services/               the only writers: projects, assignments, schedule, quotes,
                          people, workspace, audit (activity log + notifications)
  app/
    (public)/             home, services, languages, about, contact, quote
    (auth)/               login
    app/                  protected workspace: layout + pages + actions.ts
    api/                  REST surface (below)
prisma/schema.prisma      production PostgreSQL blueprint — NOT executed by the MVP
scripts/smoke.mjs         end-to-end verification
scripts/reset-db.mjs      clean-slate helper
```

The REST routes and the workspace forms call **the same service functions with the same zod
schemas**, so there is no privileged UI path: anything the buttons do, `curl` can do, and
anything `curl` can do is checked against role, ownership and transition legality.

### API

All routes return `{ ok, … }` or `{ error, fields? }`; validation failures are `400` with
per-field messages, missing session is `401`, wrong role is `403`.

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | driver + row counts |
| `GET /api/languages` | none | language catalogue, grouped |
| `POST /api/contact` | none | enquiry intake |
| `POST /api/quotes` | optional | create request; `multipart/form-data`, up to 5 files, 10 MB each |
| `GET /api/quotes`, `GET /api/quotes/:id` | staff | inbox + detail with attachment metadata |
| `PATCH /api/quotes/:id/status` | admin | triage through the quote state machine |
| `GET /api/attachments/:id` | per-file ACL | authorised download of one stored document |
| `GET /api/projects` | any signed-in role | queue, row-scoped; `status`, `priority`, `service`, `q`, `overdue`, `mine`, `limit` |
| `POST /api/projects` | admin | open a project |
| `GET/PATCH /api/projects/:id` | scoped / admin | detail (assignments, events, history) / edit fields |
| `PATCH /api/projects/:id/status` | admin | advance the workflow |
| `GET /api/assignments` | staff | own work, or the whole board for admin |
| `POST /api/assignments` | admin | offer work |
| `PATCH/DELETE /api/assignments/:id` | owner or admin | change status / withdraw |
| `GET/POST /api/events`, `PATCH /api/events/:id/status` | scoped | schedule |
| `GET/PUT /api/availability` | self or admin | declare a day or a working-day range, or read the board |
| `GET/PATCH /api/profile`, `POST /api/profile/password` | self | details, languages, password rotation |
| `GET /api/notifications`, `POST /api/notifications` | self | feed, `{"id"}` or `{"all":true}` |
| `GET /api/dashboard?report=1` | self | workspace metrics; `report` adds the operational report |

Example:

```bash
curl -s localhost:3000/api/projects -H "cookie: $(cat jar)" | jq '.items[] | {code, status}'
```

### Storage

`node:sqlite` behind a small hand-written data layer. Writes that also produce notifications
run in one `BEGIN…COMMIT` transaction, so the activity feed never describes a change that did
not happen. Uploaded documents land in `.uploads/` (gitignored) with a random name, mode `0600`,
a recorded SHA-256, and no public path — downloads go through the ACL’d route, which resolves
the stored name and refuses anything escaping the upload root.

---

## Verification actually performed

On this machine, 2026-09-02, Node 22.22.3 / npm 10.9.8:

| Check | Result |
|---|---|
| `npm install` | clean install, no peer-dependency warnings |
| `npm run typecheck` | clean |
| `npm run build` | clean; 10 routes prerender-checked, public pages dynamic because the header reads the session |
| `npm audit --audit-level=low` | **0 vulnerabilities** |
| `npm run smoke` | **53 passed, 0 failed** |

The smoke run covers: every public page renders; contact and quote validation accept/reject
correctly; an unauthenticated API call is refused with `401` and `/app` redirects to sign-in;
all four roles log in and a wrong password does not; **a client sees 1 of 9 projects** and
cannot open another client’s project by id; a translator cannot move a project status; illegal
project and assignment transitions are refused with the allowed set; a translator cannot be
offered interpreting work; nobody can overwrite someone else’s availability; an attachment
downloads with a matching SHA-256 but is `401` anonymously; weak passwords are rejected; and
the operational report is asserted to contain **no** revenue, invoice, price or amount fields.

### Known limits of this build

- `node:sqlite` is **experimental** in Node 22 — it prints
  `ExperimentalWarning: SQLite is an experimental feature`. It works, but the API can change.
- SQLite means **one host**: fine for a demo or a single small instance, wrong for multiple
  app replicas. Move to Postgres (`prisma/schema.prisma`) before that matters.
- No horizontal scalability, no connection pooling, no migrations tool.
- Sessions are JWTs with an 8-hour life; there is no revocation list, so signing out does not
  invalidate a stolen token early.
- Upload limits are enforced (extension + MIME allow-list, 10 MB, 5 files, executables
  rejected, orphan cleanup on partial failure) but there is **no malware scanning**.
- The failed-login throttle is in-process only, and is wiped by a restart.
- `package.json` pins `postcss` to `^8.5.26` via `overrides`. Next 15.5 ships
  `postcss@8.4.31`, which carries four published advisories (`GHSA-qx2v-qp2m-jg93`,
  `GHSA-6g55-p6wh-862q`, `GHSA-fxqj-rqcc-2cmp`, `GHSA-r28c-9q8g-f849`); 8.5.x is the same
  major, fixes all four, and the build is verified with it. Remove the override only when the
  installed Next version no longer needs it.
- No email is sent anywhere: the contact and quote forms record to the database instead, which
  is why an administrator queue exists in the product.
- **Workspace forms need JavaScript.** Sign-in and every workspace mutation reach their server
  action through the shared `ActionForm` wrapper, so React renders those forms with its
  *"React form unexpectedly submitted"* placeholder rather than a submittable `action` URL. The
  public contact form passes its action straight to `useActionState`, so it does render React's
  no-JS `multipart/form-data` encoding. Read-only pages and the three search/filter forms
  (projects, assignments, quotes, all plain `GET` forms) work without JS.
- **No browser-level end-to-end test.** This environment has no browser binary, so the React
  form → server-action transport was not exercised by an automated test: `scripts/smoke.mjs`
  covers the REST routes, which run the same `src/services/*` functions the actions call. Typecheck,
  build and 53 smoke assertions are green; clicking through the forms in a real browser is still
  worth doing before this is called production-ready. Action POSTs also require a matching
  `Origin` header (Next's built-in CSRF check), which is confirmed active in the server log.

---

## Hardening checklist before real client documents

Everything below is out of scope for a demonstration and required before production.

**Data**
1. Managed PostgreSQL + Prisma using `prisma/schema.prisma`; real migrations, backups, PITR.
2. Encryption at rest, and a documented retention/deletion policy per record type.
3. Row-level security or an equivalent boundary in the query layer, not only in the app.

**Files**
4. Private object storage (S3-compatible) with server-side encryption; no files on the app host.
5. Short-lived signed download URLs replacing `GET /api/attachments/:id`, still behind the ACL.
6. Malware scanning before an attachment is marked retrievable (`scanned_at` is already in the
   Prisma blueprint), plus a quarantine state.
7. Virus-scan-aware upload size/count limits, and virus-scanned previews for coordinators.
8. Retention job that deletes source documents after the project closes.

**Identity**
9. Managed IdP (Entra/Okta/Keycloak/WorkOS) or WebAuthn/TOTP **MFA** for staff; drop
   `DEMO_STAFF_PASSWORD` entirely and force admin password enrollment.
10. Session revocation on sign-out and on password change; shorter `maxAge`; device cookies.
11. Real audit trail export (the `activity_log` table is the seed of one).

**Perimeter**
12. Edge rate limiting on `/api/contact`, `/api/quotes`, `/api/auth/*`; CAPTCHA or proof-of-work
    on public forms; delivery to a mail/queue service with per-domain throttles.
13. `Content-Security-Policy`, `Referrer-Policy`, `Permissions-Policy`, HSTS; `X-Frame-Options:
    DENY` on the workspace.
14. Structured logging with PII redaction, and alerting on auth failure bursts.

**Process**
15. CI running `npm run verify` + `npm run smoke` + `npm audit --audit-level=high`.
16. Penetration test focused on the upload path and the role boundaries.
17. Replace the seeded demo data load with a migration + an admin-bootstrap flow.

---

## Notes on content

Marketing copy is grounded in the agency’s published service pages, with line-by-line
traceability in [`LEGACY_SITE_RESEARCH.md`](./LEGACY_SITE_RESEARCH.md). Client names, projects,
quotes and messages in the database are **synthetic sample data** — they exist so the
workspace has something realistic to operate on, and none of them describes real work.

The repository root still holds `index.html`, the earlier single-file prototype. It is kept for
history; this application supersedes it, and the reasons for dropping each of its claims are in
the research file.
