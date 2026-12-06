# Marketplace release checks

The website uses its existing authentication project. New requests use the same jobs table as the customer dashboard. The other Supabase project is separate. Apply database/request-intake.sql before database/free-beta-wallet.sql, database/business-applications.sql and database/live-request-notifications.sql on a fresh copy of the existing schema. Then apply database/service-vocabulary.sql.

## Verified in this session

- Inspected 1,910 existing HTML pages and resolved three broken business-tools asset paths. Checked the rendered local routes at 390, 768 and 1440 pixels with external assets blocked. This detects layout overflow and script exceptions, not the availability of third-party content.
- Exercised signed-in request creation, saved profile editing, local and remote questions, customer status, quote selection, repeat requests, account initials, four free package prices and wallet claim feedback with the real frontend SDK and isolated API responses.
- Ran tests/marketplace-rollback.sql on the website database. Verified owner visibility, service and town filtering, five quotations, selection and completion, both parties’ notifications, six initial credits and repeat redemption without a second credit. Business applications are saved with trade and coverage details, restricted to their owner and staff, and safe to submit again after an interrupted response. The test rolls back its users, requests, offers and ledger entries.
- Confirmed authenticated clients lack payment submission INSERT privileges. The launch packages use no payment provider.

## Release blockers and follow-up

1. Verify real registration, confirmation and recovery email links with dedicated inboxes and the deployed origin. Verify customer and professional sessions across reload and sign-out on a physical phone.
2. Run the full two-account browser journey against isolated staging with the actual Auth, Data API, professional approval and notification paths. Include concurrent quotes and claims, interrupted responses and rejected submissions.
3. Confirm the deployment revision and affected routes independently of GitHub. Configure and test the custom 404 response in Amplify.
4. Review leaked-password protection in Supabase Auth. The security advisor reports it disabled.
5. Professional matching supports exact catalogue services and broader trade families, with town and remote eligibility enforced in Supabase. Unlisted requests are available to professionals who add the Other service preference. Existing applications with supported professions and an unambiguous town can seed those preferences. The settings page links directly to the saved matching preferences. Professionals can configure matching before approval. The feed listens for the signed-in professional’s notification inserts and refetches eligible jobs. It also refreshes every 20 seconds while visible. Business portfolio uploads remain previews. Legacy device drafts without an owner are preserved but are not displayed to other accounts.

Professional contact details now sync to the account. New business applications save the profession and coverage fields for staff review. Public beta approval is pending these checks. All displayed package prices are planned USD prices. The beta gives each verified business account one free redemption of each tier. Existing wallet balances are read from the database.
