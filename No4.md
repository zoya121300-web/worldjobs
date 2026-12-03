# worldJobs — starter project

**Tagline:** Connecting Talent With Global Opportunities.  
**Founder / Developer:** Zoya Naeem  
**Qualification:** BS Artificial Intelligence  
**Official contact:** [zoya121300@gmail.com](mailto:zoya121300@gmail.com)

## Run locally
1. Install Node.js 20+.
2. Copy `.env.example` to `.env`.
3. Put a random secret of at least 32 characters in `JWT_SECRET`.
4. Run `npm install`.
5. Run `npm run dev`.
6. Open http://localhost:5173.

## Included
React + Vite frontend; Express API; SQLite local database; password hashing; JWT login; seeker/employer registration; job search; remote filter; employer job publishing; job detail; seeker applications; contact form stored locally; responsive pages.

## Not production-complete
This is a functional starter/MVP, not the complete production portal described in the specification. Email verification, password reset, real outbound email, CV upload/PDF builder, AI integration, notifications, company verification, full admin UI, audit logs, account export/deletion, complete internationalization, advanced filters and comprehensive automated tests still need implementation. Contact messages are stored in the local database; email is not sent. Admin users must be provisioned securely by the system owner; public admin registration is intentionally disabled.

Before public deployment: use managed production database and private file storage, HTTPS, secrets manager, backups, monitoring, production security review, privacy/terms review, role-permission tests and end-to-end Playwright tests. Do not upload secrets or real private applicant data to a demo deployment.
