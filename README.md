# Sapiens International

Language-service provider: translation, interpreting, conference management, interpretation
equipment, and training.

| Path | What it is |
|---|---|
| **[`webapp/`](./webapp)** | **The current implementation.** Next.js site plus an authenticated operations workspace (projects, assignments, availability, scheduling, quote inbox, notifications, operational reporting), with a runnable SQLite-backed MVP database. Start with [`webapp/README.md`](./webapp/README.md). |
| [`index.html`](./index.html) | Earlier single-file prototype: static marketing pages and an in-browser demo dashboard whose data lived in JS arrays and reset on refresh. Kept for history; superseded by `webapp/`. |

`webapp/LEGACY_SITE_RESEARCH.md` records which claims came from the agency’s published pages,
and why specific statements in the prototype (unverified certifications, metrics, pricing and
named client case studies) were deliberately not carried forward.

## Running the webapp

Needs Node.js **22.5+**.

```bash
cd webapp
cp .env.example .env     # set a unique NEXTAUTH_SECRET
npm install
npm run dev              # http://localhost:3000
```
