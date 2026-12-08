# Local WordPress migration foundation — NOT a release

The existing frontend remains exactly as checked into the original-interface branch. This development plugin is deliberately not auto-installed, because the original dashboards are still calling the old backend. Do not activate it on production or merge this branch to main.

Implemented in this commit:
- Three dedicated WordPress MySQL tables for services, areas and individual service-area page records, with a resumable 10,000-record batch generator and final count verification.
- The exact 1,000-service / 1,000-area catalogs are required. The previously supplied 217 MB package contains them; assemble its data/services.json and data/areas.json into wp-local/data/ before testing. No fallback or fabricated extra records.
- Local WordPress authentication foundation for customer and professional registration, password login, verification email, resend, password reset and logout. Staff authentication is not migrated. Email requires configured SMTP and verification delivery.
- Existing original routes are area-first (/local/{area}/{service}/). The previous compressed inventory is service-first; normalize to original URLs during assembly. Do not publish two versions.

Not complete: no import of existing accounts, jobs or messages; no frontend adapter; no public page rendering for the newly created rows; no actual MySQL activation, security or performance test; no one-click packaging; no mail delivery test; no OTP login; no local replacement for Supabase Storage, RPC, realtime or staff authorization.

Acceptance: all 1,000,000 pages must exist in the local database and resolve with HTTP 200 on WordPress, invalid URLs must 404, original design and interactions must be preserved, default noindex for unreviewed pages. The 36,370 geography records and all original local road cells must be bundled. The full plugin and theme should be packaged together after frontend conversion and end-to-end testing. Do not commit existing customer records, private messages, password hashes or SMTP credentials to GitHub.

The original AWS site and its database remain intact until the migration has been backed up, reconciled and verified.
