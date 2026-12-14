# ShamSoft AI Executive

Private, free-first executive workspace hosted as an isolated Cloudflare Pages project.

## Current foundation

- Owner account setup with a one-time bootstrap code.
- Password hashing with PBKDF2-SHA-256 (210,000 iterations), random salts, and HTTP-only secure session cookies.
- Session records stored as SHA-256 hashes with seven-day expiry.
- D1-backed tasks, approvals, and activity records.
- Login attempt throttling.
- Owner-only approval decisions. Approval records do not execute external actions.
- Pages Functions API in the repository-root `functions/api/[[path]].js`, with D1 binding `EXEC_DB`.
- Image attachment is still local preview only; no file upload or image analysis is active.
- Voice uses browser-native speech recognition where supported; availability and processing depend on the browser.

## Important setup

On first visit, the app shows the one-time owner setup screen. Enter the bootstrap code provided privately in the project handoff, then enter the owner's email and create a unique password of at least 12 characters. The code is single-use and removed from D1 after successful setup. Do not commit the code or password to GitHub.

## API routes

- `GET /api/status`
- `POST /api/setup` (one-time)
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `GET|POST /api/tasks`
- `PATCH|DELETE /api/tasks/:id`
- `GET|POST /api/approvals`
- `PATCH /api/approvals/:id`
- `GET /api/activity`

## Free-first policy

The D1 database is attached to the Pages project. Cloudflare's published Free allowance currently includes 5 million rows read/day, 100,000 rows written/day, and 5 GB total storage. Workers AI has a 10,000-Neuron daily free allocation, but model eligibility and usage must be checked before enabling inference. No paid plan, billing method, or paid API is configured by this project.

## Not yet implemented

- Live AI reasoning or tool execution.
- Image upload / image understanding.
- Cross-device push notifications.
- Email delivery and WhatsApp/phone integrations.
- Automated background jobs.

Production deployments, destructive database operations, outbound messages, purchases, and other high-impact actions must remain behind explicit owner approval.
