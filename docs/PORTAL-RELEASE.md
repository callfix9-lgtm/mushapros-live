# MushaPros portal release

The website is a static Amplify app backed by the existing website Supabase project. The customer and professional routes use the current session and marketplace data. Staff operations have a separate entry at `/dashboard/staff/`.

| Workspace | Entry points and workflows |
| --- | --- |
| Customer | Overview, requests and completed jobs, request wizard, quotations, professional profiles and portfolios, reviews, messages, notifications, settings |
| Professional | Overview, business profile and portfolio, messages, notifications, lead filters and details, quotations, jobs, wallet and transaction history, estimator, services and coverage, settings |
| Staff | Overview, business applications, customers, professionals, jobs, unanswered requests and follow-up notes, quotations, payment verification and proof downloads, credit transactions, monthly reports, staff roles, audit log, account settings |

## Database review and release order

1. Use a Supabase staging project with the same marketplace and staff schema as the website project. The original private staff helpers, application review log, follow-up table and audit log must already be present. The release does not replace the existing email confirmation or approval flow.
2. Apply `database/professional-claimed-history.sql` after `database/lead-claims.sql`. It permits verified owners of approved businesses to read jobs they previously claimed, including closed jobs. Existing customer, assigned-provider and matching policies still apply.
3. Apply `database/staff-portal.sql`. It uses the current `staff_members` directory. It adds verified-email and active-membership checks to every portal call and keeps the existing Super Administrator helpers available. Scoped operations are audited. The private `payment-proofs` bucket allows Finance and Super Administrators to download only objects referenced by payment records. Customer payment submission and billing integration remain out of scope during launch. Verification records the decision without granting or deducting credits.
4. Verify all four roles and an ordinary customer on staging. Apply the migrations to the website project before releasing the branch to the Amplify production environment.

| Role | Access in this portal |
| --- | --- |
| Super Administrator | All sections, application decisions, follow-ups, payment verification and assignment or deactivation of Administrator, Finance and Customer Support memberships |
| Administrator | Customer and professional directories, business approvals, jobs and quotations, follow-up notes |
| Finance | Payment records and proofs, verification decisions, credit transactions |
| Customer Support | Customer and professional directories, jobs and quotations, follow-up notes |

Provision Super Administrators using the existing server-side procedure. The staff portal leaves Super Administrator memberships outside its role editor. New staff membership requires the UUID of an existing, verified user with a profile.

## Automated checks

- `node scripts/normalize-navigation.cjs` runs the Amplify build command.
- `node --check` validates each JavaScript asset. HTML Validate checks `dashboard/**/index.html` and `request/index.html`.
- `tests/portal-browser.py` runs Playwright with the Supabase 2.49.4 browser SDK and isolated HTTP fixtures. Set `MUSHA_SUPABASE_BUNDLE` to the SDK bundle and `CHROMIUM_BIN` to the Chromium executable. It starts its own static server.
- `tests/staff-portal-local.cjs` uses PGlite on a disposable PostgreSQL database. Install `@electric-sql/pglite` outside the production project and make it available through `NODE_PATH`. The test applies the actual lead claim and portal migrations, runs the existing five-slot rollback test and exercises the database role matrix and proof rules.

For final release, test actual confirmation and recovery emails, Supabase Realtime delivery, proof uploads from the intended staff ingestion workflow and a complete two-account journey on staging. Online and offline status uses the browser's connectivity signal. Request, quote, message and contact drafts survive reloads in the current browser tab. Drafts require an initial connection to open the relevant workspace, and submissions require a connection.

## Lead intake, photos and inbox follow-up

After the earlier portal migrations, stage `database/lead-intake-and-unlock.sql` and then `database/market-inbox.sql` before publishing this frontend. The first adds a single request-and-contact transaction, opted-in contact sharing, private answer storage, a small JPEG preview bucket and an atomic priced-claim operation. It initializes paid claims to **off**. Test any future activation in staging. The confirm screen and database both check the current price. Legacy clients can use their free endpoint while launch pricing is off. Older jobs keep their existing privacy choices. Existing attachments display a placeholder until a generated preview is available.

New uploads save a separate 16-pixel preview and a full-size job image. The browser re-encodes uploads to strip image metadata. Preview and original files have separate Storage authorization. The original stays subject to the existing claim-aware rules. Google Maps directions open only from the exact address or coordinates accepted for a claimed job.

The inbox persists independent read positions for each participant. It refreshes via existing message notifications and a fallback poll when the portal is open. It gives customers and businesses in-app unread counts. Browser push, WhatsApp delivery and email delivery are separate from the in-app inbox.

The [service search catalogue](service-search-terms.csv) lists the service names, families and aliases used by search.

Apply `database/lead-notification-previews.sql` after the inbox migration. New matching in-app notifications link to the job and fetch an authorized preview when opened. The notice stores the service and job reference. The preview RPC supplies the masked contact fields. The map uses the service town’s catalogue coordinates. Earlier notifications keep their text summaries.
