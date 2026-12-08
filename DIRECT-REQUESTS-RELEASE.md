# MushaPros — Request history and direct requests
Development branch: development/special-requests. Main and live hosting unchanged.
## Installation order
On a staging database that already has the existing marketplace schema, install:
1. database/customer-request-closure.sql
2. database/company-directory-special-requests.sql
Approved independent businesses appear in the Companies directory only if their uploaded logo exists at the established business-logos storage path; the private bucket remains private, and verified users may read only approved business logos. Managed referral desks use custom category icons and tailored descriptions. No provider quality, reviews or credentials are fabricated.
These scripts must be installed before publishing the branch, as the customer dashboard reads customer_closed_at and the new screens use the new RPCs.
The seed only creates the 20 managed referral desks if a confirmed auth.users account matches callfix9@gmail.com. They are not independent companies and are not marked verified. If that account does not exist or is unverified, no desks are created; verify it and rerun the seed insert (not the entire migration). Never create a fake or unconfirmed account or expose its contact details. Before public launch, confirm that the operator can arrange each listed service.
## Verification
node tests/direct-contact-local.cjs
Run tests/direct-requests-rollback.sql in a staging database with the existing base schema and new migrations. Its transaction rolls back fixture data. Review database advisors and run existing marketplace and portal tests before merging.
## Manual browser acceptance
- Customer My Requests shows real five-slot count, interested companies and quotations; choose Keep looking, then Close request on a disposable request. Confirm closed requests disappear from available leads.
- Customer Companies search and individual profile routes; choose an open job, send special request, and verify one inbox record after repeated submissions.
- Business Leads > Special requests: review or decline; verify customer status. Test with unrelated account: cannot access another customer's request or contacts.
- Business Settings > Business contact sharing: opt in with international numbers; only customers with a claimed lead see the matching company's Call and WhatsApp actions. Blank numbers remove links.
- Special requests share customer phone and WhatsApp only if the customer explicitly selects the consent checkbox.
- Check mobile and desktop layouts, keyboard focus, back navigation, and profile detail views.
No OTP, email, push or notification plugin changes.

## Release verification — 8 December 2026
The customer closure, company directory/special requests and market queue pagination migrations have been applied successfully to the Supabase project used by the existing website. The 20 managed referral desks are present. The direct request rollback test and queue rollback test passed; the queue now uses server-side search/filter and 30-row keyset pages rather than the earlier 200-row client filter. Do not reapply these migrations to that project. Local map data files still need installation on Webway. Browser testing and production load testing remain outstanding. A separate existing PR for compact lead previews may overlap; do not merge it blindly after this release.
