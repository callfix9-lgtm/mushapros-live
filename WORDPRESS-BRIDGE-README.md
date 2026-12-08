# Original MushaPros WordPress interface bridge — 0.3.0
This branch retains the exact upstream AWS frontend and uses its existing Supabase backend. It is a transitional staging theme, NOT the requested complete local database migration. The main branch and existing database are untouched.

Install only on a separate root-domain staging WordPress site. Enable Post name permalinks, upload this branch archive as a theme and activate it. Pages are registered for the original public routes, while the original HTML/JS/CSS are served from their existing paths. The staff dashboard link in WP admin opens the existing Supabase-authenticated staff portal. Existing public pages remain noindex in this staging build.

The original street-map cells are not in the upstream GitHub repository. The bridge can read them from the previous installed 217 MB MushaPros theme while that theme is inactive. The current 36,370 address records are still served by Supabase. Do not uninstall the earlier data theme until the map is transferred.

Email: configure custom SMTP in Supabase Authentication > Emails > SMTP Settings. Sender: info@mushapro.com; host: mail.mushapro.com; port: 587; username: info@mushapro.com. Set the newly rotated mailbox password in the secure SMTP settings, never in this repository. Add the WordPress domain account callback URL to the Supabase redirect allowlist. Do not remove the AWS URL during staging.

Limitations: no full MySQL migration, no one million route expansion in this bridge, no embedded road archive, no WP-native staff authorization, no new payment gateway, no verified SMTP or production runtime testing. Existing dashboard behavior is inherited rather than rewritten. Original external libraries/images still require their existing network connections. Do not replace the production site until integration testing is complete.
