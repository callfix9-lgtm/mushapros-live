# MushaPros V21 architecture (proposed)
Website-first monorepo: React + TypeScript, Three.js customer experience, React Native Android customer/business/staff apps. Shared domain validation and typed API clients. Supabase PostgreSQL, Auth, private Storage, transactional RPCs and email outbox. AWS Amplify web hosting; GitHub Actions CI.
Customers activate automatically after verified email. Professionals submit profiles for staff review; only approved professionals access matching and quotes. Staff roles assigned server-side; no public staff signup or hardcoded credentials. No Google or phone OTP in V21.
Keep old project untouched. New project creation awaits organization confirmation and any applicable cost approval. No production migration or deployment before tests.
Use RLS, least privilege, private contact data, audit logs, atomic quote limits (five distinct professionals per job), idempotency, server-side status transitions. Free launch; no payment collection initially.
Preserve approved brand, animated houses, orange progress, conditional remote/local questionnaire, optional budget/photos. Separate role-specific UX.
