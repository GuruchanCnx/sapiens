# Legacy site research — what the rebuilt product is based on

**Retrieved:** 2026-09-02 (Asia/Bangkok)
**Source:** the agency’s own published pages at `sapiensagency.com`, plus two third-party
directory listings used only for contact-block cross-checking.

Every claim reproduced in the application is traceable to a row in this file. Where the
rebuild *did not* use something, that is recorded too — the marketing copy in the previous
single-page prototype was substantially invented and is not carried forward (see
[Divergences](#divergences-from-the-prototype-in-indexhtml)).

---

## 1. Access notes (read this first)

- The sandbox this build was created in has **no general outbound network access** —
  `curl https://example.com` fails with `000`; only the npm registry is reachable.
  The legacy pages were therefore read through the agent’s page-retrieval tool, not from the
  shell. Anyone re-verifying should do it from a normal browser.
- The legacy site is **bilingual** (`?lang=EN` / `?lang=TH`), served from PHP pages whose
  English text is embedded in a PHP heredoc. Each page also emits raw PHP fragments and
  broken image links (`images/ti_corner/`, `images/`) in the delivered HTML.
- Page footers read `© 2010 Sapiens International Corporation. All rights reserved.` and
  `contact: webmaster@sapiensagency.com`. The site has clearly not been revised recently, so
  its self-description (“over 10 years’ experience”) is a *circa-2010* statement, not a
  current one. The application phrases coverage as “the agency’s published material
  describes…” rather than asserting an present-day number.

---

## 2. Primary sources — the agency’s own pages

| # | URL | Used for |
|---|-----|----------|
| S1 | `https://www.sapiensagency.com/index.php?lang=EN` | Positioning, sector focus, equipment claim |
| S2 | `https://www.sapiensagency.com/translation.php?lang=EN` | Translation scope, languages, training/editing/consultancy |
| S3 | `https://www.sapiensagency.com/interpretation.php?lang=EN` | Interpreting modalities, subject fields, SI equipment |
| S4 | `https://www.sapiensagency.com/conference.php?lang=EN` | Conference, seminar, training, exhibition management |

### S1 — homepage

> “Sapiens International Corporation is a leading Language Service Provider (LSP) for the
> public and private sectors. With over 10 years’ experience in translation and interpretation
> services, both domestically and internationally, Sapiens commands a large pool of qualified
> and experienced translators and interpreters who are well versed in using languages for
> international communication in various fields. Apart from that, Sapiens offers
> state-of-the-art translation and interpretation tools and equipment which cater to the
> client’s needs and preferences.”

The Thai paragraph on the same page adds the framing sentence the home page of this
application paraphrases: roughly 6,500 languages are in use worldwide, and translation and
interpreting are the channels for intra- and inter-multilingual understanding.

**Carried into the product:** public + private sector focus (role model, service list), the
“tools and equipment” line (its own `equipment` service line), and the framing copy on `/`.

### S2 — translation

> “Sapiens offers all types of translation for both the public and private sectors at local
> and international levels, involving the 6 UN languages, i.e., English, French, Spanish,
> Mandarin, Russian and Arabic. We also provide translation service in several regional
> languages such as Japanese, Korean, Bahasa Indonesia, Bahasa Melayu, Vietnamese, Lao,
> Burmese and Khmer, including some other Indo-European languages, i.e. Italian and German.”

> “Specializing in different fields, the translators are native speakers of the particular
> language they are assigned to work in… With a commitment to accuracy, comprehensiveness,
> and punctuality, our translation performance has been well accepted, both locally and
> internationally.”

The same page also describes (English section): customised **training** for individuals or
groups, delivered independently or jointly with educational institutions; **assistance for
beginners** in the field; **consultancy** on knowledge, content and language use; **editing
services** with emphasis on literary refinement; and **programmes for secondary and college/
university instructors** covering curriculum, instruction and evaluation.

**Carried into the product:**
- the entire `languages` seed (Thai + 6 UN + the 8 named regional languages + Italian and
  German) — 17 rows, no invented extras;
- `translation` service text and the `training` service line (three paragraphs of S2 are the
  only source for it);
- the quality list on `/about` (native target language, subject-matter matching, editing,
  accuracy/completeness/punctuality).

### S3 — interpretation

> “To respond to the requirements of the clients, Sapiens provides several kinds of
> interpretation. For both national and international conferences, we offer Consecutive
> Interpreting (CI), Simultaneous Interpreting (SI), Escort Interpreting, Whispering
> Interpreting, Focus Group Interpreting, Conference Interpreting and Teleconference
> Interpreting. Most importantly, we offer interpretation service in the Thai language, and
> all 6 UN as well as other regional languages.”

> “…Sapiens provides modern interpretation tools and equipment, including the state-of-the-art
> SI system…”

> “Sapiens places great emphasis on such skills in providing qualified, experienced and
> suitable interpreters for various kinds of assignments in the economic, social and political
> spheres, international trade, law, science, technology, and medicine… possess the capability
> in using source and target languages in reflecting content, literariness, emotion,
> perception and cross-cultural sensitivities.”

**Carried into the product:** `INTERPRETATION_MODES` in `src/lib/domain.ts` is exactly those
**seven** modalities, in the order the page lists them; the `interpretation` service detail;
the subject fields used for assignment discipline notes; the “reflecting content,
literariness, emotion… cross-cultural sensitivities” line behind the roster-first design.

### S4 — conference

> “…we manage conferences in a variety of formats, i.e., seminar, training, and exhibition.
> We have a team of experienced experts in organizing local and international conferences and
> exhibitions. Our team works closely with the client… The planning will be meticulous, and
> expenses will be well within the set budget.”

**Carried into the product:** the `conference` service line, and the four event formats shown
on `/services` and the schedule page. Its “expenses within budget” sentence is *not* turned
into a financial feature — see §4.

---

## 3. Secondary sources — used only for the contact block

| # | URL | Used for |
|---|-----|----------|
| D1 | `translatorscafe.com/cafe/agency2949.htm` | Address and phone block |
| D2 | `thailandmice.com/company/details/90030822/sapiensinternationalcorporation` | Confirms the same address/phone, business categories |

D1 gives: *282 Moo Baan Panya, Phattanakan Road, Suan Luang, Bangkok, 10250, Thailand;
Phone 662-300-3800, 662-300-3262; Fax 662-300-3801.* D2 agrees and classifies the company as
“Events & shows co-ordinators”, “Interpretation systems”, “Translators & interpreters”.

**Carried into the product:** the address/phone block on `/contact` and in the footer.

These are third-party listings, not the agency’s own statement, so they are the weakest
evidence in this file. The listing also names a contact person, which is **not** reproduced
as a marketing figure; the seeded administrator name is used only as a sample account label.
D1 additionally lists Farsi, Hindi and “Cambodian/Laotian” among languages — **not** adopted,
because the agency’s own page (S2) is the authority for the language catalogue and does not
mention Farsi or Hindi.

---

## 4. Divergences from the prototype in `index.html`

The repository root contains `index.html` (merged via PR #1), a single-file prototype. Most of
its copy is not supported by any source, so the rebuild does **not** reproduce it:

| Prototype claim | Status |
|---|---|
| “SAPIENS AGENCY”, founded **2012 in Geneva**, offices in London / New York / Tokyo | **Unrelated to the legacy site**, which is Bangkok-based and copyrighted 2010. Not carried over. |
| “Trusted by 300+ global organizations”, “2,450+ projects”, “98.4% client satisfaction”, “90+ languages”, “142 full-time linguists”, “48 languages with native coverage”, “9.4 average client NPS”, “15 Fortune 500 clients” | **No source.** All dropped; the rebuilt public pages make no numeric marketing claims. |
| “ISO 17100 Certified”, “ATA • CIOL Member” | **No source** on the legacy site. Dropped — certification claims are legally sensitive. |
| Pricing (“From $0.08/word”, “From $650/day”, “$320/hour”, “$2,500/project”, “Starting at $95”, “$185/hour”) | **No source.** Dropped. The workspace quotes work through the human `quote_requests` workflow instead. |
| Named client case studies (ICJ, Novartis, European Parliament, Toyota) and testimonials attributed to Spotify / LVMH executives | **No source, and attributing fictional work to real organisations is harmful.** Removed. The seed uses invented, clearly-labelled sample client names instead. |
| `Revenue` dashboard tab with a monthly chart of $132k–$197k | **Removed on purpose.** Financial reporting needs an accounting source; inventing revenue is how a demo becomes a false report. Replaced by `/app/reports`, which is labelled “not financial reporting” and asserts at test time that no revenue/invoice/price fields exist. |
| Login: any username + `demo123`, with a role chosen from a dropdown | Replaced by real credential verification against bcrypt hashes and server-side role checks. |
| In-memory demo arrays (`sessionsData`, `projectsData`) that reset on refresh | Replaced by the persistent SQLite store. |

---

## 5. How each piece of legacy content is wired in

| Legacy fact | Where it becomes behaviour, not just copy |
|---|---|
| 6 UN languages + Thai + regional languages (S1–S3) | `languages` table, seeded from `LANGUAGES` in `src/db/seed.ts`; drives `/languages`, the quote form’s pair selectors, and profile language preferences |
| Seven interpreting modalities (S3) | `INTERPRETATION_MODES` in `src/lib/domain.ts` → `/services` and `/` |
| Five service lines (S2, S3, S4, plus equipment & training) | `services` table → `/services`, quote form `serviceKey` choices, and `projects.service_key` foreign key |
| “state-of-the-art SI system… equipment” (S1, S3) | its own `equipment` service, an `equipment` assignment discipline, and an `equipment` field on events |
| Training for entrants *and* for instructors (S2) | `training` service line, so a training engagement can be opened, staffed and scheduled like any other job |
| Public *and* private sector clients (S1) | the `client` role plus account-linked projects, i.e. a ministry and a firm are modelled as distinct client accounts |
| “expensive… within the set budget” (S4) | **deliberately not implemented** as a financial feature — see §4 |
| Bangkok address, phones, fax (D1, D2) | `/contact` and the site footer |
