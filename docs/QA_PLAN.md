# V21 release gates
Two independent review passes: functional user journeys and UX/UI/security critique. No claim of independent agents unless actually provisioned.
Customer: signup, verification, recovery, service search, conditional questions, location, optional budget/photos, publish, compare quotes, messaging, history.
Professional: signup, profile, pending/rejected/approved states, services, coverage, matching, quotes, invoices, revenue.
Staff: authorized login, pending queue, approve/reject with reason, audit, customer management, analytics, complaints.
Negative tests: unverified customer, unapproved pro, cross-account access, role escalation, sixth quote provider, duplicate requests, offline/reconnect, expired links, slow network.
Tools to evaluate: Anthropic frontend-design and webapp-testing, Taste, UI UX Pro Max, Playwright, axe-core, Lighthouse, OWASP ZAP (authorized staging only), Android Lint, Maestro, Supabase advisors. Record actual versions and test evidence; no tool marked installed until verified.
No release until browser and physical Android journeys pass.
