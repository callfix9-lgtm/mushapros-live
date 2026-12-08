# Original frontend migration audit
Original source: main at 0ce10cde6d3ad3d881458b4147284a2ac620fb8d. Preserve all original HTML, CSS, JS layouts and routes.

| Frontend | Existing backend operations to replace |
|---|---|
| account-flow.js | sign-in, sign-up, session, confirmation, OTP, resend, password reset, password/email change |
| workspace.js | session, heartbeat, business logo storage |
| wizard.js | market_publish_request, zw_search_locations, profiles |
| marketplace.js | market_queue_page_v1, market_lead_previews, market_claim_details, market_claim_at_price, market_workspace, complete_market_job, select_market_quote, quotes, credit_wallets, lead_claims, lead_preferences, job previews, realtime |
| dashboard.js | close_customer_request, jobs, job_contacts, notifications, session |
| portal.js | market_inbox_unread, notifications, realtime |
| staff-portal.js | portal_staff_role, portal_staff_read, portal_staff_action, market_staff_contact, job photos, payment proofs, session |
| portal-inbox.js | market_inbox, market_inbox_mark_read, messages, session |
| business-dashboard-v2.js | submit_business_application, professionals, profiles, business_applications, credit_wallets, notifications, logos, realtime |
| free-beta-wallet.js | claim_beta_credits, beta_credit_claims, credit_transactions, credit_wallets |
| direct-requests.js | jobs, business logos |
| request-photos.js | job_attachments, job photo/preview storage |
| customer-profile.js, workspace-settings.js | profiles |
| business-tools.js | professionals |

Use purpose-specific REST/AJAX endpoints with server-side ownership and role checks. Do not implement an unrestricted table-query proxy. Map PostgreSQL UUIDs to WordPress IDs using a private migration mapping; reconcile counts and preserve relationships. Do not export secrets or data into repository. Use WordPress cookie auth with per-session CSRF protection and private photo delivery. Transactions for claim limits and paid credits; preserve unlimited free claims across different jobs, unique pro/job claims and direct offers. Polling only for authenticated visible dashboards. On final release remove old backend calls and SDK references from runtime, verify no external backend network requests. Test customer, two businesses, staff, outsider and anonymous access. No production deployment until all tests pass.
