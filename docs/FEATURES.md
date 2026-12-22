# Features

Everything the app does, one line each. Update this when you add, remove or
finish a feature.

`live` — wired end to end (API + UI). Not a promise it was recently tested.
`partial` — known gap or unfinished work, noted inline.
`unsure` — can't tell from the code alone; check by hand.

## Auth & accounts
- Email/password login, logout, JWT with refresh — live
- Forgot password (emailed code → new password) — live
- Device sessions: list, sign out one device, sign out all others (Settings → Devices) — live
- Roles: admin / hr / employee; change a user's role, delete a user — live
- Create a login account for an employee — live
- Link / unlink user accounts to employee records, unlinked-accounts view — live
- Access grants + reporting lines: supervisors see their team, admin grants extra employees (Settings → Access) — live

## Employees
- Employee directory: search, filters, profile, edit — live
- Add employee — live
- Activate / deactivate employee, inactive employees list — live
- Set supervisor — live
- Employee ID rename (cascades to every copy) — live
- Companies (legal entities): add, edit, delete — live
- Departments: add, rename, delete, assign employees, headcount stats — live
- Employee documents: upload, list, delete (S3) — partial: S3 URLs are public
- Profile picture — live

## Attendance
- Check-in / check-out with geofence — live
- Office locations: add, edit, delete — live
- Location capture setting (na / optional / mandatory) — live
- Admin attendance grid on dashboard, present/absent lists — live
- Missing-checkout alert — live
- Per-employee attendance table, analytics, edit, bulk edit — live
- My attendance (employee) — live
- Regularization requests, single and bulk review — live
- Regularization retention cleanup (nightly job + run now) — live
- Work calendar: holidays and non-working-day warning — live
- Attendance nudges: check-in reminder, missed check-in/out, HR digest — live
- Daily HR attendance report email (schedule, send test) — live

## Requests
- Leave requests with working-days preview, approve/reject — live
- WFH requests, approve/reject (can bypass geofence) — live
- Expenses: submit, edit, approve/reject, bulk approve, export — live
- Help desk inquiries — live
- Unified HR requests queue (`/admin/requests`) and My Requests — live

## Salary
- Salary structures (old/new tax regime, TDS), stats, employees without a structure — live
- Tax calculation preview — live
- Salary slips: draft → finalized (single and bulk), delete, PDF export — live
- Bulk salary slip generation — live
- My salary slips (employee) — live

## Letters
- Letter templates: editor, field picker, starter templates, import from Word — live
- AI field mapping (exact-match apply only) — live
- Letterheads per company, with preview — live
- Letters: draft, preview, issue → PDF via Gotenberg, reference numbers — live
- Email letter to employee, resend, void — live
- My letters (employee) — live

## Task reports
- Daily task report before check-out (na / optional / mandatory) — live
- My / team / all task reports, report generator — live

## Content
- Announcements — live
- Holidays — live
- Policies: active policies, archive, permanent delete, stats — live
- Activity feed — live
- Dashboard alerts, updates sidebar, stats — live

## HR Buddy (AI assistant)
- Chat for HR/admin with tools: directory, attendance, requests, salary, letters, expenses, profile, content, files, tables/charts — live
- Draft-and-confirm actions (approvals, attendance fixes, salary, letters, bulk actions) — live
- Conversation history: list, rename, auto-title, delete — live
- File upload into chat, export results, send email from chat — live
- Action receipts / audit log — live
- WhatsApp channel: chat with HR Buddy over WhatsApp (WAHA webhook) — unsure: newest feature, needs the WAHA service running

## Notifications
- In-app inbox, bell, unread count — live
- Web Push (Declarative Web Push, works on Safari), enable card, send test — live
- Email via Resend — live
- 21 notification types in `services/notifications/catalog.ts` — live
- Holiday reminders, birthday wishes, work milestones (scheduled) — live

## Festive & fun
- Festive module: Diwali theme, banner, Mithai Match game, leaderboard — live
- Christmas banner + gift game (Tetris: scores, rank, leaderboard) — live; separate from the festive module, backend in `backend/features/tetris/`
- Independence Day and New Year banners — live; also separate from the festive module
- Seasonal theme (Settings → Appearance) — live

## Settings
- Global settings, plus per-department overrides — live
- General, attendance, geofence, notifications, nudges, appearance — live
- Access, companies, departments, devices — live

## Ops
- Sentry error monitoring (frontend + backend) — live
- Stale-build detection (prompts reload after deploy) — live
- Health endpoint — live
- Landing page, privacy policy — live

## Known gaps
- S3 documents are public URLs.
- No test suite. "live" means wired, not verified.
- Built but never rendered (imported nowhere): `dashboard/CheckoutReminder`, `dashboard/WeeklySummary`, `employee/MyDocuments`, `employee/ProfilePicture`. Wire up or delete.
- `useUser`, `useCreateUser`, `useUpdateUser` in `hooks/queries/useUsers.ts` are unused and call endpoints the backend doesn't have; `USERS.MISSING_EMPLOYEES` points at the wrong path. Delete.
- `backend/routes/test-scheduler.ts` is never mounted in `server.ts`. Delete.
